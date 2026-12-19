//! Sets the legacy data aside, for a release that cannot read it: moved, not deleted, so that
//! the bridge release can still import it.

use std::{
    fs, io,
    path::{Path, PathBuf},
};

use chrono::Utc;

use super::LegacyRoots;

/// The folder under the data directory the legacy data goes to, one subfolder per move.
pub const BACKUP_DIR_NAME: &str = "legacy-backup";

/// The database folder of the data directory. The files in it belong together, so it is moved
/// whole, never file by file.
const DATABASE_DIR_NAME: &str = "data";

const README_FILE_NAME: &str = "README.txt";

/// Added to the name of a folder while it is being copied across file systems; a folder with this
/// ending is a leftover of a copy that did not finish, never an instance.
pub(super) const MOVING_SUFFIX: &str = ".moving";

/// Moves `found` (the paths [`detect_legacy`](super::detect_legacy) returned) into
/// `<root>/legacy-backup/<UTC timestamp>/`, keeping their paths relative to their root; the
/// roots in `old_roots` go under `app-data`, `app-data-3` and so on. The `data` folder of a root
/// that had something found is moved whole with it. Writes a `README.txt` that tells how to get
/// everything back. Returns the folder.
pub fn quarantine_legacy(
    roots: &LegacyRoots,
    found: &[PathBuf],
    bridge_version: &str,
    bridge_url: &str,
) -> io::Result<PathBuf> {
    let target = backup_target_dir(roots);
    fs::create_dir_all(&target)?;

    let mut moved = Vec::new();
    for (index, root) in roots.all().enumerate() {
        let prefix = backup_prefix(index);
        let mut sources: Vec<&Path> = found
            .iter()
            .filter(|path| path.starts_with(root))
            .map(PathBuf::as_path)
            .collect();
        let database = root.join(DATABASE_DIR_NAME);
        if !sources.is_empty() && database.is_dir() {
            sources.push(&database);
        }
        for source in sources {
            let relative = prefix.join(source.strip_prefix(root).map_err(io::Error::other)?);
            move_path(source, &target.join(&relative))?;
            tracing::info!(
                "Moved the legacy {} to {}",
                source.display(),
                target.display()
            );
            moved.push((relative, source.to_path_buf()));
        }
    }

    fs::write(
        target.join(README_FILE_NAME),
        readme(&moved, bridge_version, bridge_url),
    )?;
    Ok(target)
}

/// The folder a backup goes to: `<root>/legacy-backup/<UTC timestamp>`.
pub(super) fn backup_target_dir(roots: &LegacyRoots) -> PathBuf {
    roots
        .root
        .join(BACKUP_DIR_NAME)
        .join(Utc::now().format("%Y%m%dT%H%M%SZ").to_string())
}

/// The folder of a backup the files of the root at `index` in [`LegacyRoots::all`] go to: the
/// data directory in use keeps its layout, the old ones go under `app-data`, `app-data-3` and so
/// on.
pub(super) fn backup_prefix(index: usize) -> PathBuf {
    match index {
        0 => PathBuf::new(),
        1 => PathBuf::from("app-data"),
        n => PathBuf::from(format!("app-data-{}", n + 1)),
    }
}

fn readme(moved: &[(PathBuf, PathBuf)], bridge_version: &str, bridge_url: &str) -> String {
    let list = moved
        .iter()
        .map(|(relative, original)| {
            format!("  {}  (was {})", relative.display(), original.display())
        })
        .collect::<Vec<_>>()
        .join("\n");
    format!(
        "Aether found data from version 0.8 or older that this version cannot read.\n\
         It moved the files below out of the way, and started with empty data.\n\
         \n\
         {list}\n\
         To get your data back:\n\
         1. Close Aether.\n\
         2. If the data directory of Aether has a new `data` folder, rename it to something else.\n\
         3. Move the files above back to the places named after \"was\".\n\
         4. Install Aether v{bridge_version} ({bridge_url}) and start it once, so that it imports\n\
            the data.\n\
         5. Then update Aether to the latest version.\n"
    )
}

