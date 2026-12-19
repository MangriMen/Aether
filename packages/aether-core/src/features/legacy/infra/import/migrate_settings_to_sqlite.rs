use tracing::info;

use crate::{
    core::domain::error_chain,
    features::settings::{SettingsStorage, infra::SqliteSettingsStorage},
};

use super::{
    fs_settings_storage::FsSettingsStorage,
    run::{SkippedItem, StepOutcome},
};

/// Copies the legacy `settings.json` into SQLite unless SQLite has the settings row. The file
/// stays: it is removed once the whole import is done.
pub async fn migrate_settings_to_sqlite(
    fs_storage: &FsSettingsStorage,
    sqlite_storage: &SqliteSettingsStorage,
) -> crate::Result<StepOutcome> {
    let old_path = fs_storage.get_file_path();

    // No need to migrate
    // A row that cannot be told apart from a failed read must not be overwritten: the error
    // retries the step.
    if !old_path.exists() || sqlite_storage.exists().await? {
        return Ok(StepOutcome::default());
    }

    let old_settings = match fs_storage.get().await {
        Ok(value) => value,
        Err(err) => {
            return Ok(StepOutcome::skipped(SkippedItem::new(
                old_path,
                error_chain(&err),
            )));
        }
    };

    info!("Legacy settings found. Starting migration to SQLite...");

    sqlite_storage.upsert(old_settings).await?;

    Ok(StepOutcome::imported(1))
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;
    use crate::features::settings::{MaxConcurrentDownloads, Settings};

    async fn sqlite_storage() -> SqliteSettingsStorage {
        SqliteSettingsStorage::new(sqlite_pool().await)
    }

    async fn sqlite_pool() -> sqlx::SqlitePool {
        let options = sqlx::sqlite::SqliteConnectOptions::new()
            .filename(":memory:")
            .create_if_missing(true);
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        crate::core::migrations::run_migrations(&pool)
            .await
            .unwrap();
        pool
    }

    async fn legacy_storage(temp: &TempDir, downloads: usize) -> FsSettingsStorage {
        let fs = FsSettingsStorage::new(temp.path());
        let mut settings = Settings::default();
        settings.set_max_concurrent_downloads(MaxConcurrentDownloads::new(downloads).unwrap());
        fs.upsert(settings).await.unwrap();
        fs
    }

    #[tokio::test]
    async fn should_import_legacy_settings_when_sqlite_has_no_row() {
        let temp = TempDir::new().unwrap();
        let fs = legacy_storage(&temp, 7).await;
        let sqlite = sqlite_storage().await;

        migrate_settings_to_sqlite(&fs, &sqlite).await.unwrap();

        assert!(sqlite.exists().await.unwrap());
        assert_eq!(
            sqlite.get().await.unwrap().max_concurrent_downloads().get(),
            7
        );
        assert!(
            fs.get_file_path().exists(),
            "removed when the import is done"
        );
    }

    #[tokio::test]
    async fn should_fail_and_keep_the_file_when_the_settings_row_cannot_be_read() {
        let temp = TempDir::new().unwrap();
        let fs = legacy_storage(&temp, 7).await;
        let pool = sqlite_pool().await;
        let sqlite = SqliteSettingsStorage::new(pool.clone());
        sqlx::query("DROP TABLE launcher_settings")
            .execute(&pool)
            .await
            .unwrap();

        let result = migrate_settings_to_sqlite(&fs, &sqlite).await;

        assert!(result.is_err());
        assert!(fs.get_file_path().exists());
    }

    #[tokio::test]
    async fn should_skip_legacy_settings_when_sqlite_row_exists() {
        let temp = TempDir::new().unwrap();
        let fs = legacy_storage(&temp, 7).await;
        let sqlite = sqlite_storage().await;
        let mut stored = Settings::default();
        stored.set_max_concurrent_downloads(MaxConcurrentDownloads::new(3).unwrap());
        sqlite.upsert(stored).await.unwrap();

        migrate_settings_to_sqlite(&fs, &sqlite).await.unwrap();

        assert_eq!(
            sqlite.get().await.unwrap().max_concurrent_downloads().get(),
            3
        );
        assert!(fs.get_file_path().exists());
    }
}
