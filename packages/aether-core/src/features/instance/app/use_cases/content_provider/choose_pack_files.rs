use std::{collections::HashMap, sync::Arc, time::Duration};

use async_trait::async_trait;

use super::{
    file_changes::{FileChanges, InstanceFiles},
    install_plan_executor::{PlanDirs, install_path, override_key, remove_staging},
    instance_tree::remove_emptied_folders,
    list_pack_files::{FileInPlace, file_in_place, is_left_by_pack},
};
use crate::{
    features::{
        instance::{
            ContentFileService, ContentPath, DeliveredFileStorage, InstanceError, InstanceId,
            InstanceLockGuard, InstanceLocks, KnownPackFile, PackCopy, PackCopyService,
            PackCopySide,
            app::{KeptCopy, ensure_not_running, ports::ChoosePackFilesUseCasePort},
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
        let Some(kept) = self.pack_copies.locate_copy(instance_id, copy).await? else {
            // Chosen already, from a list that was out of date.
            return Ok(());
        };
        let in_place = file_in_place(
            self.content_file_service.as_ref(),
            instance_id,
            &copy.path,
            known,
        )
        .await?;

        let (dirs, mut changes) = self.begin_changes().await?;
        let files = self.files_of(instance_id);
        let result = exchange(&files, copy, kept, in_place, &mut changes).await;
        settle(dirs, &files, changes, result).await
    }

    async fn take_out(
        &self,
        instance_id: &InstanceId,
        path: &ContentPath,
    ) -> Result<(), InstanceError> {
        let known = self.delivered_files.known_files(instance_id).await?;
        let Some(in_place) = file_in_place(
            self.content_file_service.as_ref(),
            instance_id,
            path,
            &known,
        )
        .await?
        .filter(|in_place| is_left_by_pack(&known, path, in_place)) else {
            // Changed since the list the user saw.
            return Ok(());
        };
        let install_path = install_path(path, in_place.file.disabled);
        let copy = PackCopy {
            side: PackCopySide::Mine,
            path: path.clone(),
        };

        let (dirs, mut changes) = self.begin_changes().await?;
        let files = self.files_of(instance_id);
        let result = files
            .move_to_copy(&copy, in_place.file.disabled, &mut changes)
            .await;
        settle(dirs, &files, changes, result).await?;

        // The file is gone by now: a mark left behind is no failure of the deletion.
        if let Err(err) = self
            .delivered_files
            .unmark_dropped(instance_id, &override_key(path))
            .await
        {
            tracing::warn!("Deleted \"{path}\" of \"{instance_id}\", still marked dropped: {err}");
        }

        let instance_dir = self.location_info.instance_dir(instance_id);
        remove_emptied_folders(instance_dir, vec![install_path]).await;
        Ok(())
    }

    /// Backups as those of a plan: a launcher killed halfway leaves them.
    async fn begin_changes(&self) -> Result<(PlanDirs, FileChanges), InstanceError> {
        let dirs = PlanDirs::new(&self.location_info.temp_dir());
        create_dir_all(&dirs.backup_dir)
            .await
            .map_err(InstanceError::storage)?;
        let changes = FileChanges::new(dirs.backup_dir.clone());
        Ok((dirs, changes))
    }

    fn files_of<'a>(&'a self, instance_id: &'a InstanceId) -> InstanceFiles<'a> {
        InstanceFiles {
            instance_id,
            content_file_service: self.content_file_service.as_ref(),
            pack_copies: self.pack_copies.as_ref(),
        }
    }

    /// Hold the instance for a change of its files, with no game running on it.
    async fn hold(&self, instance_id: &InstanceId) -> Result<InstanceLockGuard, InstanceError> {
        let Some(lock) = self
            .instance_locks
            .lock_within(instance_id, LOCK_WAIT)
            .await
        else {
            return Err(InstanceError::InstanceStillInstalling {
                instance_id: instance_id.clone().into(),
            });
        };
        // Under the lock, so that a launch waited for is seen as the game it started.
        ensure_not_running(self.running_games.as_ref(), instance_id).await?;
        Ok(lock)
    }
}

/// Keep the changes made when they all went through, undo them otherwise.
async fn settle(
    dirs: PlanDirs,
    files: &InstanceFiles<'_>,
    changes: FileChanges,
    result: Result<(), InstanceError>,
) -> Result<(), InstanceError> {
    if let Err(err) = result {
        let instance_id = files.instance_id;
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

/// Put the `kept` copy in for the file in place, which becomes a copy in its own state. The copy
/// goes in disabled when that file is, or when it was taken out disabled itself.
///
/// Killed halfway, it leaves both under their names in the copies, still to be chosen. Only a
/// copy whose very place the file takes has to wait in the backups, which know no names: the log
/// tells what it is.
async fn exchange(
    files: &InstanceFiles<'_>,
    copy: &PackCopy,
    kept: KeptCopy,
    in_place: Option<FileInPlace>,
    changes: &mut FileChanges,
) -> Result<(), InstanceError> {
    let is_disabled = match &in_place {
        Some(it) if it.file.disabled => true,
        // A file at the disabled name beside the enabled one is another one: not written over.
        Some(_) => kept.disabled && !files.has_disabled_file(&copy.path).await?,
        None => kept.disabled,
    };
    let install_path = install_path(&copy.path, is_disabled);
    let mut chosen = kept.location;
    if let Some(in_place) = in_place {
        let replaced = PackCopy {
            side: in_place.side,
            path: copy.path.clone(),
        };
        if replaced == *copy {
            tracing::info!(
                "Exchanging \"{install_path}\" of \"{}\": its copy waits in \"{}\"",
                files.instance_id,
                changes.backup_dir.display()
            );
            if let Some(aside) = files.take_copy_aside(copy, changes).await? {
                chosen = aside;
            }
        }
        files
            .move_to_copy(&replaced, in_place.file.disabled, changes)
            .await?;
    }
    files.put_file(&install_path, &chosen, changes).await
}

#[async_trait]
impl ChoosePackFilesUseCasePort for ChoosePackFilesUseCase {
    async fn execute(
        &self,
        instance_id: InstanceId,
        copies: Vec<PackCopy>,
    ) -> Result<(), InstanceError> {
        let _lock = self.hold(&instance_id).await?;
        let known = self.delivered_files.known_files(&instance_id).await?;
        for copy in &copies {
            self.put_in(&instance_id, copy, &known).await?;
        }
        Ok(())
    }

    async fn remove_dropped(
        &self,
        instance_id: InstanceId,
        path: ContentPath,
    ) -> Result<(), InstanceError> {
        let _lock = self.hold(&instance_id).await?;
        self.take_out(&instance_id, &path).await
    }
}
