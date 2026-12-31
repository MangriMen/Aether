//! What the core remembers about plugins outside their folders: each kind of it is one record of
//! the `app_meta` table.

use sqlx::SqlitePool;

use crate::features::{plugins::PluginError, settings::SettingsError};

pub(super) async fn read(pool: &SqlitePool, key: &str) -> Result<Option<String>, PluginError> {
    let row = sqlx::query!("SELECT value FROM app_meta WHERE key = ?", key)
        .fetch_optional(pool)
        .await
        .map_err(storage_error)?;

    Ok(row.map(|row| row.value))
}

pub(super) async fn write(pool: &SqlitePool, key: &str, value: &str) -> Result<(), PluginError> {
    sqlx::query!(
        r#"INSERT INTO app_meta (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')"#,
        key,
        value
    )
    .execute(pool)
    .await
    .map_err(storage_error)?;
    Ok(())
}

pub(super) fn storage_error(err: impl std::fmt::Display) -> PluginError {
    SettingsError::Storage(err.to_string()).into()
}
