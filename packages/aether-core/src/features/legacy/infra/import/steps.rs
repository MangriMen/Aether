//! The steps of the legacy import over one data directory, as the coordinator runs them. A step
//! returns what it did, or the error that kept it from doing it at all.

use std::{convert::Infallible, path::Path, sync::Arc};

use sqlx::SqlitePool;

use crate::{
    core::domain::error_chain,
    features::{
        auth::infra::SqliteCredentialsStorage,
        instance::{
            InstanceError, InstanceId, InstanceStorage,
            infra::{SqliteInstanceStorage, SqlitePackStorage},
        },
        java::infra::{FsJavaInstallationService, SqliteJavaStorage},
        settings::{
            LocationInfo,
            infra::{SqliteDefaultInstanceSettingsStorage, SqliteSettingsStorage},
        },
    },
};

use super::super::LegacyRoots;
use super::{
    backup::{backup_legacy_files, remove_legacy_originals},
    fs_credentials_storage::FsCredentialsStorage,
    fs_default_instance_settings_storage::FsDefaultInstanceSettingsStorage,
    fs_instance_storage::FsInstanceStorage,
    fs_pack_storage::FsPackStorage,
    fs_settings_storage::FsSettingsStorage,
    migrate_credentials_to_sqlite::{
        LegacyCredentialsOutcome, WhenAccountsStored, migrate_credentials_to_sqlite,
    },
    migrate_default_instance_settings_to_sqlite::migrate_default_instance_settings_to_sqlite,
    migrate_instances_to_sqlite::migrate_instances_to_sqlite,
    migrate_java_to_sqlite::{LEGACY_JAVA_INDEX, migrate_java_to_sqlite},
    migrate_packs_to_sqlite::{
        PackSkipReason, SkippedPackEntry, migrate_packs_to_sqlite, owner_of,
    },
    migrate_settings_to_sqlite::migrate_settings_to_sqlite,
    remove_minecraft_metadata_cache::remove_minecraft_metadata_cache,
    run::{SkippedItem, StepOutcome},
};

pub use super::relocate::relocate_instances;

const SETTINGS_FILE_NAME: &str = "settings.json";
const DEFAULT_INSTANCE_SETTINGS_FILE_NAME: &str = "instance_settings.json";

/// The data directory as 0.8 laid it out: settings, instances and caches under one root.
fn location(root: &Path) -> Arc<LocationInfo> {
    Arc::new(LocationInfo::new(root.to_path_buf(), root.to_path_buf()))
}

/// The root the legacy file `file` is read from: the data directory in use when it has the file,
/// or else the first old one that has it.
fn source_root<'a>(roots: &'a LegacyRoots, file: &str) -> &'a Path {
    roots
        .all()
        .find(|root| root.join(file).exists())
        .unwrap_or(&roots.root)
}

/// Copies the legacy files into the legacy backup; `extra_files` are those of the app, relative
/// to the data directory in use.
pub async fn backup(roots: &LegacyRoots, extra_files: &[&str]) -> std::io::Result<StepOutcome> {
    Ok(StepOutcome::imported(
        backup_legacy_files(roots, extra_files).await?,
    ))
}

pub async fn import_settings(roots: &LegacyRoots, pool: &SqlitePool) -> crate::Result<StepOutcome> {
    migrate_settings_to_sqlite(
        &FsSettingsStorage::new(source_root(roots, SETTINGS_FILE_NAME)),
        &SqliteSettingsStorage::new(pool.clone()),
    )
    .await
}

pub async fn import_default_instance_settings(
    roots: &LegacyRoots,
    pool: &SqlitePool,
) -> crate::Result<StepOutcome> {
    migrate_default_instance_settings_to_sqlite(
        &FsDefaultInstanceSettingsStorage::new(source_root(
            roots,
            DEFAULT_INSTANCE_SETTINGS_FILE_NAME,
        )),
        &SqliteDefaultInstanceSettingsStorage::new(pool.clone()),
    )
    .await
}

