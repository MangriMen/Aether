//! Putting an instance back as it was when a run fails halfway.

use std::{collections::HashMap, sync::atomic::Ordering};

use super::{InstallPlanExecutor, PlanProgress, Undo};
use crate::features::instance::{
    ContentPath, InstanceError, InstanceId, InstanceStorageExt, PackFile,
};

impl InstallPlanExecutor {
    /// Put an existing instance back as it was before the run: the files moved aside back in
    /// place, the files created gone, the records and the game as they were. Goes on past a
    /// step that fails, so as much as possible is put back; when something was not, `progress`
    /// tells so ([`PlanProgress::put_back`]).
    pub(super) async fn roll_back(
        &self,
        instance_id: &InstanceId,
        records_before: &HashMap<ContentPath, PackFile>,
        undo: &Undo,
        err: &InstanceError,
        progress: &PlanProgress,
    ) {
        tracing::info!("Failed to update instance \"{instance_id}\": {err}. Rolling back");
        let failed = |what: &str, err: &InstanceError| {
            tracing::error!("Rolling back \"{instance_id}\": failed to {what}: {err}");
            progress.left_changed.store(true, Ordering::Release);
        };

        self.files_of(instance_id).undo(&undo.files, failed).await;

        let (restore, forget): (Vec<&ContentPath>, Vec<&ContentPath>) = undo
            .records
            .iter()
            .partition(|path| records_before.contains_key(*path));
        if !restore.is_empty() {
            let paths: Vec<ContentPath> = restore.iter().map(|path| (*path).clone()).collect();
            let files: Vec<PackFile> = restore
                .iter()
                .map(|path| records_before[*path].clone())
                .collect();
            if let Err(err) = self
                .pack_storage
                .update_pack_file_many(instance_id, &paths, &files)
                .await
            {
                failed("restore the records", &err);
            }
        }
        if !forget.is_empty() {
            let paths: Vec<ContentPath> = forget.into_iter().cloned().collect();
            if let Err(err) = self
                .pack_storage
                .remove_pack_file_many(instance_id, &paths)
                .await
            {
                failed("remove the new records", &err);
            }
        }

        if let Some(before) = undo.game_before.clone() {
            let restored = self
                .instance_storage
                .upsert_with(instance_id, move |instance| {
                    instance.game_version = before.game_version;
                    instance.loader = before.loader;
                    instance.loader_version = before.loader_version;
                    instance.modified = before.modified;
                    Ok(())
                })
                .await;
            if let Err(err) = restored {
                failed("restore the game", &err);
            }
        }

        // Only when not one of them can be in the instance.
        if progress.put_back()
            && !undo.pending_files.is_empty()
            && let Err(err) = self
                .delivered_files
                .forget_pending(instance_id, &undo.pending_files)
                .await
        {
            failed("forget the files that were on their way", &err);
        }
    }
}
