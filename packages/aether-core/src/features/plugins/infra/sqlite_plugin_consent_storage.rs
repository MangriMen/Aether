use std::collections::{BTreeMap, BTreeSet};

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

use crate::features::{
    instance::PluginId,
    plugins::{
        ManifestError, PluginConsent, PluginConsentRecords, PluginConsentStorage, PluginError,
        PluginSettings,
    },
    settings::SettingsError,
};

use super::{PluginCapabilitiesV1, PluginSettingsV1};

/// The `app_meta` record that holds the consents, all in one: they are read together, once.
const PLUGIN_CONSENTS_KEY: &str = "plugin_consents";

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PluginConsentRecordsV1 {
    /// By plugin id. Read one by one: an entry that does not parse takes no other with it.
    agreed: BTreeMap<String, serde_json::Value>,
    #[serde(default)]
    unread: BTreeSet<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PluginConsentV1 {
    host_functions: Vec<String>,
    allowed_hosts: Vec<String>,
    capabilities: Option<PluginCapabilitiesV1>,
    access: PluginSettingsV1,
}

impl From<PluginConsent> for PluginConsentV1 {
    fn from(consent: PluginConsent) -> Self {
        Self {
            host_functions: consent.host_functions,
            allowed_hosts: consent.allowed_hosts,
            capabilities: consent.capabilities.map(Into::into),
            access: consent.access.into(),
        }
    }
}

impl TryFrom<PluginConsentV1> for PluginConsent {
    type Error = ManifestError;

    fn try_from(v1: PluginConsentV1) -> Result<Self, Self::Error> {
        Ok(Self {
            host_functions: v1.host_functions,
            allowed_hosts: v1.allowed_hosts,
            capabilities: v1.capabilities.map(TryInto::try_into).transpose()?,
            access: PluginSettings::from(v1.access),
        })
    }
}

/// Keeps what the user agreed to about plugins in the launcher's database.
pub struct SqlitePluginConsentStorage {
    pool: SqlitePool,
}

impl SqlitePluginConsentStorage {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }
}

fn read_entry(id: &str, value: serde_json::Value) -> Option<(PluginId, PluginConsent)> {
    let read = || {
        let plugin_id = PluginId::try_from(id).map_err(|err| err.to_string())?;
        let v1: PluginConsentV1 = serde_json::from_value(value).map_err(|err| err.to_string())?;
        let consent = PluginConsent::try_from(v1).map_err(|err| err.to_string())?;
        Ok::<_, String>((plugin_id, consent))
    };

    read()
        .inspect_err(|err| {
            tracing::warn!(
                "What the user agreed to about plugin '{id}' cannot be read, they will be asked \
                 again: {err}"
            );
        })
        .ok()
}

/// Text that does not parse counts as records of nothing, not as none: the user is asked again
/// about each plugin, and none is taken for one that has been running all along.
fn parse(text: &str) -> PluginConsentRecords {
    let v1: PluginConsentRecordsV1 = serde_json::from_str(text).unwrap_or_else(|err| {
        tracing::warn!("What the user agreed to about plugins cannot be read: {err}");
        PluginConsentRecordsV1::default()
    });

    PluginConsentRecords {
        agreed: v1
            .agreed
            .into_iter()
            .filter_map(|(id, value)| read_entry(&id, value))
            .collect(),
        unread: v1
            .unread
            .into_iter()
            .filter_map(|id| PluginId::try_from(id).ok())
            .collect(),
    }
}

fn write(records: &PluginConsentRecords) -> Result<String, serde_json::Error> {
    let agreed = records
        .agreed
        .iter()
        .map(|(id, consent)| {
            let v1 = PluginConsentV1::from(consent.clone());
            Ok((id.to_string(), serde_json::to_value(v1)?))
        })
        .collect::<Result<_, serde_json::Error>>()?;

    serde_json::to_string(&PluginConsentRecordsV1 {
        agreed,
        unread: records.unread.iter().map(ToString::to_string).collect(),
    })
}

fn storage_error(err: impl std::fmt::Display) -> PluginError {
    SettingsError::Storage(err.to_string()).into()
}

