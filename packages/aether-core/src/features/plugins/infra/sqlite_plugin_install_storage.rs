use std::collections::BTreeMap;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

use crate::features::{
    instance::PluginId,
    plugins::{
        PluginError, PluginInstall, PluginInstallRecords, PluginInstallStorage, PluginSourceType,
    },
};

use super::app_meta;

/// The `app_meta` record that holds the installs, all in one: they are read together, once.
const PLUGIN_INSTALLS_KEY: &str = "plugin_installs";

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PluginInstallRecordsV1 {
    /// By plugin id. Read one by one: an entry that does not parse takes no other with it.
    installed: BTreeMap<String, serde_json::Value>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PluginInstallV1 {
    files: String,
    source_type: PluginSourceType,
    identifier: String,
    /// Absent from an entry written before it was remembered.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    repository_id: Option<String>,
}

/// Keeps which releases the launcher installed in its database.
pub struct SqlitePluginInstallStorage {
    pool: SqlitePool,
}

impl SqlitePluginInstallStorage {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }
}

fn read_entry(id: &str, value: serde_json::Value) -> Option<(PluginId, PluginInstall)> {
    let plugin_id = PluginId::try_from(id).ok()?;
    let v1: PluginInstallV1 = serde_json::from_value(value).ok()?;
    Some((
        plugin_id,
        PluginInstall {
            files: v1.files,
            source_type: v1.source_type,
            identifier: v1.identifier,
            repository_id: v1.repository_id,
        },
    ))
}

/// What does not parse confirms nothing, and must not keep plugins from being installed.
fn parse(text: &str) -> PluginInstallRecords {
    let v1: PluginInstallRecordsV1 = serde_json::from_str(text).unwrap_or_else(|err| {
        tracing::warn!("Where plugins were installed from cannot be read: {err}");
        PluginInstallRecordsV1::default()
    });

    v1.installed
        .into_iter()
        .filter_map(|(id, value)| {
            let entry = read_entry(&id, value);
            if entry.is_none() {
                tracing::warn!("Where plugin '{id}' was installed from cannot be read");
            }
            entry
        })
        .collect()
}

fn write(records: &PluginInstallRecords) -> Result<String, serde_json::Error> {
    let installed = records
        .iter()
        .map(|(id, install)| {
            let v1 = PluginInstallV1 {
                files: install.files.clone(),
                source_type: install.source_type.clone(),
                identifier: install.identifier.clone(),
                repository_id: install.repository_id.clone(),
            };
            Ok((id.to_string(), serde_json::to_value(v1)?))
        })
        .collect::<Result<_, serde_json::Error>>()?;

    serde_json::to_string(&PluginInstallRecordsV1 { installed })
}

#[async_trait]
impl PluginInstallStorage for SqlitePluginInstallStorage {
    async fn load(&self) -> Result<PluginInstallRecords, PluginError> {
        let text = app_meta::read(&self.pool, PLUGIN_INSTALLS_KEY).await?;
        Ok(text.as_deref().map_or_default(parse))
    }

    async fn save(&self, records: &PluginInstallRecords) -> Result<(), PluginError> {
        let value = write(records).map_err(app_meta::storage_error)?;
        app_meta::write(&self.pool, PLUGIN_INSTALLS_KEY, &value).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A launcher that did not remember repositories left this behind.
    #[tokio::test]
    async fn should_keep_an_entry_with_no_repository_when_one_with_it_is_saved_beside_it() {
        // One connection: every connection to an in-memory database gets its own copy.
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        crate::core::migrations::run_migrations(&pool)
            .await
            .unwrap();
        let earlier = r#"{"installed": {"earlier": {
            "files": "of it", "sourceType": "git_hub", "identifier": "owner/repo"
        }}}"#;
        app_meta::write(&pool, PLUGIN_INSTALLS_KEY, earlier)
            .await
            .unwrap();
        let storage = SqlitePluginInstallStorage::new(pool);
        let install = |repository_id| PluginInstall {
            files: "of it".to_owned(),
            source_type: PluginSourceType::GitHub,
            identifier: "owner/repo".to_owned(),
            repository_id,
        };

        let mut records = storage.load().await.unwrap();
        records.insert(
            PluginId::from_static("later"),
            install(Some("1".to_owned())),
        );
        storage.save(&records).await.unwrap();

        let read = storage.load().await.unwrap();
        assert_eq!(read[&PluginId::from_static("earlier")], install(None));
        assert_eq!(
            read[&PluginId::from_static("later")],
            install(Some("1".to_owned()))
        );
    }
}
