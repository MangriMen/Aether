//! The import of the data of 0.8 and later builds into SQLite, for the bridge release: every step
//! in one place, in the order it runs. Goes, with `aether_core::features::legacy::infra::import`,
//! in the release after the bridge.

mod fs_app_settings_storage;
mod migrate_app_settings_to_sqlite;
mod report;

use aether_core::features::legacy::infra::import::{
    LegacyImport, LegacyImportReport, LegacyStep, steps,
};
use aether_core::features::legacy::infra::{LegacyMarker, LegacyRoots};
use sqlx::SqlitePool;

use super::fatal::show_warning;
use fs_app_settings_storage::FsAppSettingsStorage;
use migrate_app_settings_to_sqlite::import_app_settings;

const APP_SETTINGS_FILE_NAME: &str = "aether_settings.json";

/// The legacy files of the app, next to those of the core in the data directory in use (0.8 kept
/// them there on Linux too).
const APP_FILES: &[&str] = &[APP_SETTINGS_FILE_NAME];

/// Runs the import over the data directories `roots`, then tells the user in one dialog what it
/// could not do. Nothing here keeps the launcher from starting.
pub async fn run_and_report(roots: &LegacyRoots, pool: &SqlitePool) {
    let report = run(roots, pool).await;
    if let Some(message) = report::message(&report) {
        let _ = tauri::async_runtime::spawn_blocking(move || show_warning(&message)).await;
    }
}

async fn run(roots: &LegacyRoots, pool: &SqlitePool) -> LegacyImportReport {
    let mut import = LegacyImport::new(LegacyMarker::new(pool.clone()), env!("CARGO_PKG_VERSION"));
    match import.is_done().await {
        // Only the removal of the originals may be left.
        Ok(true) => {}
        Ok(false) => run_steps(&mut import, roots, pool).await,
        Err(err) => {
            tracing::error!("Failed to read the mark of the legacy import, skipped it: {err}");
            return LegacyImportReport::default();
        }
    }
    import
        .finish(|| steps::remove_originals(roots, pool, APP_FILES))
        .await;
    import.into_report(&roots.root).await
}

