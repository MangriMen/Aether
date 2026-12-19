//! The copy of the legacy files taken before the import, and the removal of the originals once
//! it is done.

use std::{
    io,
    path::{Path, PathBuf},
};

use crate::features::{
    instance::{INSTANCE_METADATA_FOLDER_NAME, InstanceId},
    settings::INSTANCES_FOLDER_NAME,
};

use super::super::{
    LegacyRoots,
    quarantine::{backup_prefix, backup_target_dir, is_moving_leftover},
};

/// The legacy files of the data directory the import reads, relative to it. `credentials.json`
/// is left out on purpose: it holds account tokens in plain text.
const ROOT_FILES: [&str; 3] = [
    "settings.json",
    "instance_settings.json",
    "cache/java/java_versions.json",
];

/// What an instance folder keeps of legacy data, relative to its metadata folder.
const INSTANCE_FILE: &str = "instance.json";
const PACK_DIRS: [&str; 2] = ["pack", "pack.migrated"];

/// Copies the legacy files of every root, and `extra_files` (relative to the data directory in
/// use, the only one that has them), into `<root>/legacy-backup/<UTC timestamp>/` with the same
/// relative paths, those of an old root under `app-data/`. The originals stay in place. A file
/// that is not there is not copied. Returns how many files were copied; with none, no backup
/// folder is made.
pub async fn backup_legacy_files(roots: &LegacyRoots, extra_files: &[&str]) -> io::Result<usize> {
    let roots = roots.clone();
    let extra_files: Vec<String> = extra_files.iter().map(|&file| file.to_owned()).collect();
    tokio::task::spawn_blocking(move || {
        let target = backup_target_dir(&roots);
        let mut copied = 0;
        for (index, root) in roots.all().enumerate() {
            let extra_files: &[String] = if index == 0 { &extra_files } else { &[] };
            let prefix = backup_prefix(index);
            for relative in legacy_paths(root, extra_files)? {
                copied += copy_entry(&root.join(&relative), &target.join(&prefix).join(&relative))?;
            }
        }
        Ok(copied)
    })
    .await
    .map_err(io::Error::other)?
}

/// Removes the original legacy files the import is done with: the files of `root` and
/// `extra_files`, and the legacy packs of `owned_folders`, the instance folders that have a row.
/// `instance.json` files are kept, and so is everything in a folder without a row: the import
/// did not take them. Tries every file and returns the first error.
pub async fn remove_legacy_originals(
    root: &Path,
    extra_files: &[&str],
    owned_folders: &[InstanceId],
) -> io::Result<()> {
    let mut paths: Vec<PathBuf> = ROOT_FILES
        .iter()
        .chain(extra_files)
        .map(|file| root.join(file))
        .collect();
    for folder in owned_folders {
        let metadata = metadata_dir(root, folder.as_str());
        paths.extend(PACK_DIRS.iter().map(|dir| metadata.join(dir)));
    }

    let mut first_error = None;
    for path in paths {
        let removed = match tokio::fs::symlink_metadata(&path).await {
            Ok(meta) if meta.is_dir() => tokio::fs::remove_dir_all(&path).await,
            Ok(_) => tokio::fs::remove_file(&path).await,
            Err(err) => Err(err),
        };
        match removed {
            Ok(()) => tracing::info!("Removed the legacy {}", path.display()),
            Err(err) if err.kind() == io::ErrorKind::NotFound => {}
            Err(err) => {
                tracing::warn!("Failed to remove the legacy {}: {err}", path.display());
                first_error.get_or_insert(io::Error::new(
                    err.kind(),
                    format!("{}: {err}", path.display()),
                ));
            }
        }
    }
    first_error.map_or(Ok(()), Err)
}

fn metadata_dir(root: &Path, folder: &str) -> PathBuf {
    root.join(INSTANCES_FOLDER_NAME)
        .join(folder)
        .join(INSTANCE_METADATA_FOLDER_NAME)
}

