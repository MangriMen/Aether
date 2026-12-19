//! Moves the instance folders of an old data directory into the one in use. 0.8 kept its data in
//! the app data directory, later builds in the app config directory; on Linux these differ
//! (`~/.local/share/aether.launcher` and `~/.config/aether.launcher`), so the later builds never
//! saw the instances of 0.8 there.

use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
};

use sqlx::SqlitePool;
use tracing::{info, warn};

use crate::features::{
    instance::{
        InstanceError, InstanceId, InstanceStorage, folder_key, infra::SqliteInstanceStorage,
    },
    settings::INSTANCES_FOLDER_NAME,
};

use super::super::{
    LegacyRoots,
    quarantine::{MoveError, move_path},
};
use super::run::{SkippedItem, StepOutcome};

/// The folders of an old data directory that are not moved, so that the user is told: the game
/// files and Java are downloaded again, and the plugins installed again.
const LEFT_IN_OLD_ROOT: [&str; 3] = ["plugins", "cache", ".minecraft"];

/// Moves every folder `<old root>/instances/<name>` to `<root>/instances/<name>`, whole (mods,
/// saves, `.metadata`), unless the name is taken: a folder of the same name is in the data
/// directory in use, or an instance of that id is in SQLite (both compared by [`folder_key`]).
/// A folder that is not moved stays where it is and is reported. One that could not be moved
/// leaves the step to run again on the next start.
pub async fn relocate_instances(
    roots: &LegacyRoots,
    pool: &SqlitePool,
) -> crate::Result<StepOutcome> {
    if roots.old_roots.is_empty() {
        return Ok(StepOutcome::default());
    }
    let stored: HashSet<String> = SqliteInstanceStorage::new(pool.clone())
        .stored_ids()
        .await?
        .iter()
        .map(|id| folder_key(id))
        .collect();
    let roots = roots.clone();
    let outcome = tokio::task::spawn_blocking(move || relocate(&roots, &stored))
        .await
        .map_err(io::Error::other)
        .flatten()
        .map_err(InstanceError::storage)?;
    Ok(outcome)
}

fn relocate(roots: &LegacyRoots, stored: &HashSet<String>) -> io::Result<StepOutcome> {
    let target_dir = roots.root.join(INSTANCES_FOLDER_NAME);
    let mut taken = folder_keys(&target_dir)?;
    let mut outcome = StepOutcome::default();
    for old_root in &roots.old_roots {
        relocate_root(old_root, &target_dir, stored, &mut taken, &mut outcome)?;
        outcome.skipped.extend(left_behind(old_root));
    }
    Ok(outcome)
}

fn relocate_root(
    old_root: &Path,
    target_dir: &Path,
    stored: &HashSet<String>,
    taken: &mut HashSet<String>,
    outcome: &mut StepOutcome,
) -> io::Result<()> {
    let source_dir = old_root.join(INSTANCES_FOLDER_NAME);
    let mut entries = match fs::read_dir(&source_dir) {
        Ok(entries) => entries.collect::<io::Result<Vec<_>>>()?,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(err) => return Err(err),
    };
    entries.sort_by_key(fs::DirEntry::file_name);

    for entry in entries {
        let source = entry.path();
        let kind = entry.file_type()?;
        if kind.is_symlink() {
            outcome.skipped.push(SkippedItem::new(
                source,
                "a link, not a folder; left in place, move it by hand",
            ));
            continue;
        }
        if !kind.is_dir() {
            continue;
        }
        let Some(name) = entry
            .file_name()
            .to_str()
            .filter(|name| InstanceId::try_from(*name).is_ok())
            .map(str::to_owned)
        else {
            outcome.skipped.push(SkippedItem::new(
                source,
                "the folder name is not an instance id; left in place",
            ));
            continue;
        };

        let key = folder_key(&name);
        let target = target_dir.join(&name);
        if taken.contains(&key) {
            outcome.skipped.push(SkippedItem::new(
                source,
                format!(
                    "the data folder in use has an instance folder of this name ({}); this one \
                     was left in place",
                    target.display()
                ),
            ));
            continue;
        }
        if stored.contains(&key) {
            outcome.skipped.push(SkippedItem::new(
                source,
                "Aether already has an instance with this id; this folder was left in place",
            ));
            continue;
        }

        if move_folder(source, &target, outcome) {
            taken.insert(key);
        }
    }
    Ok(())
}

