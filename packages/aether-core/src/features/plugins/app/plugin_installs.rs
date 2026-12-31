use std::{collections::HashMap, sync::Arc};

use tokio::sync::{Mutex, MutexGuard, OnceCell};

use crate::{
    features::{
        instance::PluginId,
        plugins::{
            DeliveredPlugin, Plugin, PluginError, PluginInstall, PluginOrigin,
            PluginProviderFactory, PluginSource, PluginSourceType, UpdateSourceStatus,
        },
    },
    shared::hash::infra::sha256_hex,
};

use super::ports::{PluginInstallStorage, PluginSourceStorage, PluginStorage};

/// The last release the launcher installed of each plugin.
pub type PluginInstallRecords = HashMap<PluginId, PluginInstall>;

/// Knows which files the launcher installed itself, and from where.
///
/// Remembered outside the plugin's folder, as [`PluginConsents`] is, and for the same reason. A
/// record outlives its plugin: it names the very files, so it says nothing of others that come
/// under the same id.
///
/// One for the whole app: its lock makes every change of the records whole. It is taken last,
/// and nothing else is taken under it.
///
/// [`PluginConsents`]: super::PluginConsents
pub(crate) struct PluginInstalls {
    install_storage: Arc<dyn PluginInstallStorage>,
    plugin_storage: Arc<dyn PluginStorage>,
    source_storage: Arc<dyn PluginSourceStorage>,
    /// Read when first needed.
    records: OnceCell<Mutex<PluginInstallRecords>>,
}

/// The README is not a part of [`Plugin::hash`], as the plugin runs the same with another one.
/// It is shown right under the mark, though, and must not speak for the release unless it is
/// from there.
fn digest_of_files(plugin: &Plugin, readme: Option<&str>) -> String {
    let readme = readme.map_or_default(|text| sha256_hex(text.as_bytes()));

    sha256_hex(format!("{};{readme}", plugin.hash).as_bytes())
}

impl PluginInstalls {
    pub(crate) fn new(
        install_storage: Arc<dyn PluginInstallStorage>,
        plugin_storage: Arc<dyn PluginStorage>,
        source_storage: Arc<dyn PluginSourceStorage>,
    ) -> Self {
        Self {
            install_storage,
            plugin_storage,
            source_storage,
            records: OnceCell::new(),
        }
    }

    /// Where `plugin` came from. What cannot be read confirms nothing, and does not keep the
    /// plugin from being shown.
    pub(crate) async fn origin(&self, plugin: &Plugin) -> PluginOrigin {
        // Its `.wasm` is checked against nothing.
        if !plugin.verified {
            return PluginOrigin::Local;
        }

        match self.confirmed(plugin).await {
            Ok(Some(install)) => PluginOrigin::Release {
                identifier: install.identifier,
            },
            Ok(None) => PluginOrigin::Unconfirmed,
            Err(err) => {
                tracing::warn!(
                    "Where plugin '{}' came from cannot be confirmed: {err}",
                    plugin.manifest.metadata.id
                );
                PluginOrigin::Unconfirmed
            }
        }
    }

    /// The install that put `plugin` in place, unless something was changed since.
    async fn confirmed(&self, plugin: &Plugin) -> Result<Option<PluginInstall>, PluginError> {
        let plugin_id = &plugin.manifest.metadata.id;
        let install = self.records().await?.get(plugin_id).cloned();
        let Some(install) = install else {
            return Ok(None);
        };
        // A plugin that could not be read whole has no hash.
        if plugin.hash.is_empty() || install.files != self.files_of(plugin).await? {
            return Ok(None);
        }

        // Updates come from where the folder says, which must not be another place than is shown.
        let source = self.source_storage.get(plugin_id).await?;
        Ok(source
            .is_some_and(|source| source.is_remote(&install.source_type, &install.identifier))
            .then_some(install))
    }

    /// Of `plugin` as it is on disk.
    async fn files_of(&self, plugin: &Plugin) -> Result<String, PluginError> {
        let readme = self
            .plugin_storage
            .read_readme(&plugin.manifest.metadata.id)
            .await?;

        Ok(digest_of_files(plugin, readme.as_deref()))
    }

    /// What the launcher knows of `source`, which `plugin` is about to be updated from. Fails when
    /// the records cannot be read: a source that has changed must not pass for one not known.
    pub(super) async fn source_status(
        &self,
        plugin: &Plugin,
        source: (&PluginSourceType, &str),
        provider_factory: &PluginProviderFactory,
    ) -> Result<UpdateSourceStatus, PluginError> {
        // The last install, whatever is in the plugin's folder now.
        let last = self
            .records()
            .await?
            .get(&plugin.manifest.metadata.id)
            .cloned();
        if let Some(last) = last
            && !provider_factory.is_same_source((&last.source_type, &last.identifier), source)
        {
            return Ok(UpdateSourceStatus::Changed {
                installed_from: last.identifier,
            });
        }

        Ok(match self.origin(plugin).await {
            PluginOrigin::Release { .. } => UpdateSourceStatus::Confirmed,
            PluginOrigin::Unconfirmed | PluginOrigin::Local => UpdateSourceStatus::Unconfirmed,
        })
    }

    /// Remembers that the launcher put `delivered` in place from `source`. The user must have
    /// named that source or been shown it: one only read from the plugin's folder would let a
    /// folder copied in confirm itself.
    pub(super) async fn remember(
        &self,
        delivered: &DeliveredPlugin,
        source: &PluginSource,
    ) -> Result<(), PluginError> {
        let plugin_id = &delivered.plugin.manifest.metadata.id;
        let files = digest_of_files(&delivered.plugin, delivered.readme.as_deref());
        let mut records = self.records().await?;
        let mut next = records.clone();

        match source {
            PluginSource::Remote {
                source_type,
                identifier,
                ..
            } => {
                next.insert(
                    plugin_id.clone(),
                    PluginInstall {
                        files,
                        source_type: source_type.clone(),
                        identifier: identifier.clone(),
                    },
                );
            }
            PluginSource::Local => {
                if next.remove(plugin_id).is_none() {
                    return Ok(());
                }
            }
        }

        // Changes nothing unless it could be saved: a mark must not vanish with a restart.
        self.install_storage.save(&next).await?;
        *records = next;
        Ok(())
    }

    async fn records(&self) -> Result<MutexGuard<'_, PluginInstallRecords>, PluginError> {
        let records = self
            .records
            .get_or_try_init(|| async { self.install_storage.load().await.map(Mutex::new) })
            .await?;
        Ok(records.lock().await)
    }
}