/// The paths the backup copies, relative to `root`.
fn legacy_paths(root: &Path, extra_files: &[String]) -> io::Result<Vec<PathBuf>> {
    let mut paths: Vec<PathBuf> = ROOT_FILES
        .iter()
        .map(PathBuf::from)
        .chain(extra_files.iter().map(PathBuf::from))
        .collect();

    let instances = match std::fs::read_dir(root.join(INSTANCES_FOLDER_NAME)) {
        Ok(entries) => entries,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(paths),
        Err(err) => return Err(err),
    };
    for entry in instances {
        let entry = entry?;
        if is_moving_leftover(&entry.file_name()) {
            continue;
        }
        // Follows links, as the pack step and the removal of the originals do.
        if !std::fs::metadata(entry.path()).is_ok_and(|meta| meta.is_dir()) {
            continue;
        }
        let metadata = Path::new(INSTANCES_FOLDER_NAME)
            .join(entry.file_name())
            .join(INSTANCE_METADATA_FOLDER_NAME);
        paths.push(metadata.join(INSTANCE_FILE));
        paths.extend(PACK_DIRS.iter().map(|dir| metadata.join(dir)));
    }
    Ok(paths)
}

/// Copies a file or a folder; a missing source and links are left out. Returns the files copied.
fn copy_entry(source: &Path, target: &Path) -> io::Result<usize> {
    let meta = match std::fs::symlink_metadata(source) {
        Ok(meta) => meta,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(0),
        Err(err) => return Err(err),
    };
    if meta.is_file() {
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::copy(source, target)?;
        return Ok(1);
    }
    if !meta.is_dir() {
        return Ok(0);
    }
    let mut copied = 0;
    for entry in std::fs::read_dir(source)? {
        let entry = entry?;
        copied += copy_entry(&entry.path(), &target.join(entry.file_name()))?;
    }
    Ok(copied)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::legacy::infra::quarantine::BACKUP_DIR_NAME;

    fn write(root: &Path, relative: &str, text: &str) {
        let path = root.join(relative);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    #[tokio::test]
    async fn should_copy_the_legacy_files_with_their_paths_but_not_the_credentials() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let copied = [
            "settings.json",
            "instance_settings.json",
            "aether_settings.json",
            "cache/java/java_versions.json",
            "instances/alpha/.metadata/instance.json",
            "instances/alpha/.metadata/pack/content.toml",
            "instances/alpha/.metadata/pack/mods/a.toml",
            "instances/beta/.metadata/pack.migrated/content.toml",
        ];
        for file in copied {
            write(root, file, file);
        }
        write(root, "credentials.json", "[]");
        write(root, "instances/alpha/mods/a.jar", "jar");

        let count = backup_legacy_files(
            &LegacyRoots::new(root.to_path_buf()),
            &["aether_settings.json"],
        )
        .await
        .unwrap();

        let backups: Vec<_> = std::fs::read_dir(root.join(BACKUP_DIR_NAME))
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .collect();
        assert_eq!(backups.len(), 1);
        let backup = &backups[0];
        assert_eq!(count, copied.len());
        for file in copied {
            assert_eq!(
                std::fs::read_to_string(backup.join(file)).unwrap(),
                file,
                "{file}"
            );
            assert!(root.join(file).exists(), "the original stays: {file}");
        }
        assert!(!backup.join("credentials.json").exists());
        assert!(!backup.join("instances/alpha/mods/a.jar").exists());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn should_copy_the_pack_of_a_linked_instance_folder_when_it_is_a_link() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("root");
        let elsewhere = dir.path().join("elsewhere");
        write(&elsewhere, ".metadata/pack/content.toml", "linked");
        std::fs::create_dir_all(root.join("instances")).unwrap();
        std::os::unix::fs::symlink(&elsewhere, root.join("instances/linked")).unwrap();

        let count = backup_legacy_files(&LegacyRoots::new(root.clone()), &[])
            .await
            .unwrap();

        assert_eq!(count, 1);
        let backup = std::fs::read_dir(root.join(BACKUP_DIR_NAME))
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        assert_eq!(
            std::fs::read_to_string(backup.join("instances/linked/.metadata/pack/content.toml"))
                .unwrap(),
            "linked"
        );
    }

    #[tokio::test]
    async fn should_not_list_a_moving_leftover_when_collecting_legacy_paths() {
        let dir = tempfile::tempdir().unwrap();
        write(
            dir.path(),
            "instances/alpha.moving/.metadata/instance.json",
            "x",
        );
        write(dir.path(), "instances/alpha/.metadata/instance.json", "x");

        let paths = legacy_paths(dir.path(), &[]).unwrap();

        assert!(
            paths
                .iter()
                .any(|path| path.starts_with("instances/alpha/"))
        );
        assert!(
            !paths
                .iter()
                .any(|path| path.starts_with("instances/alpha.moving"))
        );
    }
}