/// Moves one instance folder and notes how it went in `outcome`. Returns whether the folder is
/// at `target` now.
fn move_folder(source: PathBuf, target: &Path, outcome: &mut StepOutcome) -> bool {
    match move_path(&source, target) {
        Ok(()) => {
            info!(
                "Moved the legacy instance folder {} to {}",
                source.display(),
                target.display()
            );
            outcome.imported += 1;
            true
        }
        // The copy is complete and in place; only the original is left over.
        Err(err @ MoveError::OriginalLeft(_)) => {
            warn!(
                "Moved the legacy instance folder {} to {}, but not removed it: {err}",
                source.display(),
                target.display()
            );
            outcome.imported += 1;
            outcome.skipped.push(SkippedItem::new(
                source,
                format!(
                    "copied to {}, but this folder could not be removed: delete what is left of \
                     it by hand",
                    target.display()
                ),
            ));
            true
        }
        Err(MoveError::NotMoved {
            error,
            partial_copy,
        }) => {
            warn!(
                "Failed to move the legacy instance folder {} to {}: {error}",
                source.display(),
                target.display()
            );
            let reason = if partial_copy {
                // The next start would find the name taken: trying again does not help.
                format!(
                    "could not be moved to {}: {error}. It was left in place, but a part of the \
                     copy is left there: delete that copy, then move this folder there by hand",
                    target.display()
                )
            } else {
                outcome.retry = true;
                format!(
                    "could not be moved to {}: {error}. It was left in place; Aether tries again \
                     on the next start",
                    target.display()
                )
            };
            outcome.skipped.push(SkippedItem::new(source, reason));
            false
        }
    }
}

/// The names under `dir`, as [`folder_key`] sees them.
fn folder_keys(dir: &Path) -> io::Result<HashSet<String>> {
    match fs::read_dir(dir) {
        Ok(entries) => entries
            .map(|entry| entry.map(|entry| folder_key(&entry.file_name().to_string_lossy())))
            .collect(),
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(HashSet::new()),
        Err(err) => Err(err),
    }
}

/// The note that the folders of `old_root` other than the instances were not moved.
fn left_behind(old_root: &Path) -> Option<SkippedItem> {
    let names: Vec<String> = LEFT_IN_OLD_ROOT
        .iter()
        .filter(|name| old_root.join(name).exists())
        .map(|name| format!("{name}/"))
        .collect();
    if names.is_empty() {
        return None;
    }
    Some(SkippedItem::new(
        PathBuf::from(old_root),
        format!(
            "{} of this old data folder were not moved: Aether downloads the game files and Java \
             again; plugins have to be installed again",
            names.join(" ")
        ),
    ))
}

#[cfg(test)]
mod tests {
    use crate::features::{
        instance::{InstanceBuilder, InstanceName},
        minecraft::{GameVersion, ModLoader},
    };

    use super::*;

    fn write(root: &Path, relative: &str, text: &str) {
        let path = root.join(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    #[tokio::test]
    async fn should_skip_an_old_root_folder_whose_id_is_taken() {
        let root = tempfile::tempdir().unwrap();
        let old = tempfile::tempdir().unwrap();
        let instances = SqliteInstanceStorage::in_memory().await;
        instances
            .upsert(
                &InstanceBuilder::new(
                    InstanceId::try_from("stored").unwrap(),
                    InstanceName::parse("Stored").unwrap(),
                    GameVersion::from_static("1.21.1"),
                    ModLoader::Fabric,
                )
                .build(),
            )
            .await
            .unwrap();
        // The folder name is taken in the data directory in use, the id in SQLite.
        write(root.path(), "instances/alpha/mods/new.jar", "new");
        write(old.path(), "instances/alpha/mods/old.jar", "old");
        write(old.path(), "instances/stored/mods/old.jar", "old");
        write(old.path(), "instances/free/mods/old.jar", "old");
        let roots = LegacyRoots {
            root: root.path().to_path_buf(),
            old_roots: vec![old.path().to_path_buf()],
        };

        let outcome = relocate_instances(&roots, instances.pool()).await.unwrap();

        let skipped: Vec<_> = outcome.skipped.iter().map(|item| &item.path).collect();
        assert_eq!(
            skipped,
            [
                &old.path().join("instances").join("alpha"),
                &old.path().join("instances").join("stored"),
            ]
        );
        assert!(!outcome.retry);
        assert_eq!(outcome.imported, 1);
        for kept in [
            "instances/alpha/mods/old.jar",
            "instances/stored/mods/old.jar",
        ] {
            assert!(old.path().join(kept).is_file(), "{kept}");
        }
        assert!(!root.path().join("instances/alpha/mods/old.jar").exists());
        assert!(!root.path().join("instances/stored").exists());
        assert!(root.path().join("instances/free/mods/old.jar").is_file());
    }
}
