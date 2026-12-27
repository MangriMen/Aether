use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Arc,
    time::Duration,
};

use async_trait::async_trait;

use super::{
    install_plan_executor::{PlanDirs, install_path, remove_staging},
    list_pack_files::file_in_place,
};
use crate::{
    features::{
        instance::{
            ContentFileService, DeliveredFileStorage, InstanceError, InstanceId, InstanceLocks,
            KnownPackFile, PackCopy, PackCopyService,
            app::{ensure_not_running, ports::ChoosePackFilesUseCasePort},
        },
        process::RunningGameService,
        settings::LocationInfo,
    },
    shared::io::infra::create_dir_all,
};

/// How long a choice waits for the instance's lock before the instance counts as busy.
const LOCK_WAIT: Duration = Duration::from_secs(5);

/// Puts the chosen copies into the instance, each in exchange for the file that is there, which
/// becomes a copy: the choice can be changed back.
///
/// There is one copy of each side for a path, so the user's file that is taken out drops an older
/// one of theirs kept there. What the pack delivered is remembered as it was: whichever file is
/// in, the next update tells it from the pack's.
pub struct ChoosePackFilesUseCase {
    content_file_service: Arc<dyn ContentFileService>,
    pack_copies: Arc<dyn PackCopyService>,
    delivered_files: Arc<dyn DeliveredFileStorage>,
    instance_locks: Arc<InstanceLocks>,
    running_games: Arc<dyn RunningGameService>,
    location_info: Arc<LocationInfo>,
}

/// What an exchange moved so far, to be put back when it fails.
struct Exchange<'a> {
    instance_id: &'a InstanceId,
    chosen: &'a PackCopy,
    /// Where the chosen copy waits.
    chosen_aside: PathBuf,
    /// Where the file goes in: the path of the copy, or its `.disabled` variant.
    install_path: String,
    /// The file there now, as the copy it becomes.
    replaced: Option<PackCopy>,
    /// Where the copy that file takes the place of waits.
    older_aside: PathBuf,
    older_is_aside: bool,
    replaced_is_out: bool,
}

impl ChoosePackFilesUseCase {
    pub fn new(
        content_file_service: Arc<dyn ContentFileService>,
        pack_copies: Arc<dyn PackCopyService>,
        delivered_files: Arc<dyn DeliveredFileStorage>,
        instance_locks: Arc<InstanceLocks>,
        running_games: Arc<dyn RunningGameService>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            content_file_service,
            pack_copies,
            delivered_files,
            instance_locks,
            running_games,
            location_info,
        }
    }

    async fn put_in(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        known: &HashMap<String, KnownPackFile>,
    ) -> Result<(), InstanceError> {
        let in_place = file_in_place(
            self.content_file_service.as_ref(),
            instance_id,
            &copy.path,
            known,
        )
        .await?;

        // Backups as those of a plan: a launcher killed halfway leaves them, and tells where.
        let dirs = PlanDirs::new(&self.location_info.temp_dir());
        create_dir_all(&dirs.backup_dir)
            .await
            .map_err(InstanceError::storage)?;
        let mut exchange = Exchange {
            instance_id,
            chosen: copy,
            chosen_aside: dirs.backup_dir.join("chosen"),
            install_path: install_path(
                &copy.path,
                in_place.as_ref().is_some_and(|it| it.file.disabled),
            ),
            replaced: in_place.map(|it| PackCopy {
                side: it.side,
                path: copy.path.clone(),
            }),
            older_aside: dirs.backup_dir.join("older"),
            older_is_aside: false,
            replaced_is_out: false,
        };

        // First: the file it is exchanged for may take its very place.
        if !self
            .pack_copies
            .take_copy_out(instance_id, copy, &exchange.chosen_aside)
            .await?
        {
            // Chosen already, from a list that was out of date.
            return Ok(());
        }
        if let Err(err) = self.exchange(&mut exchange).await {
            self.put_back(&exchange).await;
            return Err(err);
        }

        let backup_dir = dirs.backup_dir.clone();
        dirs.disarm();
        remove_staging(&backup_dir).await;
        Ok(())
    }

    async fn exchange(&self, exchange: &mut Exchange<'_>) -> Result<(), InstanceError> {
        let instance_id = exchange.instance_id;
        if let Some(replaced) = &exchange.replaced {
            exchange.older_is_aside = self
                .pack_copies
                .take_copy_out(instance_id, replaced, &exchange.older_aside)
                .await?;
            let place = self
                .pack_copies
                .prepare_place(instance_id, replaced)
                .await?;
            exchange.replaced_is_out = self
                .content_file_service
                .move_content_file_out(instance_id, &exchange.install_path, &place)
                .await?;
        }
        self.content_file_service
            .install_content_file(instance_id, &exchange.install_path, &exchange.chosen_aside)
            .await
    }

    /// Undo a failed exchange, going on past a step that fails: what it could not put back stays
    /// in the backups.
    async fn put_back(&self, exchange: &Exchange<'_>) {
        let instance_id = exchange.instance_id;
        let path = &exchange.install_path;
        let failed = |what: &str, err: &InstanceError| {
            tracing::error!("Could not put {what} of \"{path}\" of \"{instance_id}\" back: {err}");
        };

        if let Some(replaced) = &exchange.replaced {
            if exchange.replaced_is_out
                && let Err(err) = self.restore_file(exchange, replaced).await
            {
                failed("the file", &err);
            }
            if exchange.older_is_aside {
                self.restore_copy(instance_id, replaced, &exchange.older_aside)
                    .await
                    .unwrap_or_else(|err| failed("the older copy", &err));
            }
        }
        self.restore_copy(instance_id, exchange.chosen, &exchange.chosen_aside)
            .await
            .unwrap_or_else(|err| failed("the chosen copy", &err));
    }

    async fn restore_file(
        &self,
        exchange: &Exchange<'_>,
        replaced: &PackCopy,
    ) -> Result<(), InstanceError> {
        let place = self
            .pack_copies
            .prepare_place(exchange.instance_id, replaced)
            .await?;
        self.content_file_service
            .install_content_file(exchange.instance_id, &exchange.install_path, &place)
            .await
    }

    async fn restore_copy(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        aside: &Path,
    ) -> Result<(), InstanceError> {
        self.pack_copies
            .restore_copy(instance_id, copy, aside)
            .await
    }
}

#[async_trait]
impl ChoosePackFilesUseCasePort for ChoosePackFilesUseCase {
    async fn execute(
        &self,
        instance_id: InstanceId,
        copies: Vec<PackCopy>,
    ) -> Result<(), InstanceError> {
        let Some(_lock) = self
            .instance_locks
            .lock_within(&instance_id, LOCK_WAIT)
            .await
        else {
            return Err(InstanceError::InstanceStillInstalling {
                instance_id: instance_id.into(),
            });
        };
        // Under the lock, so that a launch waited for is seen as the game it started.
        ensure_not_running(self.running_games.as_ref(), &instance_id).await?;

        let known = self.delivered_files.known_files(&instance_id).await?;
        for copy in &copies {
            self.put_in(&instance_id, copy, &known).await?;
        }
        Ok(())
    }
}
