use std::{collections::HashMap, path::Path, sync::Arc, time::Duration};

use async_trait::async_trait;

use super::{
    file_changes::{FileChanges, InstanceFiles},
    install_plan_executor::{PlanDirs, install_path, remove_staging},
    list_pack_files::{FileInPlace, file_in_place},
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
        let files = InstanceFiles {
            instance_id,
            content_file_service: self.content_file_service.as_ref(),
            pack_copies: self.pack_copies.as_ref(),
        };
        let mut changes = FileChanges::new(dirs.backup_dir.clone());

        // First: the file it is exchanged for may take its very place.
        let Some(chosen) = files.take_copy_aside(copy, &mut changes).await? else {
            // Chosen already, from a list that was out of date.
            return Ok(());
        };
        if let Err(err) = exchange(&files, copy, &chosen, in_place, &mut changes).await {
            let failed = |what: &str, err: &InstanceError| {
                tracing::error!("Undoing a choice in \"{instance_id}\": failed to {what}: {err}");
            };
            files.undo(&changes, failed).await;
            return Err(err);
        }

        dirs.disarm();
        remove_staging(&changes.backup_dir).await;
        Ok(())
    }
}

/// Put `chosen`, the file of `copy`, in for the one in place, which becomes a copy.
async fn exchange(
    files: &InstanceFiles<'_>,
    copy: &PackCopy,
    chosen: &Path,
    in_place: Option<FileInPlace>,
    changes: &mut FileChanges,
) -> Result<(), InstanceError> {
    let is_disabled = in_place.as_ref().is_some_and(|it| it.file.disabled);
    let install_path = install_path(&copy.path, is_disabled);
    if let Some(in_place) = in_place {
        let replaced = PackCopy {
            side: in_place.side,
            path: copy.path.clone(),
        };
        files
            .move_to_copy(&install_path, &replaced, changes)
            .await?;
    }
    files.put_file(&install_path, chosen, changes).await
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
