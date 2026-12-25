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
        let (previous, _) = self
            .enabler
            .plugin_registry
            .begin_loading(&plugin_id)
            .await?;

        let checked = async {
            let manifest = self.enabler.refresh(&plugin_id).await?;
            self.enabler.check_may_load(&plugin_id, &manifest).await?;
            Ok::<_, PluginError>(manifest)
        }
        .await;
        let manifest = match checked {
            Ok(manifest) => manifest,
            Err(err) => {
                self.enabler
                    .plugin_registry
                    .abandon_loading(&plugin_id, previous)
                    .await?;
                return Err(err);
            }
        };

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