/// How a [`move_path`] that did not go through ended.
#[derive(Debug, thiserror::Error)]
pub(super) enum MoveError {
    /// `from` is as it was. `partial_copy`: a copy across file systems failed, and what of it was
    /// made could not be removed from `to`.
    #[error("{error}")]
    NotMoved {
        error: io::Error,
        partial_copy: bool,
    },
    /// The copy at `to` is complete and checked, but `from` could not be removed, or not all of
    /// it.
    #[error("copied, but the original could not be removed: {0}")]
    OriginalLeft(io::Error),
}

impl From<MoveError> for io::Error {
    fn from(err: MoveError) -> Self {
        match err {
            MoveError::NotMoved { error, .. } => error,
            MoveError::OriginalLeft(ref error) => io::Error::new(error.kind(), err.to_string()),
        }
    }
}

/// Renames `from` to `to`, which must not exist yet. Across file systems a rename is not
/// possible: the data is copied, checked (the same files, folders and links, the files of the
/// same size), and only then removed from its place. A copy that fails or differs is removed
/// again, and `from` is left as it was.
pub(super) fn move_path(from: &Path, to: &Path) -> Result<(), MoveError> {
    let not_moved = |error| MoveError::NotMoved {
        error,
        partial_copy: false,
    };
    if fs::symlink_metadata(to).is_ok() {
        return Err(not_moved(io::Error::new(
            io::ErrorKind::AlreadyExists,
            format!("{} already exists", to.display()),
        )));
    }
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(not_moved)?;
    }
    match fs::rename(from, to) {
        Err(err) if err.kind() == io::ErrorKind::CrossesDevices => {}
        result => return result.map_err(not_moved),
    }
    copy_and_remove(from, to)
}

/// Whether a folder of this name is a leftover of an unfinished copy ([`MOVING_SUFFIX`]).
pub(super) fn is_moving_leftover(name: &std::ffi::OsStr) -> bool {
    name.to_string_lossy().ends_with(MOVING_SUFFIX)
}

/// The sibling of `to` a copy is made in, so that `to` never holds a partial copy.
pub(super) fn moving_path(to: &Path) -> PathBuf {
    let mut name = to.file_name().unwrap_or_default().to_os_string();
    name.push(MOVING_SUFFIX);
    to.with_file_name(name)
}

/// The cross-file-system part of [`move_path`]: copies into [`moving_path`], renames the checked
/// copy to `to`, then removes `from`.
fn copy_and_remove(from: &Path, to: &Path) -> Result<(), MoveError> {
    let moving = moving_path(to);
    // What an earlier start left of a copy that did not finish.
    match remove_path(&moving) {
        Ok(()) => {}
        Err(err) if err.kind() == io::ErrorKind::NotFound => {}
        Err(error) => {
            return Err(MoveError::NotMoved {
                error,
                partial_copy: true,
            });
        }
    }

    let copied = copy_tree(from, &moving)
        .and_then(|()| check_copy(from, &moving))
        .and_then(|()| fs::rename(&moving, to));
    if let Err(error) = copied {
        // `moving` did not exist before: all of it is the copy.
        let partial_copy = match remove_path(&moving) {
            Ok(()) => false,
            Err(cleanup) if cleanup.kind() == io::ErrorKind::NotFound => false,
            Err(cleanup) => {
                tracing::warn!(
                    "Failed to remove the incomplete copy {}: {cleanup}",
                    to.display()
                );
                true
            }
        };
        return Err(MoveError::NotMoved {
            error,
            partial_copy,
        });
    }
    remove_path(from).map_err(MoveError::OriginalLeft)
}

fn check_copy(from: &Path, to: &Path) -> io::Result<()> {
    if fingerprint(from)? == fingerprint(to)? {
        Ok(())
    } else {
        Err(io::Error::other(format!(
            "the copy of {} differs from it",
            from.display()
        )))
    }
}

fn remove_path(path: &Path) -> io::Result<()> {
    if fs::symlink_metadata(path)?.is_dir() {
        fs::remove_dir_all(path)
    } else {
        fs::remove_file(path)
    }
}

/// Copies a file or a folder. A link is copied as a link where the platform allows it; elsewhere
/// it is left out, and [`check_copy`] fails.
fn copy_tree(from: &Path, to: &Path) -> io::Result<()> {
    let meta = fs::symlink_metadata(from)?;
    if meta.is_dir() {
        fs::create_dir_all(to)?;
        for entry in fs::read_dir(from)? {
            let entry = entry?;
            copy_tree(&entry.path(), &to.join(entry.file_name()))?;
        }
    } else if meta.is_file() {
        fs::copy(from, to)?;
    } else if meta.is_symlink() {
        #[cfg(unix)]
        std::os::unix::fs::symlink(fs::read_link(from)?, to)?;
    }
    Ok(())
}

