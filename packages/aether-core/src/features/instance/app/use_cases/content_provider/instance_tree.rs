//! The files of an instance found and tidied by their place in its folders.

use std::{
    collections::{HashMap, hash_map::Entry},
    path::{Path, PathBuf},
};

use super::plan_overrides::blocking;
use crate::features::instance::{ContentPath, InstanceError, app::DISABLED_SUFFIX};

/// The files of `path_keys` as they are spelled on disk, which the keys have lost the case of;
/// `None` for a key that has no file. Each folder is listed once.
pub(super) async fn find_on_disk(
    instance_dir: PathBuf,
    path_keys: Vec<String>,
) -> Result<Vec<(String, std::io::Result<Option<ContentPath>>)>, InstanceError> {
    let mut disk = NamesOnDisk::new(instance_dir);
    blocking(move || {
        Ok(path_keys
            .into_iter()
            .map(|path_key| {
                let found = disk.find(&path_key);
                (path_key, found)
            })
            .collect())
    })
    .await
}

/// Delete the folders that taking `paths` out left empty, but for those right in the instance,
/// which the game and the launcher expect.
pub(super) async fn remove_emptied_folders(instance_dir: PathBuf, paths: Vec<String>) {
    // What cannot be removed is only an empty folder left behind.
    let _ = tokio::task::spawn_blocking(move || {
        for path in paths {
            remove_empty_parents(&instance_dir, &path);
        }
    })
    .await;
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
