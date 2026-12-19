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
    let target = roots
        .root
        .join(BACKUP_DIR_NAME)
        .join(Utc::now().format("%Y%m%dT%H%M%SZ").to_string());
    fs::create_dir_all(&target)?;

    let mut moved = Vec::new();
    for (index, root) in roots.all().enumerate() {
        let prefix = match index {
            0 => PathBuf::new(),
            1 => PathBuf::from("app-data"),
            n => PathBuf::from(format!("app-data-{}", n + 1)),
        };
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

/// Renames `from` to `to`. Across file systems a rename is not possible: the data is copied,
/// checked, and only then removed from its place.
fn move_path(from: &Path, to: &Path) -> io::Result<()> {
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent)?;
    }
    match fs::rename(from, to) {
        Err(err) if err.kind() == io::ErrorKind::CrossesDevices => {}
        result => return result,
    }
    copy_tree(from, to)?;
    if fingerprint(from)? != fingerprint(to)? {
        return Err(io::Error::other(format!(
            "the copy of {} differs from it",
            from.display()
        )));
    }
    if from.is_dir() {
        fs::remove_dir_all(from)
    } else {
        fs::remove_file(from)
    }
}

/// Copies a file or a folder; links are left out.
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
    }
    Ok(())
}

/// Every file under `path` (or `path` itself) with its size, relative to it, sorted.
fn fingerprint(path: &Path) -> io::Result<Vec<(PathBuf, u64)>> {
    fn walk(path: &Path, relative: PathBuf, out: &mut Vec<(PathBuf, u64)>) -> io::Result<()> {
        let meta = fs::symlink_metadata(path)?;
        if meta.is_dir() {
            for entry in fs::read_dir(path)? {
                let entry = entry?;
                walk(&entry.path(), relative.join(entry.file_name()), out)?;
            }
        } else if meta.is_file() {
            out.push((relative, meta.len()));
        }
        Ok(())
    }
    let mut files = Vec::new();
    walk(path, PathBuf::new(), &mut files)?;
    files.sort();
    Ok(files)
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
}