/// What [`fingerprint`] records of an entry.
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Entry {
    Dir,
    File(u64),
    Link(PathBuf),
}

/// Every folder, file (with its size) and link under `path`, or `path` itself, relative to it,
/// sorted.
fn fingerprint(path: &Path) -> io::Result<Vec<(PathBuf, Entry)>> {
    fn walk(path: &Path, relative: PathBuf, out: &mut Vec<(PathBuf, Entry)>) -> io::Result<()> {
        let meta = fs::symlink_metadata(path)?;
        if meta.is_dir() {
            for entry in fs::read_dir(path)? {
                let entry = entry?;
                walk(&entry.path(), relative.join(entry.file_name()), out)?;
            }
            out.push((relative, Entry::Dir));
        } else if meta.is_file() {
            out.push((relative, Entry::File(meta.len())));
        } else if meta.is_symlink() {
            out.push((relative, Entry::Link(fs::read_link(path)?)));
        }
        Ok(())
    }
    let mut entries = Vec::new();
    walk(path, PathBuf::new(), &mut entries)?;
    entries.sort();
    Ok(entries)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::legacy::infra::{LegacyState, MarkerState, detect_legacy};

    fn write(root: &Path, relative: &str, text: &str) {
        let path = root.join(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    #[test]
    fn should_move_legacy_files_to_backup_when_no_marker() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let legacy = [
            "settings.json",
            "credentials.json",
            "instances/alpha/.metadata/instance.json",
        ];
        for file in legacy {
            write(root, file, file);
        }
        write(root, "data/app.db", "db");
        write(root, "data/app.db-wal", "wal");
        write(root, "instances/alpha/mods/a.jar", "jar");
        let roots = LegacyRoots::new(root.to_path_buf());
        let LegacyState::Found(found) = detect_legacy(&roots, MarkerState::Unset) else {
            panic!("the legacy files are not found");
        };

        let target = quarantine_legacy(&roots, &found, "0.11.0", "https://example.test").unwrap();

        assert_eq!(target.parent().unwrap(), root.join(BACKUP_DIR_NAME));
        for file in legacy {
            assert_eq!(fs::read_to_string(target.join(file)).unwrap(), file);
            assert!(!root.join(file).exists(), "{file}");
        }
        assert_eq!(
            fs::read_to_string(target.join("data/app.db")).unwrap(),
            "db"
        );
        assert_eq!(
            fs::read_to_string(target.join("data/app.db-wal")).unwrap(),
            "wal"
        );
        assert!(!root.join("data").exists());
        // The game files stay where they are.
        assert!(root.join("instances/alpha/mods/a.jar").is_file());
        let readme = fs::read_to_string(target.join(README_FILE_NAME)).unwrap();
        assert!(readme.contains("Aether v0.11.0"), "{readme}");
        assert_eq!(
            detect_legacy(&roots, MarkerState::Unset),
            LegacyState::Absent
        );
    }

    #[test]
    fn should_copy_across_file_systems_through_a_moving_sibling_when_a_stale_one_is_there() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        write(root, "from/mods/a.jar", "jar");
        write(root, "to.moving/stale.txt", "stale");
        let to = root.join("to");

        copy_and_remove(&root.join("from"), &to).unwrap();

        assert_eq!(fs::read_to_string(to.join("mods/a.jar")).unwrap(), "jar");
        assert!(!to.join("stale.txt").exists());
        assert!(!moving_path(&to).exists());
        assert!(!root.join("from").exists());
    }

    #[test]
    fn should_leave_nothing_at_the_target_when_the_copy_fails() {
        let dir = tempfile::tempdir().unwrap();
        let to = dir.path().join("to");

        let result = copy_and_remove(&dir.path().join("missing"), &to);

        assert!(matches!(
            result,
            Err(MoveError::NotMoved {
                partial_copy: false,
                ..
            })
        ));
        assert!(!to.exists());
        assert!(!moving_path(&to).exists());
    }
}
