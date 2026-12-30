//! Asking the user about a plugin that is in the plugins folder already: what is shown before
//! they answer, and their agreement to exactly that.

use std::sync::Arc;

use async_trait::async_trait;

use crate::features::{
    instance::PluginId,
    plugins::{
        Plugin, PluginError, PluginManifestPreview, PluginPermissionsPreview, PluginRegistry,
        PluginSettings, PluginSettingsEditor, PluginSettingsStorage, PluginStorage,
        wide_allowed_hosts,
    },
};

use super::{
    plugin_consents::{PluginConsents, installed_plugin},
    ports::{
        ConfirmPluginPermissionsUseCasePort, DeclineNewPluginAccessUseCasePort,
        PreviewPluginPermissionsUseCasePort,
    },
};

/// A plugin on disk with the access its settings give it, and what stands for both.
struct OnDisk {
    plugin: Plugin,
    settings: Option<PluginSettings>,
    token: String,
}

impl OnDisk {
    /// Read under the locks of the plugin's files and settings. Those keep out only the launcher,
    /// so a change of the files from outside meanwhile refuses the read.
    async fn read(
        storage: &dyn PluginStorage,
        settings_storage: &dyn PluginSettingsStorage,
        plugin_id: &PluginId,
    ) -> Result<Self, PluginError> {
        let token = fingerprint(storage, plugin_id).await?;
        let plugin = installed_plugin(storage, plugin_id).await?;
        let settings = settings_storage.get(plugin_id).await?;

        if fingerprint(storage, plugin_id).await? != token {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        }
        Ok(Self {
            plugin,
            settings,
            token,
        })
    }

    /// As [`Self::read`], and refused unless it is what the preview that gave `token` showed.
    async fn read_shown(
        storage: &dyn PluginStorage,
        settings_storage: &dyn PluginSettingsStorage,
        plugin_id: &PluginId,
        token: &str,
    ) -> Result<Self, PluginError> {
        let on_disk = Self::read(storage, settings_storage, plugin_id).await?;
        if on_disk.token != token {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        }
        Ok(on_disk)
    }
}

async fn fingerprint(
    storage: &dyn PluginStorage,
    plugin_id: &PluginId,
) -> Result<String, PluginError> {
    storage
        .fingerprint(plugin_id)
        .await?
        .ok_or_else(|| PluginError::NotFound {
            plugin_id: plugin_id.to_string(),
        })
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

        let OnDisk {
            plugin,
            settings,
            token,
        } = OnDisk::read(
            self.storage.as_ref(),
            self.settings_storage.as_ref(),
            plugin_id,
        )
        .await?;
        let access = settings.clone().unwrap_or_default();

        Ok(PluginPermissionsPreview {
            manifest: PluginManifestPreview::from(&plugin.manifest),
            wide_settings_hosts: wide_allowed_hosts(&access.allowed_hosts),
            settings,
            diff: self.consents.diff(&plugin).await?,
            can_decline_new_access: self
                .consents
                .agreed_but_for_access(&plugin, &access)
                .await?
                .is_some(),
            new_access: self.consents.beyond(plugin_id, access).await?,
            capabilities: plugin.capabilities,
            token,
        })
    }
}

pub(crate) struct ConfirmPluginPermissionsUseCase {
    registry: Arc<PluginRegistry>,
    storage: Arc<dyn PluginStorage>,
    /// As it is on disk, as for the preview.
    settings_storage: Arc<dyn PluginSettingsStorage>,
    consents: Arc<PluginConsents>,
}

impl ConfirmPluginPermissionsUseCase {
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
impl ConfirmPluginPermissionsUseCasePort for ConfirmPluginPermissionsUseCase {
    async fn execute(&self, plugin_id: &PluginId, token: &str) -> Result<(), PluginError> {
        let _files_lock = self.registry.lock_files(plugin_id).await;
        let _settings_lock = self.registry.lock_settings(plugin_id).await;

        let shown = OnDisk::read_shown(
            self.storage.as_ref(),
            self.settings_storage.as_ref(),
            plugin_id,
            token,
        )
        .await?;

        self.consents
            .agree(&shown.plugin, shown.settings.unwrap_or_default())
            .await
    }
}

pub(crate) struct DeclineNewPluginAccessUseCase {
    registry: Arc<PluginRegistry>,
    storage: Arc<dyn PluginStorage>,
    /// As it is on disk, as for the preview.
    settings_storage: Arc<dyn PluginSettingsStorage>,
    settings_editor: Arc<dyn PluginSettingsEditor>,
    consents: Arc<PluginConsents>,
}

impl DeclineNewPluginAccessUseCase {
    pub(crate) fn new(
        registry: Arc<PluginRegistry>,
        storage: Arc<dyn PluginStorage>,
        settings_storage: Arc<dyn PluginSettingsStorage>,
        settings_editor: Arc<dyn PluginSettingsEditor>,
        consents: Arc<PluginConsents>,
    ) -> Self {
        Self {
            registry,
            storage,
            settings_storage,
            settings_editor,
            consents,
        }
    }
}

#[async_trait]
impl DeclineNewPluginAccessUseCasePort for DeclineNewPluginAccessUseCase {
    async fn execute(&self, plugin_id: &PluginId, token: &str) -> Result<(), PluginError> {
        let _files_lock = self.registry.lock_files(plugin_id).await;
        let _settings_lock = self.registry.lock_settings(plugin_id).await;

        let shown = OnDisk::read_shown(
            self.storage.as_ref(),
            self.settings_storage.as_ref(),
            plugin_id,
            token,
        )
        .await?;
        let access = shown.settings.unwrap_or_default();

        let Some(agreed) = self
            .consents
            .agreed_but_for_access(&shown.plugin, &access)
            .await?
        else {
            // Nothing to take out, or it would not be enough.
            return self.consents.check(&shown.plugin).await;
        };
        self.settings_editor
            .withdraw_access(plugin_id, &access.beyond(&agreed), &agreed)
            .await?;

        // Only what was shown is taken out, so access written there meanwhile is still in the way.
        match self.consents.check(&shown.plugin).await {
            Err(PluginError::PermissionsNotConfirmed { plugin_id }) => {
                Err(PluginError::ReplacedPluginChanged { plugin_id })
            }
            checked => checked,
        }
    }
}
