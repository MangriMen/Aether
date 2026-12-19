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

use super::{
    LegacyCredentialsOutcome, PackSkipReason, SkippedPackEntry,
    backup::{backup_legacy_files, remove_legacy_originals},
    fs_credentials_storage::FsCredentialsStorage,
    fs_default_instance_settings_storage::FsDefaultInstanceSettingsStorage,
    fs_instance_storage::FsInstanceStorage,
    fs_pack_storage::FsPackStorage,
    fs_settings_storage::FsSettingsStorage,
    migrate_credentials_to_sqlite::migrate_credentials_to_sqlite,
    migrate_default_instance_settings_to_sqlite::migrate_default_instance_settings_to_sqlite,
    migrate_instances_to_sqlite::migrate_instances_to_sqlite,
    migrate_java_to_sqlite::migrate_java_to_sqlite,
    migrate_minecraft_metadata_to_sqlite::migrate_minecraft_metadata_to_sqlite,
    migrate_packs_to_sqlite::{migrate_packs_to_sqlite, owner_of},
    migrate_settings_to_sqlite::migrate_settings_to_sqlite,
    run::{SkippedItem, StepOutcome},
};

/// Where earlier builds archived the legacy files they had imported.
const MIGRATED_DIR_NAME: &str = "migrated";

/// The data directory as 0.8 laid it out: settings, instances and caches under one root.
fn location(root: &Path) -> Arc<LocationInfo> {
    Arc::new(LocationInfo::new(root.to_path_buf(), root.to_path_buf()))
}

/// Copies the legacy files into the legacy backup; `extra_files` are those of the app, relative
/// to `root`.
pub async fn backup(root: &Path, extra_files: &[&str]) -> std::io::Result<StepOutcome> {
    Ok(StepOutcome::imported(
        backup_legacy_files(root, extra_files).await?,
    ))
}

pub async fn import_settings(root: &Path, pool: &SqlitePool) -> crate::Result<StepOutcome> {
    migrate_settings_to_sqlite(
        &FsSettingsStorage::new(root),
        &SqliteSettingsStorage::new(pool.clone()),
    )
    .await
}

pub async fn import_default_instance_settings(
    root: &Path,
    pool: &SqlitePool,
) -> crate::Result<StepOutcome> {
    migrate_default_instance_settings_to_sqlite(
        &FsDefaultInstanceSettingsStorage::new(root),
        &SqliteDefaultInstanceSettingsStorage::new(pool.clone()),
    )
    .await
}

/// The accounts file is not in the backup (it holds tokens in plain text): it is deleted here
/// once its accounts are in SQLite, or when it cannot be read.
pub async fn import_credentials(root: &Path, pool: &SqlitePool) -> crate::Result<StepOutcome> {
    let fs = FsCredentialsStorage::new(root);
    let outcome = migrate_credentials_to_sqlite(
        &fs,
        &SqliteCredentialsStorage::new(pool.clone()),
        MIGRATED_DIR_NAME,
    )
    .await?;
    Ok(match outcome {
        LegacyCredentialsOutcome::Done => StepOutcome::default(),
        LegacyCredentialsOutcome::UnreadableRemoved => StepOutcome::skipped(SkippedItem::new(
            fs.get_file_path(),
            "the file could not be read, so it was deleted; sign in again",
        )),
        // Deleting it is tried again on the next start.
        LegacyCredentialsOutcome::PlaintextNotRemoved(path) => StepOutcome {
            skipped: vec![SkippedItem::new(
                path,
                "this file holds your account tokens in plain text and could not be deleted; \
                 delete it by hand",
            )],
            retry: true,
            ..StepOutcome::default()
        },
    })
}

pub async fn import_instances(root: &Path, pool: &SqlitePool) -> crate::Result<StepOutcome> {
    migrate_instances_to_sqlite(
        &FsInstanceStorage::new(location(root)),
        &SqliteInstanceStorage::new(pool.clone()),
    )
    .await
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

pub async fn import_java(root: &Path, pool: &SqlitePool) -> crate::Result<StepOutcome> {
    migrate_java_to_sqlite(
        &location(root).java_dir(),
        &FsJavaInstallationService,
        &SqliteJavaStorage::new(pool.clone()),
    )
    .await
}

pub async fn clean_metadata_cache(root: &Path) -> Result<StepOutcome, Infallible> {
    Ok(migrate_minecraft_metadata_to_sqlite(&location(root).cache_dir()).await)
}

/// Removes the original legacy files once the import is done: those of `root` and
/// `extra_files`, and the legacy packs of the instance folders that have a row. A folder without
/// one keeps everything, as does every `instance.json` the import did not take.
pub async fn remove_originals(
    root: &Path,
    pool: &SqlitePool,
    extra_files: &[&str],
) -> crate::Result<()> {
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
    remove_legacy_originals(root, extra_files, &owned)
        .await
        .map_err(InstanceError::storage)?;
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

        remove_originals(root, instances.pool(), &[]).await.unwrap();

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
}
