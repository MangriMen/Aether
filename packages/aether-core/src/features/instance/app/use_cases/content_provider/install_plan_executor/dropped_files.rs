//! The files the pack delivered and no longer has: one the user has not changed goes, an edited
//! one stays where it is and is remembered as dropped.

use std::{
    collections::{HashMap, HashSet, hash_map::Entry},
    path::{Path, PathBuf},
};

use super::super::plan_overrides::blocking;
use super::{
    InstallPlanExecutor, Undo,
    installed_state::{install_path, is_of_another_plan, override_key},
    pack_edits::{Delivery, PERSONAL_FILES, is_in_saves},
    sha1_of,
};
use crate::features::instance::{
    ContentPath, DroppedPackFiles, InstanceError, InstanceId, KnownPackFile, PackFile, PlanOrigin,
    app::DISABLED_SUFFIX,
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
                Ok(Dropped::Kept(delivered)) => outcome.files.keep.push((path_key, delivered)),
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

/// The names in one folder, by the key each is compared under.
#[derive(Default)]
struct Listing {
    entries: HashMap<String, String>,
    /// The disabled files by the key of the enabled one, with the name that one would have.
    disabled: HashMap<String, String>,
}

impl Listing {
    fn read(dir: &Path) -> std::io::Result<Self> {
        let mut listing = Self::default();
        let entries = match std::fs::read_dir(dir) {
            Ok(entries) => entries,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(listing),
            Err(err) => return Err(err),
        };
        for entry in entries {
            let Ok(name) = entry?.file_name().into_string() else {
                continue;
            };
            let Some(key) = name_key(&name) else {
                continue;
            };
            if let Some(enabled) = key.strip_suffix(DISABLED_SUFFIX) {
                let length = name.len() - DISABLED_SUFFIX.len();
                listing
                    .disabled
                    .insert(enabled.to_owned(), name[..length].to_owned());
            }
            listing.entries.insert(key, name);
        }
        Ok(listing)
    }
}

/// The key of one name in a folder of an instance. Parsed below another one: a name is not a path
/// from the instance, where some are the launcher's.
fn name_key(name: &str) -> Option<String> {
    let path = ContentPath::parse(&format!("_/{name}")).ok()?;
    path.file_system_key().strip_prefix("_/").map(str::to_owned)
}

/// The paths of an instance as they are spelled on disk.
struct NamesOnDisk {
    instance_dir: PathBuf,
    listings: HashMap<PathBuf, Listing>,
}

impl NamesOnDisk {
    fn new(instance_dir: PathBuf) -> Self {
        Self {
            instance_dir,
            listings: HashMap::new(),
        }
    }

    /// The path of the file of `path_key` without the `.disabled` suffix. `None` — there is no
    /// such file.
    fn find(&mut self, path_key: &str) -> std::io::Result<Option<ContentPath>> {
        let mut dir = self.instance_dir.clone();
        let mut names = Vec::new();
        let mut segments = path_key.split('/').peekable();

        while let Some(segment) = segments.next() {
            let is_file = segments.peek().is_none();
            let listing = match self.listings.entry(dir.clone()) {
                Entry::Occupied(listed) => listed.into_mut(),
                Entry::Vacant(unlisted) => unlisted.insert(Listing::read(&dir)?),
            };
            // The enabled file comes before the disabled one.
            let found = listing
                .entries
                .get(segment)
                .or_else(|| is_file.then(|| listing.disabled.get(segment)).flatten());
            let Some(name) = found else {
                return Ok(None);
            };
            dir.push(name);
            names.push(name.clone());
        }

        // A key may name no path (`a/.disabled` without its suffix): that is not a file gone.
        ContentPath::parse(&names.join("/"))
            .map(Some)
            .map_err(std::io::Error::other)
    }
}