/// The steps, in order. A step that is done is skipped; one that fails does not stop the rest.
async fn run_steps(import: &mut LegacyImport, roots: &LegacyRoots, pool: &SqlitePool) {
    let root = roots.root.as_path();
    // First: every later step reads the instance folders where this puts them, and the backup
    // copies their files from there.
    import
        .run_step(LegacyStep::Relocate, || {
            steps::relocate_instances(roots, pool)
        })
        .await;
    // Until the folders are moved, more instances may still arrive, and the instances wait.
    let relocated = import.is_marked(LegacyStep::Relocate).await;
    import
        .run_step(LegacyStep::Backup, || steps::backup(roots, APP_FILES))
        .await;
    import
        .run_step(LegacyStep::Settings, || steps::import_settings(roots, pool))
        .await;
    import
        .run_step(LegacyStep::DefaultInstanceSettings, || {
            steps::import_default_instance_settings(roots, pool)
        })
        .await;
    import
        .run_step(LegacyStep::AppSettings, || import_app_settings(root, pool))
        .await;
    import
        .run_step(LegacyStep::Credentials, || {
            steps::import_credentials(roots, pool)
        })
        .await;
    import
        .run_step(LegacyStep::Instances, || {
            steps::import_instances(root, pool, relocated)
        })
        .await;
    // A pack is imported into the row of its instance: until the instances are done, a folder
    // without a row may still get one, and the packs wait for it.
    let instances_done = import.is_marked(LegacyStep::Instances).await;
    import
        .run_step(LegacyStep::Packs, || {
            steps::import_packs(root, pool, instances_done)
        })
        .await;
    import
        .run_step(LegacyStep::Java, || steps::import_java(roots, pool))
        .await;
    import
        .run_step(LegacyStep::MetadataCache, || {
            steps::clean_metadata_cache(root)
        })
        .await;
}

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};
    use std::sync::Arc;

    use aether_core::features::auth::CredentialsStorage;
    use aether_core::features::auth::infra::SqliteCredentialsStorage;
    use aether_core::features::instance::infra::{SqliteInstanceStorage, SqlitePackStorage};
    use aether_core::features::instance::{
        ContentPath, InstanceBuilder, InstanceId, InstanceName, InstanceStorage, PackFile,
        PackStorage,
    };
    use aether_core::features::legacy::infra::LEGACY_IMPORT_KEY;
    use aether_core::features::legacy::infra::import::FsInstanceStorage;
    use aether_core::features::minecraft::{GameVersion, ModLoader};
    use aether_core::features::settings::infra::{
        SqliteDefaultInstanceSettingsStorage, SqliteSettingsStorage,
    };
    use aether_core::features::settings::{
        DefaultInstanceSettings, DefaultInstanceSettingsStorage, LocationInfo, Settings,
        SettingsStorage,
    };
    use aether_core::shared::hash::{FileHash, HashAlgorithm};
    use aether_core::shared::io::infra::copy_dir_all;
    use sqlx::Row;
    use tempfile::TempDir;

    use super::*;
    use crate::features::settings::infra::SqliteAppSettingsStorage;
    use crate::features::settings::{
        ActionOnInstanceLaunch, AppSettings, AppSettingsStorage, WindowEffect,
    };

    /// A data directory of 0.8.7 (core pinned at `6c3b3f0a`), each file as that version wrote it.
    fn core_fixture() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../packages/aether-core/src/features/legacy/infra/import/fixtures/v0_8_7")
    }

    /// The `aether_settings.json` of 0.8.7, which the app kept in the same directory.
    fn app_fixture() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("src/core/infra/tauri/setup/legacy_import/fixtures")
            .join(APP_SETTINGS_FILE_NAME)
    }

    /// The sha1 of the `mods/a.jar` of the fixture.
    const JAR_SHA1: &str = "f92e777f4341930bad9b2422283c4680d00dbc06";

    struct Setup {
        _dir: TempDir,
        root: PathBuf,
        /// The data directory of 0.8 on Linux, when it is not the one in use.
        old: Option<TempDir>,
        pool: SqlitePool,
    }

    impl Setup {
        /// An empty data directory and a database with every migration applied.
        async fn empty() -> Self {
            // One connection: every connection to an in-memory database gets its own copy.
            let pool = sqlx::pool::PoolOptions::new()
                .max_connections(1)
                .connect("sqlite::memory:")
                .await
                .unwrap();
            super::super::migrations::run_migrations(pool.clone())
                .await
                .unwrap();
            let dir = TempDir::new().unwrap();
            Self {
                root: dir.path().to_path_buf(),
                _dir: dir,
                old: None,
                pool,
            }
        }

        async fn v0_8_7() -> Self {
            let setup = Self::empty().await;
            copy_dir_all(core_fixture(), &setup.root).unwrap();
            std::fs::copy(app_fixture(), setup.root.join(APP_SETTINGS_FILE_NAME)).unwrap();
            setup
        }

        /// 0.8.7 on Linux: its data in the old data directory, but `aether_settings.json` in the
        /// one in use, and nothing else there.
        async fn v0_8_7_in_old_root() -> Self {
            let mut setup = Self::empty().await;
            let old = TempDir::new().unwrap();
            copy_dir_all(core_fixture(), old.path()).unwrap();
            std::fs::copy(app_fixture(), setup.root.join(APP_SETTINGS_FILE_NAME)).unwrap();
            setup.old = Some(old);
            setup
        }

        fn old_root(&self) -> &Path {
            self.old.as_ref().unwrap().path()
        }

        async fn run(&self) -> LegacyImportReport {
            let roots = LegacyRoots {
                root: self.root.clone(),
                old_roots: self
                    .old
                    .iter()
                    .map(|old| old.path().to_path_buf())
                    .collect(),
            };
            run(&roots, &self.pool).await
        }

        fn alpha() -> InstanceId {
            InstanceId::try_from("alpha").unwrap()
        }

        async fn marker(&self, key: &str) -> Option<String> {
            LegacyMarker::new(self.pool.clone()).get(key).await.unwrap()
        }

        async fn pack_rows(&self) -> i64 {
            sqlx::query_scalar("SELECT COUNT(*) FROM pack_files")
                .fetch_one(&self.pool)
                .await
                .unwrap()
        }

        fn write(&self, relative: &str, text: &str) {
            let path = self.root.join(relative);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }

        /// Every row of every table but `skip`, without the `updated_at` columns, as text.
        async fn tables(&self, skip: &str) -> Vec<String> {
            // Runtime queries: the table and column names are read from the schema.
            let tables: Vec<String> = sqlx::query_scalar(
                "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
            )
            .fetch_all(&self.pool)
            .await
            .unwrap();
            let mut rows = Vec::new();
            for table in tables.into_iter().filter(|table| table != skip) {
                let columns: Vec<String> =
                    sqlx::query_scalar("SELECT name FROM pragma_table_info(?)")
                        .bind(&table)
                        .fetch_all(&self.pool)
                        .await
                        .unwrap();
                let values: Vec<String> = columns
                    .iter()
                    .filter(|column| *column != "updated_at")
                    .map(|column| format!("quote(\"{column}\")"))
                    .collect();
                let query = format!("SELECT {} FROM \"{table}\"", values.join(" || '|' || "));
                let mut table_rows: Vec<String> = sqlx::query(sqlx::AssertSqlSafe(query))
                    .fetch_all(&self.pool)
                    .await
                    .unwrap()
                    .iter()
                    .map(|row| format!("{table}: {}", row.get::<String, _>(0)))
                    .collect();
                table_rows.sort();
                rows.extend(table_rows);
            }
            rows
        }

        /// Every file under the data directory with its content.
        fn files(&self) -> Vec<(PathBuf, Vec<u8>)> {
            fn walk(dir: &Path, root: &Path, out: &mut Vec<(PathBuf, Vec<u8>)>) {
                for entry in std::fs::read_dir(dir).unwrap() {
                    let path = entry.unwrap().path();
                    if path.is_dir() {
                        walk(&path, root, out);
                    } else {
                        let relative = path.strip_prefix(root).unwrap().to_path_buf();
                        out.push((relative, std::fs::read(&path).unwrap()));
                    }
                }
            }
            let mut files = Vec::new();
            walk(&self.root, &self.root, &mut files);
            files.sort();
            files
        }
    }

    #[tokio::test]
    async fn should_import_a_v0_8_7_data_dir() {
        let setup = Setup::v0_8_7().await;

        let report = setup.run().await;

        assert!(report.is_empty(), "{report:?}");
        let pool = || setup.pool.clone();

        let settings = SqliteSettingsStorage::new(pool()).get().await.unwrap();
        assert_eq!(settings.max_concurrent_downloads().get(), 7);
        assert!(settings.enabled_plugins().contains("aether.example"));

        let defaults = SqliteDefaultInstanceSettingsStorage::new(pool())
            .get()
            .await
            .unwrap();
        assert_eq!(defaults.launch_args(), ["-XX:+UseG1GC"]);
        assert_eq!(defaults.memory().maximum().get(), 4096);
        assert_eq!(defaults.window().game_resolution().width(), 1280);
        assert_eq!(defaults.hooks().pre_launch(), "echo pre");

        let app = SqliteAppSettingsStorage::new(pool()).get().await.unwrap();
        assert_eq!(app.action_on_instance_launch, ActionOnInstanceLaunch::Hide);
        assert!(app.transparent);
        assert_eq!(app.window_effect, WindowEffect::MicaDark);

        let accounts = SqliteCredentialsStorage::new(pool()).list().await.unwrap();
        let mut names: Vec<_> = accounts
            .iter()
            .map(|account| (account.username().to_string(), account.is_active()))
            .collect();
        names.sort();
        assert_eq!(
            names,
            [("Alice".to_owned(), true), ("Bob".to_owned(), false)]
        );

        let instance = SqliteInstanceStorage::new(pool())
            .get(&Setup::alpha())
            .await
            .unwrap();
        assert_eq!(instance.name().as_str(), "Alpha");

        let record = SqlitePackStorage::new(pool())
            .get_pack_file(&Setup::alpha(), &ContentPath::parse("mods/a.jar").unwrap())
            .await
            .unwrap();
        assert_eq!(
            record.hash,
            FileHash::new(HashAlgorithm::Sha1, JAR_SHA1).unwrap()
        );
        assert_eq!(
            record.update_provider_id,
            Some("aether#modrinth".parse().unwrap())
        );

        assert!(setup.marker(LEGACY_IMPORT_KEY).await.is_some());
        for removed in [
            "settings.json",
            "instance_settings.json",
            "credentials.json",
            APP_SETTINGS_FILE_NAME,
            "instances/alpha/.metadata/pack",
        ] {
            assert!(!setup.root.join(removed).exists(), "{removed}");
        }
        let backup = report_backup(&setup.root);
        assert!(backup.join("settings.json").is_file());
        assert!(
            backup
                .join("instances/alpha/.metadata/pack/mods/a.toml")
                .is_file()
        );
        assert!(!backup.join("credentials.json").exists());
    }

    #[tokio::test]
    async fn should_move_an_old_root_instance_folder_into_the_new_root() {
        let setup = Setup::v0_8_7_in_old_root().await;

        let report = setup.run().await;

        // Only the note on what of the old data folder stays there.
        assert!(report.failed.is_empty(), "{report:?}");
        assert_eq!(report.skipped.len(), 1, "{report:?}");
        let (step, note) = &report.skipped[0];
        assert_eq!(*step, LegacyStep::Relocate);
        assert_eq!(note.path, setup.old_root());
        assert!(note.reason.contains("cache/"), "{}", note.reason);

        assert!(setup.root.join("instances/alpha/mods/a.jar").is_file());
        assert!(!setup.old_root().join("instances/alpha").exists());
        let instance = SqliteInstanceStorage::new(setup.pool.clone())
            .get(&Setup::alpha())
            .await
            .unwrap();
        assert_eq!(instance.name().as_str(), "Alpha");
        assert_eq!(setup.pack_rows().await, 1);
        assert!(setup.marker(LEGACY_IMPORT_KEY).await.is_some());
    }

    #[tokio::test]
    async fn should_import_settings_from_the_old_root_when_the_new_root_has_none() {
        let setup = Setup::v0_8_7_in_old_root().await;

        setup.run().await;

        let pool = || setup.pool.clone();
        let settings = SqliteSettingsStorage::new(pool()).get().await.unwrap();
        assert_eq!(settings.max_concurrent_downloads().get(), 7);
        let defaults = SqliteDefaultInstanceSettingsStorage::new(pool())
            .get()
            .await
            .unwrap();
        assert_eq!(defaults.memory().maximum().get(), 4096);
        let accounts = SqliteCredentialsStorage::new(pool()).list().await.unwrap();
        assert_eq!(accounts.len(), 2);

        // Copied into the backup, then removed from the old data folder.
        let backup = report_backup(&setup.root).join("app-data");
        for file in [
            "settings.json",
            "instance_settings.json",
            "credentials.json",
        ] {
            assert!(!setup.old_root().join(file).exists(), "{file}");
        }
        assert!(backup.join("settings.json").is_file());
        assert!(backup.join("instance_settings.json").is_file());
        assert!(!backup.join("credentials.json").exists());
    }

    /// The one backup under `root`.
    fn report_backup(root: &Path) -> PathBuf {
        let mut backups: Vec<_> = std::fs::read_dir(root.join("legacy-backup"))
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .collect();
        assert_eq!(backups.len(), 1);
        backups.remove(0)
    }

    #[tokio::test]
    async fn should_change_nothing_when_the_import_runs_again() {
        let setup = Setup::v0_8_7().await;
        setup.run().await;
        let tables = setup.tables("").await;
        let files = setup.files();

        let report = setup.run().await;

        assert!(report.is_empty(), "{report:?}");
        assert_eq!(setup.tables("").await, tables);
        assert_eq!(setup.files(), files);
    }

    #[tokio::test]
    async fn should_retry_packs_when_instances_failed_in_a_previous_run() {
        let setup = Setup::v0_8_7().await;
        // The instances can no longer be read, while their ids still can.
        sqlx::query("ALTER TABLE instances RENAME COLUMN game_version TO broken")
            .execute(&setup.pool)
            .await
            .unwrap();

        let first = setup.run().await;

        assert_eq!(first.failed.len(), 1, "{first:?}");
        assert_eq!(first.failed[0].step, LegacyStep::Instances);
        assert!(first.skipped.is_empty(), "{first:?}");
        assert_eq!(setup.pack_rows().await, 0);
        assert_eq!(setup.marker("legacy_import.packs").await, None);
        assert_eq!(setup.marker(LEGACY_IMPORT_KEY).await, None);

        sqlx::query("ALTER TABLE instances RENAME COLUMN broken TO game_version")
            .execute(&setup.pool)
            .await
            .unwrap();
        let second = setup.run().await;

        assert!(second.is_empty(), "{second:?}");
        SqliteInstanceStorage::new(setup.pool.clone())
            .get(&Setup::alpha())
            .await
            .unwrap();
        assert_eq!(setup.pack_rows().await, 1);
        assert!(setup.marker(LEGACY_IMPORT_KEY).await.is_some());
    }

    #[tokio::test]
    async fn should_leave_sqlite_unchanged_when_a_v0_9_data_dir_has_stale_files() {
        let setup = Setup::empty().await;
        let pool = || setup.pool.clone();
        let instance = |name: &str| {
            InstanceBuilder::new(
                Setup::alpha(),
                InstanceName::parse(name).unwrap(),
                GameVersion::from_static("1.21.1"),
                ModLoader::Fabric,
            )
            .build()
        };
        SqliteInstanceStorage::new(pool())
            .upsert(&instance("Fresh"))
            .await
            .unwrap();
        SqlitePackStorage::new(pool())
            .update_pack_file(
                &Setup::alpha(),
                &ContentPath::parse("mods/a.jar").unwrap(),
                &PackFile::from_hash(
                    "a.jar".to_owned(),
                    FileHash::new(HashAlgorithm::Sha1, JAR_SHA1).unwrap(),
                ),
            )
            .await
            .unwrap();
        SqliteSettingsStorage::new(pool())
            .upsert(Settings::default())
            .await
            .unwrap();
        SqliteDefaultInstanceSettingsStorage::new(pool())
            .upsert(DefaultInstanceSettings::default())
            .await
            .unwrap();
        SqliteAppSettingsStorage::new(pool())
            .upsert(AppSettings::default())
            .await
            .unwrap();
        // The instance file 0.9 left behind (V2, written by the storage it used), stale since,
        // and the empty pack index it made in every instance it opened.
        let location = Arc::new(LocationInfo::new(setup.root.clone(), setup.root.clone()));
        FsInstanceStorage::new(location)
            .upsert(&instance("Stale"))
            .await
            .unwrap();
        setup.write(
            "instances/alpha/.metadata/pack/content.toml",
            "files = []\n",
        );
        setup.write("instances/beta/.metadata/pack/content.toml", "files = []\n");
        let before = setup.tables("app_meta").await;

        let report = setup.run().await;

        assert!(report.is_empty(), "{report:?}");
        assert_eq!(setup.tables("app_meta").await, before);
    }

    #[tokio::test]
    async fn should_report_unreadable_pack_and_instance_files() {
        let setup = Setup::v0_8_7().await;
        setup.write("instances/broken/.metadata/instance.json", "{ not json");
        setup.write("instances/alpha/.metadata/pack/content.toml", "not toml [[");

        let report = setup.run().await;

        assert!(report.failed.is_empty(), "{report:?}");
        let skipped: Vec<_> = report
            .skipped
            .iter()
            .map(|(step, item)| (*step, item.path.clone()))
            .collect();
        assert_eq!(
            skipped,
            [
                (
                    LegacyStep::Instances,
                    setup
                        .root
                        .join("instances/broken")
                        .join(".metadata")
                        .join("instance.json")
                ),
                (
                    LegacyStep::Packs,
                    setup
                        .root
                        .join("instances/alpha")
                        .join(".metadata")
                        .join("pack")
                        .join("content.toml")
                ),
            ]
        );
        assert_eq!(report.backup_dir, Some(report_backup(&setup.root)));
        let text = report::message(&report).unwrap();
        assert!(text.contains("Instances:\n- 1 not moved:"), "{text}");
    }

    #[tokio::test]
    async fn should_not_point_at_a_backup_when_the_backup_step_failed() {
        let setup = Setup::v0_8_7().await;
        setup.write("instances/broken/.metadata/instance.json", "{ not json");
        // A file where the backup folder goes: the copy cannot be made.
        setup.write("legacy-backup", "not a folder");

        let report = setup.run().await;

        assert!(
            report
                .failed
                .iter()
                .any(|failed| failed.step == LegacyStep::Backup),
            "{report:?}"
        );
        assert!(!report.skipped.is_empty(), "{report:?}");
        assert_eq!(report.backup_dir, None);
    }
}
