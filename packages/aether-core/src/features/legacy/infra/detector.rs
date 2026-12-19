//! Finds the data of version 0.8 or older that was never imported, so that a release without the
//! import can set it aside instead of starting as if it were not there.

use std::{
    io,
    path::{Path, PathBuf},
};

use super::MarkerState;
use crate::features::{instance::INSTANCE_METADATA_FOLDER_NAME, settings::INSTANCES_FOLDER_NAME};

/// The files of 0.8 and older that hold data, relative to a legacy root.
const LEGACY_FILES: [&str; 4] = [
    "settings.json",
    "instance_settings.json",
    "credentials.json",
    "aether_settings.json",
];

/// The file of an instance, relative to its metadata folder. The `.migrated` leftovers, the empty
/// pack indexes and the caches are not data.
const INSTANCE_FILE: &str = "instance.json";

/// The directories that may hold legacy data: the data directory in use, and the ones earlier
/// builds used.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LegacyRoots {
    pub root: PathBuf,
    pub old_roots: Vec<PathBuf>,
}

impl LegacyRoots {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            old_roots: Vec::new(),
        }
    }

    pub(super) fn all(&self) -> impl Iterator<Item = &Path> {
        std::iter::once(self.root.as_path()).chain(self.old_roots.iter().map(PathBuf::as_path))
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LegacyState {
    Absent,
    /// The paths of the legacy files and instance files found.
    Found(Vec<PathBuf>),
}

/// Looks for legacy data in `roots`. There is none once the import is marked done, and nothing is
/// claimed when the mark could not be read.
pub fn detect_legacy(roots: &LegacyRoots, marker: MarkerState) -> LegacyState {
    if marker != MarkerState::Unset {
        return LegacyState::Absent;
    }
    let mut found = Vec::new();
    for root in roots.all() {
        found.extend(
            LEGACY_FILES
                .iter()
                .map(|file| root.join(file))
                .filter(|path| path.is_file()),
        );
        found.extend(instance_files(root));
    }
    if found.is_empty() {
        LegacyState::Absent
    } else {
        LegacyState::Found(found)
    }
}

fn instance_files(root: &Path) -> Vec<PathBuf> {
    let instances = root.join(INSTANCES_FOLDER_NAME);
    let entries = match std::fs::read_dir(&instances) {
        Ok(entries) => entries,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Vec::new(),
        Err(err) => {
            tracing::warn!(
                "Failed to look for legacy instances in {}: {err}",
                instances.display()
            );
            return Vec::new();
        }
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(Result::ok)
        .map(|entry| {
            entry
                .path()
                .join(INSTANCE_METADATA_FOLDER_NAME)
                .join(INSTANCE_FILE)
        })
        .filter(|path| path.is_file())
        .collect();
    files.sort();
    files
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(root: &Path, relative: &str) {
        let path = root.join(relative);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, "{}").unwrap();
    }

    #[test]
    fn should_ignore_legacy_files_when_marker_is_set() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), "settings.json");
        write(dir.path(), "instances/alpha/.metadata/instance.json");
        let roots = LegacyRoots::new(dir.path().to_path_buf());

        assert_eq!(detect_legacy(&roots, MarkerState::Set), LegacyState::Absent);
        assert_eq!(
            detect_legacy(&roots, MarkerState::Unknown),
            LegacyState::Absent
        );
        assert!(matches!(
            detect_legacy(&roots, MarkerState::Unset),
            LegacyState::Found(found) if found.len() == 2
        ));
    }

    #[test]
    fn should_not_flag_empty_pack_files_or_migrated_leftovers() {
        let dir = tempfile::tempdir().unwrap();
        for file in [
            "instances/alpha/.metadata/pack/content.toml",
            "instances/alpha/.metadata/pack.migrated/content.toml",
            "instances/alpha/.metadata/instance.json.migrated",
            "settings.json.migrated",
            "migrated/settings.json",
            "cache/java/java_versions.json",
            "data/app.db",
        ] {
            write(dir.path(), file);
        }
        let roots = LegacyRoots::new(dir.path().to_path_buf());

        assert_eq!(
            detect_legacy(&roots, MarkerState::Unset),
            LegacyState::Absent
        );
    }
}