/// Takes the accounts file of every root, the data directory in use first. The file is not in
/// the backup (it holds tokens in plain text): it is deleted here once its accounts are in
/// SQLite, or when it cannot be read.
pub async fn import_credentials(
    roots: &LegacyRoots,
    pool: &SqlitePool,
) -> crate::Result<StepOutcome> {
    let sqlite = SqliteCredentialsStorage::new(pool.clone());
    let mut step = StepOutcome::default();
    for (index, root) in roots.all().enumerate() {
        // A file in the data directory in use is one an earlier build imported when the
        // database has accounts; no build read the one of an old root.
        let when_stored = if index == 0 {
            WhenAccountsStored::Discard
        } else {
            WhenAccountsStored::AddMissing
        };
        let fs = FsCredentialsStorage::new(root);
        let outcome = migrate_credentials_to_sqlite(&fs, &sqlite, when_stored).await?;
        match outcome {
            LegacyCredentialsOutcome::Done => {}
            LegacyCredentialsOutcome::UnreadableRemoved => step.skipped.push(SkippedItem::new(
                fs.get_file_path(),
                "the file could not be read, so it was deleted; sign in again",
            )),
            // Deleting it is tried again on the next start.
            LegacyCredentialsOutcome::PlaintextNotRemoved(path) => {
                step.skipped.push(SkippedItem::new(
                    path,
                    "this file holds your account tokens in plain text and could not be \
                     deleted; delete it by hand",
                ));
                step.retry = true;
                step.retry_always = true;
            }
        }
    }
    Ok(step)
}

/// `relocated`: whether the move of the instance folders of the old roots is done. Until it is,
/// a folder may still arrive, so the step is left to run again.
pub async fn import_instances(
    root: &Path,
    pool: &SqlitePool,
    relocated: bool,
) -> crate::Result<StepOutcome> {
    let mut outcome = migrate_instances_to_sqlite(
        &FsInstanceStorage::new(location(root)),
        &SqliteInstanceStorage::new(pool.clone()),
    )
    .await?;
    outcome.retry |= !relocated;
    Ok(outcome)
}

/// `instances_done`: whether the instance step is done. Until it is, a pack whose folder has no
/// row may still get one, so the step is left to run again rather than report it.
pub async fn import_packs(
    root: &Path,
    pool: &SqlitePool,
    instances_done: bool,
) -> crate::Result<StepOutcome> {
    let outcome = migrate_packs_to_sqlite(
        &SqliteInstanceStorage::new(pool.clone()),
        &FsPackStorage::new(location(root)),
        &SqlitePackStorage::new(pool.clone()),
    )
    .await?;

    let mut step = StepOutcome::imported(outcome.imported);
    for skipped in outcome.skipped {
        match skipped.reason {
            PackSkipReason::NoInstance if !instances_done => step.retry = true,
            // Left out on purpose: the file on disk is not the one its record describes.
            PackSkipReason::ChangedOnDisk => {}
            // The database may work on the next start: the step is not marked, so the legacy
            // pack is not removed.
            PackSkipReason::Storage(_) => {
                step.retry = true;
                step.skipped.push(describe_pack_entry(skipped));
            }
            _ => step.skipped.push(describe_pack_entry(skipped)),
        }
    }
    Ok(step)
}

fn describe_pack_entry(skipped: SkippedPackEntry) -> SkippedItem {
    let reason = error_chain(&skipped.reason);
    let reason = match skipped.entry {
        Some(entry) => format!("\"{entry}\": {reason}"),
        None => reason,
    };
    SkippedItem::new(skipped.path, reason)
}

/// The Java installs of an old root stay there: they are found in its Java folder, which is not
/// moved.
pub async fn import_java(roots: &LegacyRoots, pool: &SqlitePool) -> crate::Result<StepOutcome> {
    let java_dir = roots
        .all()
        .map(|root| location(root).java_dir())
        .find(|dir| dir.join(LEGACY_JAVA_INDEX).exists())
        .unwrap_or_else(|| location(&roots.root).java_dir());
    migrate_java_to_sqlite(
        &java_dir,
        &FsJavaInstallationService,
        &SqliteJavaStorage::new(pool.clone()),
    )
    .await
}

pub async fn clean_metadata_cache(root: &Path) -> Result<StepOutcome, Infallible> {
    remove_minecraft_metadata_cache(&location(root).cache_dir()).await;
    Ok(StepOutcome::default())
}

