use std::path::Path;

use aether_core::core::domain::error_chain;
use aether_core::features::legacy::infra::import::{SkippedItem, StepOutcome};
use log::info;
use sqlx::SqlitePool;

use super::{APP_SETTINGS_FILE_NAME, FsAppSettingsStorage};
use crate::features::settings::AppSettingsStorage;
use crate::features::settings::infra::SqliteAppSettingsStorage;

/// Copies the legacy `aether_settings.json` of `root` into SQLite unless SQLite has the row. The
/// file stays: it is removed once the whole import is done.
pub async fn import_app_settings(root: &Path, pool: &SqlitePool) -> crate::Result<StepOutcome> {
    let fs_storage = FsAppSettingsStorage::new(root.join(APP_SETTINGS_FILE_NAME));
    let sqlite_storage = SqliteAppSettingsStorage::new(pool.clone());
    let old_path = fs_storage.get_file_path();

    // No need to migrate
    if !old_path.exists() || sqlite_storage.exists().await? {
        return Ok(StepOutcome::default());
    }

    let old_app_settings = match fs_storage.read_strict().await {
        Ok(value) => value,
        Err(err) => {
            return Ok(StepOutcome::skipped(SkippedItem::new(
                old_path,
                error_chain(&err),
            )));
        }
    };

    info!("Legacy app settings found. Starting migration to SQLite...");

    sqlite_storage.upsert(old_app_settings).await?;

    Ok(StepOutcome::imported(1))
}