#[async_trait]
impl PluginConsentStorage for SqlitePluginConsentStorage {
    async fn load(&self) -> Result<Option<PluginConsentRecords>, PluginError> {
        let row = sqlx::query!(
            "SELECT value FROM app_meta WHERE key = ?",
            PLUGIN_CONSENTS_KEY
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(storage_error)?;

        Ok(row.map(|row| parse(&row.value)))
    }

    async fn save(&self, records: &PluginConsentRecords) -> Result<(), PluginError> {
        let value = write(records).map_err(storage_error)?;

        sqlx::query!(
            r#"INSERT INTO app_meta (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')"#,
            PLUGIN_CONSENTS_KEY,
            value
        )
        .execute(&self.pool)
        .await
        .map_err(storage_error)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::plugins::{
        AllowedPathInput, CommandApproval, CommandIdentity, LocalHost, PluginCapabilities,
    };

    async fn storage() -> SqlitePluginConsentStorage {
        // One connection: every connection to an in-memory database gets its own copy.
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        crate::core::migrations::run_migrations(&pool)
            .await
            .unwrap();
        SqlitePluginConsentStorage::new(pool)
    }

    async fn write_raw(storage: &SqlitePluginConsentStorage, value: &str) {
        sqlx::query("INSERT INTO app_meta (key, value) VALUES (?, ?)")
            .bind(PLUGIN_CONSENTS_KEY)
            .bind(value)
            .execute(&storage.pool)
            .await
            .unwrap();
    }

    fn consent() -> PluginConsent {
        PluginConsent {
            host_functions: vec!["log".to_owned()],
            allowed_hosts: vec!["*.example.com".to_owned()],
            capabilities: Some(PluginCapabilities::default()),
            access: PluginSettings {
                allowed_hosts: vec!["given.com".to_owned()],
                local_hosts: vec![LocalHost::parse("localhost:80").unwrap()],
                allowed_paths: vec![
                    AllowedPathInput {
                        host: "C:/packs".to_owned(),
                        plugin: "/mnt/packs".to_owned(),
                        read_only: false,
                    }
                    .parse()
                    .unwrap(),
                ],
                command_approvals: vec![CommandApproval {
                    identity: CommandIdentity {
                        jar_sha256: "jar".to_owned(),
                        jvm_options: vec!["-Xmx1G".to_owned()],
                    },
                    plugin_sha256: "plugin".to_owned(),
                    jar: "/cache/tool.jar".to_owned(),
                    approved_at: chrono::Utc::now(),
                }],
                ..Default::default()
            },
        }
    }

    #[tokio::test]
    async fn should_tell_no_records_from_empty_ones() {
        let storage = storage().await;
        assert!(storage.load().await.unwrap().is_none());

        storage
            .save(&PluginConsentRecords::default())
            .await
            .unwrap();

        let records = storage.load().await.unwrap().unwrap();
        assert!(records.agreed.is_empty() && records.unread.is_empty());
    }

    #[tokio::test]
    async fn should_read_back_all_that_was_agreed_to() {
        let storage = storage().await;
        let id = PluginId::from_static("test-plugin");
        let unread = PluginId::from_static("unread");
        let saved = consent();
        let records = PluginConsentRecords {
            agreed: [(id.clone(), saved.clone())].into(),
            unread: [unread.clone()].into(),
        };

        storage.save(&records).await.unwrap();
        let read = storage.load().await.unwrap().unwrap();

        let consent = &read.agreed[&id];
        assert_eq!(consent.host_functions, saved.host_functions);
        assert_eq!(consent.allowed_hosts, saved.allowed_hosts);
        assert_eq!(consent.capabilities, saved.capabilities);
        assert!(saved.access.is_within(&consent.access));
        assert!(consent.access.is_within(&saved.access));
        assert!(read.unread.contains(&unread));
    }

    #[tokio::test]
    async fn should_keep_the_other_records_when_one_cannot_be_read() {
        let storage = storage().await;
        let good = serde_json::to_string(&PluginConsentV1::from(consent())).unwrap();
        write_raw(
            &storage,
            &format!(r#"{{"agreed": {{"good": {good}, "bad": {{"hostFunctions": 1}}}}}}"#),
        )
        .await;

        let records = storage.load().await.unwrap().unwrap();

        assert_eq!(
            records.agreed.keys().collect::<Vec<_>>(),
            [&PluginId::from_static("good")]
        );
    }

    #[tokio::test]
    async fn should_hold_nothing_for_agreed_to_when_the_records_cannot_be_read() {
        let storage = storage().await;
        write_raw(&storage, "not json").await;

        let records = storage.load().await.unwrap().unwrap();

        assert!(records.agreed.is_empty() && records.unread.is_empty());
    }
}