/// Removes the original legacy files once the import is done: those of every root and
/// `extra_files` (of the data directory in use), and the legacy packs of the instance folders of
/// the data directory in use that have a row. A folder without one keeps everything, as does
/// every `instance.json` the import did not take. The folders left in an old root were not
/// moved, so not imported: they keep everything too.
pub async fn remove_originals(
    roots: &LegacyRoots,
    pool: &SqlitePool,
    extra_files: &[&str],
) -> crate::Result<()> {
    let root = roots.root.as_path();
    // A stored id that is not a valid id names no folder.
    let stored: Vec<InstanceId> = SqliteInstanceStorage::new(pool.clone())
        .stored_ids()
        .await?
        .into_iter()
        .filter_map(|id| InstanceId::try_from(id).ok())
        .collect();
    let owned: Vec<InstanceId> = FsPackStorage::new(location(root))
        .instance_folders()
        .await
        .map_err(InstanceError::storage)?
        .into_iter()
        .filter(|folder| owner_of(folder, &stored).is_some())
        .collect();
    let mut removed = remove_legacy_originals(root, extra_files, &owned).await;
    for old_root in &roots.old_roots {
        let old_removed = remove_legacy_originals(old_root, &[], &[]).await;
        removed = removed.and(old_removed);
    }
    removed.map_err(InstanceError::storage)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use crate::features::{
        instance::{InstanceBuilder, InstanceName},
        minecraft::{GameVersion, ModLoader},
    };

    use super::*;

    #[tokio::test]
    async fn should_remove_the_legacy_pack_only_of_an_instance_with_a_row() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let instances = SqliteInstanceStorage::in_memory().await;
        let owned = InstanceId::try_from("owned").unwrap();
        instances
            .upsert(
                &InstanceBuilder::new(
                    owned.clone(),
                    InstanceName::parse("Owned").unwrap(),
                    GameVersion::from_static("1.21.1"),
                    ModLoader::Fabric,
                )
                .build(),
            )
            .await
            .unwrap();
        let files = [
            "settings.json",
            "instance_settings.json",
            "cache/java/java_versions.json",
            "instances/owned/.metadata/pack/content.toml",
            "instances/owned/.metadata/pack.migrated/content.toml",
            "instances/stray/.metadata/instance.json",
            "instances/stray/.metadata/pack/content.toml",
            "instances/stray/.metadata/pack.migrated/content.toml",
        ];
        for file in files {
            let path = root.join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, "x").unwrap();
        }

        remove_originals(&LegacyRoots::new(root.to_path_buf()), instances.pool(), &[])
            .await
            .unwrap();

        for removed in &files[..5] {
            assert!(!root.join(removed).exists(), "{removed}");
        }
        assert!(!root.join("instances/owned/.metadata/pack").exists());
        assert!(
            !root
                .join("instances/owned/.metadata/pack.migrated")
                .exists()
        );
        for kept in &files[5..] {
            assert!(root.join(kept).exists(), "{kept}");
        }
    }

    #[tokio::test]
    async fn should_retry_the_pack_step_when_the_database_fails() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let instances = SqliteInstanceStorage::in_memory().await;
        instances
            .upsert(
                &InstanceBuilder::new(
                    InstanceId::try_from("owned").unwrap(),
                    InstanceName::parse("Owned").unwrap(),
                    GameVersion::from_static("1.21.1"),
                    ModLoader::Fabric,
                )
                .build(),
            )
            .await
            .unwrap();
        for (file, text) in [
            (
                "instances/owned/.metadata/pack/content.toml",
                "[[files]]\nfile = \"mods/a.jar\"\n",
            ),
            (
                "instances/owned/.metadata/pack/mods/a.toml",
                "file-name = \"a.jar\"\nhash = \"f92e777f4341930bad9b2422283c4680d00dbc06\"\n",
            ),
            ("instances/owned/mods/a.jar", "jar"),
        ] {
            let path = root.join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        sqlx::query("DROP TABLE pack_files")
            .execute(instances.pool())
            .await
            .unwrap();

        let outcome = import_packs(root, instances.pool(), true).await.unwrap();

        assert!(outcome.retry);
        assert_eq!(outcome.skipped.len(), 1);
    }
}
