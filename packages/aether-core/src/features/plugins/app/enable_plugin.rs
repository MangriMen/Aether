use std::sync::Arc;

use async_trait::async_trait;

use crate::features::{
    instance::PluginId,
    plugins::{
        PluginError, PluginLoaderRegistry, PluginRegistry, PluginSettingsStorage, PluginStorage,
    },
    settings::SettingsStorage,
};

use super::{plugin_enabler::PluginEnabler, ports::EnablePluginUseCasePort};

pub(crate) struct EnablePluginUseCase {
    enabler: PluginEnabler,
}

impl EnablePluginUseCase {
    pub(crate) fn new(
        plugin_registry: Arc<PluginRegistry>,
        plugin_loader_registry: Arc<PluginLoaderRegistry>,
        plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
        settings_storage: Arc<dyn SettingsStorage>,
        plugin_storage: Arc<dyn PluginStorage>,
    ) -> Self {
        Self {
            enabler: PluginEnabler {
                plugin_registry,
                plugin_loader_registry,
                plugin_settings_storage,
                settings_storage,
                plugin_storage,
            },
        }
    }

    pub(crate) async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError> {
        let manifest = self.enabler.begin_checked_loading(&plugin_id, true).await?;
        self.enabler.load(&plugin_id, &manifest).await?;
        self.enabler.add_to_enabled_plugins(&plugin_id).await
    }
}

#[async_trait]
impl EnablePluginUseCasePort for EnablePluginUseCase {
    async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError> {
        self.execute(plugin_id).await
    }
}
