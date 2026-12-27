//! The files the pack delivered and no longer has: one the user has not changed goes, an edited
//! one stays where it is and is remembered as dropped.

use std::collections::{HashMap, HashSet};

use super::super::{
    instance_tree::{NamesOnDisk, remove_empty_parents},
    plan_overrides::blocking,
};
use super::{
    InstallPlanExecutor, Undo,
    installed_state::{install_path, is_of_another_plan, override_key},
    pack_edits::{Delivery, PERSONAL_FILES, is_in_saves},
    sha1_of,
};
use crate::features::instance::{
    ContentPath, DroppedPackFiles, InstanceError, InstanceId, KnownPackFile, PackFile, PlanOrigin,
};
use crate::shared::hash::FileHash;

/// What became of one file the pack no longer has.
enum Dropped {
    /// Nothing is left of it to remember: it is gone, or taken for the user's own.
    Forgotten,
    /// Untouched, taken out from this path.
    Removed(String),
    /// Changed by the user: it stays. With what was delivered there.
    Kept(FileHash),
}

/// What a run did with the files its pack no longer has.
#[derive(Default)]
pub(super) struct DroppedOutcome {
    pub(super) files: DroppedPackFiles,
    /// The paths the run took files out of.
    removed: Vec<String>,
    /// How many files the run is the first to remember as dropped.
    pub(super) newly_kept: usize,
}

impl InstallPlanExecutor {
    /// Take out the untouched files the pack had and `plan_keys`, all it has now, do not name.
    /// The worlds, the personal files and what `records` give to another plan are left alone.
    ///
    /// A file that cannot be dealt with stays remembered as it was, for the next update: a
    /// leftover of the old version is no reason to undo the new one.
    pub(super) async fn drop_unshipped(
        &self,
        instance_id: &InstanceId,
        delivery: &Delivery,
        plan_keys: &HashSet<String>,
        records: &HashMap<ContentPath, PackFile>,
        origin: &PlanOrigin,
        undo: &mut Undo,
    ) -> DroppedOutcome {
        let others: HashSet<String> = records
            .iter()
            .filter(|(_, record)| is_of_another_plan(record, origin))
            .map(|(path, _)| override_key(path))
            .collect();
        let mut outcome = DroppedOutcome::default();
        let mut candidates = Vec::new();
        for (path_key, known) in &delivery.known {
            if plan_keys.contains(path_key) {
                if known.dropped {
                    outcome.files.returned.push(path_key.clone());
                }
            } else if !others.contains(path_key)
                && !is_in_saves(path_key)
                && !PERSONAL_FILES.contains(&path_key.as_str())
            {
                candidates.push(path_key.clone());
            }
        }

        for (path_key, named) in self.names_on_disk(instance_id, candidates).await {
            let Some(known) = delivery.known.get(&path_key) else {
                continue;
            };
            let dropped = match named {
                Ok(Some(path)) => self.drop_file(instance_id, &path, known, undo).await,
                Ok(None) => Ok(Dropped::Forgotten),
                Err(err) => Err(err),
            };
            match dropped {
                Ok(Dropped::Forgotten) => outcome.files.forget.push(path_key),
                Ok(Dropped::Removed(install_path)) => {
                    outcome.files.forget.push(path_key);
                    outcome.removed.push(install_path);
                }
                Ok(Dropped::Kept(delivered)) => {
                    outcome.newly_kept += usize::from(!known.dropped);
                    outcome.files.keep.push((path_key, delivered));
                }
                Err(err) => tracing::warn!(
                    "Could not deal with \"{path_key}\" of \"{instance_id}\", which the pack no \
                     longer has: {err}"
                ),
            }
        }
        outcome
    }

    /// How the files of `path_keys` are spelled on disk, which the keys have lost the case of and
    /// a rollback must put back. Each folder is listed once.
    async fn names_on_disk(
        &self,
        instance_id: &InstanceId,
        path_keys: Vec<String>,
    ) -> Vec<(String, Result<Option<ContentPath>, InstanceError>)> {
        let mut disk = NamesOnDisk::new(self.location_info.instance_dir(instance_id));
        let named = blocking(move || {
            Ok(path_keys
                .into_iter()
                .map(|path_key| {
                    let named = disk.find(&path_key).map_err(InstanceError::storage);
                    (path_key, named)
                })
                .collect())
        })
        .await;
        named.unwrap_or_else(|err| {
            tracing::warn!(
                "Could not look for the files the pack of \"{instance_id}\" dropped: {err}"
            );
            Vec::new()
        })
    }

    async fn drop_file(
        &self,
        instance_id: &InstanceId,
        path: &ContentPath,
        known: &KnownPackFile,
        undo: &mut Undo,
    ) -> Result<Dropped, InstanceError> {
        let Some(located) = self
            .content_file_service
            .locate_content_file(instance_id, path)
            .await?
        else {
            return Ok(Dropped::Forgotten);
        };

        let on_disk = sha1_of(&located.path, None).await?;
        if !known.holds(&on_disk) {
            // Without a delivered file it is one an interrupted run never got to.
            let Some(delivered) = &known.delivered else {
                return Ok(Dropped::Forgotten);
            };
            tracing::info!(
                "The pack of \"{instance_id}\" dropped \"{path}\", which was changed: it is kept"
            );
            return Ok(Dropped::Kept(delivered.clone()));
        }

        let install_path = install_path(path, located.disabled);
        self.files_of(instance_id)
            .move_aside(&install_path, &mut undo.files)
            .await?;
        Ok(Dropped::Removed(install_path))
    }

    /// Delete the folders that taking the files out left empty, but for those right in the
    /// instance, which the game and the launcher expect.
    pub(super) async fn remove_emptied_folders(
        &self,
        instance_id: &InstanceId,
        outcome: &DroppedOutcome,
    ) {
        let instance_dir = self.location_info.instance_dir(instance_id);
        let removed = outcome.removed.clone();
        // What cannot be removed is only an empty folder left behind.
        let _ = tokio::task::spawn_blocking(move || {
            for path in removed {
                remove_empty_parents(&instance_dir, &path);
            }
        })
        .await;
    }
}
