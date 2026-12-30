//! Asking the user about a plugin that is in the plugins folder already: what is shown before
//! they answer, and their agreement to exactly that.

use std::sync::Arc;

use async_trait::async_trait;

use crate::features::{
    instance::PluginId,
    plugins::{
        Plugin, PluginError, PluginManifestPreview, PluginPermissionsPreview, PluginRegistry,
        PluginSettingsStorage, PluginStorage, is_wide_allowed_host,
    },
};

use super::{
    plugin_consents::{PluginConsents, installed_plugin},
    ports::{ConfirmPluginPermissionsUseCasePort, PreviewPluginPermissionsUseCasePort},
};

/// The plugin on disk and the token of its files. Read under the locks of its files and
/// settings, so that both are of one state.
async fn read_with_token(
    storage: &dyn PluginStorage,
    plugin_id: &PluginId,
) -> Result<(Plugin, String), PluginError> {
    let plugin = installed_plugin(storage, plugin_id).await?;
    let token = storage
        .fingerprint(plugin_id)
        .await?
        .ok_or_else(|| PluginError::NotFound {
            plugin_id: plugin_id.to_string(),
        })?;
    Ok((plugin, token))
}

pub(crate) struct PreviewPluginPermissionsUseCase {
    registry: Arc<PluginRegistry>,
    storage: Arc<dyn PluginStorage>,
    /// As it is on disk: access nobody agreed to is what the user is asked about.
    settings_storage: Arc<dyn PluginSettingsStorage>,
    consents: Arc<PluginConsents>,
}

impl PreviewPluginPermissionsUseCase {
    pub(crate) fn new(
        registry: Arc<PluginRegistry>,
        storage: Arc<dyn PluginStorage>,
        settings_storage: Arc<dyn PluginSettingsStorage>,
        consents: Arc<PluginConsents>,
    ) -> Self {
        Self {
            registry,
            storage,
            settings_storage,
            consents,
        }
    }
}

#[async_trait]
impl PreviewPluginPermissionsUseCasePort for PreviewPluginPermissionsUseCase {
    async fn execute(&self, plugin_id: &PluginId) -> Result<PluginPermissionsPreview, PluginError> {
        let _files_lock = self.registry.lock_files(plugin_id).await;
        let _settings_lock = self.registry.lock_settings(plugin_id).await;

        let (plugin, token) = read_with_token(self.storage.as_ref(), plugin_id).await?;
        let settings = self.settings_storage.get(plugin_id).await?;

        Ok(PluginPermissionsPreview {
            manifest: PluginManifestPreview::from(&plugin.manifest),
            wide_settings_hosts: settings.as_ref().map_or_default(|settings| {
                settings
                    .allowed_hosts
                    .iter()
                    .filter(|host| is_wide_allowed_host(host))
                    .cloned()
                    .collect()
            }),
            settings,
            diff: self.consents.diff(&plugin).await?,
            capabilities: plugin.capabilities,
            token,
        })
    }
}

pub(crate) struct ConfirmPluginPermissionsUseCase {
    registry: Arc<PluginRegistry>,
    storage: Arc<dyn PluginStorage>,
    consents: Arc<PluginConsents>,
}

impl ConfirmPluginPermissionsUseCase {
    pub(crate) fn new(
        registry: Arc<PluginRegistry>,
        storage: Arc<dyn PluginStorage>,
        consents: Arc<PluginConsents>,
    ) -> Self {
        Self {
            registry,
            storage,
            consents,
        }
    }
}

#[async_trait]
impl ConfirmPluginPermissionsUseCasePort for ConfirmPluginPermissionsUseCase {
    async fn execute(&self, plugin_id: &PluginId, token: &str) -> Result<(), PluginError> {
        let _files_lock = self.registry.lock_files(plugin_id).await;
        let _settings_lock = self.registry.lock_settings(plugin_id).await;

        let (plugin, current) = read_with_token(self.storage.as_ref(), plugin_id).await?;
        if current != token {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        }

        self.consents.agree(&plugin).await
    }
}
