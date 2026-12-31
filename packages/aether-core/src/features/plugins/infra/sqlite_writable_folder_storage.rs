use std::{collections::BTreeSet, path::PathBuf};

use async_trait::async_trait;
use sqlx::SqlitePool;

use crate::features::plugins::{PluginError, WritableFolderStorage};

use super::app_meta;

/// The `app_meta` record that holds the folders, as a list of paths.
const WRITABLE_FOLDERS_KEY: &str = "plugin_writable_folders";

/// Keeps the folders plugins could write to in the launcher's database.
pub struct SqliteWritableFolderStorage {
    pool: SqlitePool,
}

impl SqliteWritableFolderStorage {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl WritableFolderStorage for SqliteWritableFolderStorage {
    async fn load(&self) -> Result<Option<BTreeSet<PathBuf>>, PluginError> {
        let Some(text) = app_meta::read(&self.pool, WRITABLE_FOLDERS_KEY).await? else {
            return Ok(None);
        };

        // Begun anew rather than failing: every plugin would stay off over it, for good.
        let folders = serde_json::from_str::<BTreeSet<String>>(&text)
            .inspect_err(|err| {
                tracing::warn!("Which folders plugins could write to cannot be read: {err}");
            })
            .ok();
        Ok(folders.map(|folders| folders.into_iter().map(PathBuf::from).collect()))
    }

    async fn save(&self, folders: &BTreeSet<PathBuf>) -> Result<(), PluginError> {
        let folders: BTreeSet<_> = folders
            .iter()
            .map(|folder| folder.to_string_lossy())
            .collect();
        let value = serde_json::to_string(&folders).map_err(app_meta::storage_error)?;
        app_meta::write(&self.pool, WRITABLE_FOLDERS_KEY, &value).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn storage() -> SqliteWritableFolderStorage {
        // One connection: every connection to an in-memory database gets its own copy.
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        crate::core::migrations::run_migrations(&pool)
            .await
            .unwrap();
        SqliteWritableFolderStorage::new(pool)
    }

    #[tokio::test]
    async fn should_give_back_the_folders_when_they_were_saved() {
        let storage = storage().await;
        assert_eq!(storage.load().await.unwrap(), None);

        for folders in [
            BTreeSet::new(),
            BTreeSet::from([PathBuf::from("/packs"), PathBuf::from(r"D:\Мои сборки")]),
        ] {
            storage.save(&folders).await.unwrap();
            assert_eq!(storage.load().await.unwrap(), Some(folders));
        }
    }

    #[tokio::test]
    async fn should_begin_anew_when_the_record_does_not_parse() {
        let storage = storage().await;
        app_meta::write(&storage.pool, WRITABLE_FOLDERS_KEY, "{")
            .await
            .unwrap();

        assert_eq!(storage.load().await.unwrap(), None);
    }
}
