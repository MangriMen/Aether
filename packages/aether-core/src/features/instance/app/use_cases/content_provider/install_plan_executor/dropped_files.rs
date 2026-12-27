//! The files the pack delivered and no longer has: one the user has not changed goes, an edited
//! one stays where it is and is remembered as dropped.

use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
};

use super::{
    InstallPlanExecutor, Undo,
    installed_state::{install_path, is_installed_by, override_key},
    pack_edits::{Delivery, PERSONAL_FILES, is_in_saves},
    sha1_of,
};
use crate::features::instance::{
    ContentPath, DroppedPackFiles, InstanceError, InstanceId, KnownPackFile, PackFile, PlanOrigin,
    app::DISABLED_SUFFIX,
};

/// What became of one file the pack no longer has.
enum Dropped {
    /// Nothing is left of it to remember: it is gone, or taken for the user's own.
    Forgotten,
    /// Untouched, taken out from this path.
    Removed(String),
    /// Changed by the user: it stays.
    Kept,
}

/// What a run did with the files its pack no longer has.
#[derive(Default)]
pub(super) struct DroppedOutcome {
    pub(super) files: DroppedPackFiles,
    /// The paths the run took files out of.
    removed: Vec<String>,
}

impl InstallPlanExecutor {
    /// Take out the untouched files the pack had and `pack_keys`, all it has now, do not name.
    /// The worlds, the personal files and what `records` give to another plan are left alone.
    ///
    /// A file that cannot be dealt with stays remembered as it was, for the next update: a
    /// leftover of the old version is no reason to undo the new one.
    pub(super) async fn drop_unshipped(
        &self,
        instance_id: &InstanceId,
        delivery: &Delivery,
        pack_keys: &HashSet<String>,
        records: &HashMap<ContentPath, PackFile>,
        origin: &PlanOrigin,
        undo: &mut Undo,
    ) -> DroppedOutcome {
        let others: HashSet<String> = records
            .iter()
            .filter(|(_, record)| !is_installed_by(record, origin))
            .map(|(path, _)| override_key(path))
            .collect();
        let mut outcome = DroppedOutcome::default();

        for (path_key, known) in &delivery.known {
            if pack_keys.contains(path_key)
                || others.contains(path_key)
                || is_in_saves(path_key)
                || PERSONAL_FILES.contains(&path_key.as_str())
            {
                continue;
            }
            match self.drop_file(instance_id, path_key, known, undo).await {
                Ok(Dropped::Forgotten) => outcome.files.forget.push(path_key.clone()),
                Ok(Dropped::Removed(install_path)) => {
                    outcome.files.forget.push(path_key.clone());
                    outcome.removed.push(install_path);
                }
                Ok(Dropped::Kept) => {
                    if let Some(delivered) = &known.delivered {
                        outcome
                            .files
                            .keep
                            .push((path_key.clone(), delivered.clone()));
                    }
                }
                Err(err) => tracing::warn!(
                    "Could not deal with \"{path_key}\" of \"{instance_id}\", which the pack no \
                     longer has: {err}"
                ),
            }
        }
        outcome
    }

    async fn drop_file(
        &self,
        instance_id: &InstanceId,
        path_key: &str,
        known: &KnownPackFile,
        undo: &mut Undo,
    ) -> Result<Dropped, InstanceError> {
        // The key has lost the case of the name, which a rollback must put back.
        let instance_dir = self.location_info.instance_dir(instance_id);
        let key = path_key.to_owned();
        let named = tokio::task::spawn_blocking(move || name_on_disk(&instance_dir, &key))
            .await
            .map_err(std::io::Error::other)
            .and_then(|named| named)
            .map_err(InstanceError::storage)?;
        let Some(path) = named else {
            return Ok(Dropped::Forgotten);
        };
        let Some(located) = self
            .content_file_service
            .locate_content_file(instance_id, &path)
            .await?
        else {
            return Ok(Dropped::Forgotten);
        };

        let on_disk = sha1_of(&located.path, None).await?;
        if !known.holds(&on_disk) {
            // Without a delivered file it is one an interrupted run never got to.
            return Ok(if known.delivered.is_some() {
                tracing::info!(
                    "The pack of \"{instance_id}\" dropped \"{path}\", which was changed: it is \
                     kept"
                );
                Dropped::Kept
            } else {
                Dropped::Forgotten
            });
        }

        let install_path = install_path(&path, located.disabled);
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

fn remove_empty_parents(instance_dir: &Path, path: &str) {
    let mut folder = Path::new(path).parent();
    while let Some(relative) = folder.filter(|folder| folder.components().count() > 1) {
        let dir = instance_dir.join(relative);
        // A link would be removed whatever it leads to holds.
        let is_folder = std::fs::symlink_metadata(&dir).is_ok_and(|metadata| metadata.is_dir());
        if !is_folder || std::fs::remove_dir(&dir).is_err() {
            return;
        }
        folder = relative.parent();
    }
}

/// The path of the file of `path_key` as it is spelled on disk, without the `.disabled` suffix.
/// `None` — there is no such file.
fn name_on_disk(instance_dir: &Path, path_key: &str) -> std::io::Result<Option<ContentPath>> {
    let mut dir: PathBuf = instance_dir.to_owned();
    let mut names = Vec::new();
    let mut segments = path_key.split('/').peekable();

    while let Some(segment) = segments.next() {
        let is_file = segments.peek().is_none();
        let entries = match std::fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(None),
            Err(err) => return Err(err),
        };
        let mut found = None;
        for entry in entries {
            let Ok(name) = entry?.file_name().into_string() else {
                continue;
            };
            let Ok(key) = ContentPath::parse(&name).map(|name| name.file_system_key()) else {
                continue;
            };
            if key == segment {
                found = Some(name);
                break;
            }
            // Kept looking: the enabled file comes before the disabled one.
            if is_file && key.strip_suffix(DISABLED_SUFFIX) == Some(segment) {
                let enabled = name.len() - DISABLED_SUFFIX.len();
                found = Some(name[..enabled].to_owned());
            }
        }
        let Some(name) = found else {
            return Ok(None);
        };
        dir.push(&name);
        names.push(name);
    }

    Ok(ContentPath::parse(&names.join("/")).ok())
}
