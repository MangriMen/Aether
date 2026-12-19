use tracing::info;

use crate::{
    core::domain::error_chain,
    features::settings::{
        DefaultInstanceSettingsStorage, infra::SqliteDefaultInstanceSettingsStorage,
    },
};

use super::{
    fs_default_instance_settings_storage::FsDefaultInstanceSettingsStorage,
    run::{SkippedItem, StepOutcome},
};

/// Copies the legacy `instance_settings.json` into SQLite unless SQLite has the row. The file
/// stays: it is removed once the whole import is done.
pub async fn migrate_default_instance_settings_to_sqlite(
    fs_storage: &FsDefaultInstanceSettingsStorage,
    sqlite_storage: &SqliteDefaultInstanceSettingsStorage,
) -> crate::Result<StepOutcome> {
    let old_path = fs_storage.get_file_path();

    // No need to migrate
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

    info!("Legacy default instance settings found. Starting migration to SQLite...");

    sqlite_storage.upsert(old_settings).await?;

    Ok(StepOutcome::imported(1))
}
