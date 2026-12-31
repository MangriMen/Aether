use std::sync::Arc;

use aether_core::{
    core::app::AetherContainer,
    features::{
        instance::PluginId,
        plugins::{PluginError, PluginsFeature},
        settings::SettingsFeature,
    },
};

pub struct InitializePluginsUseCase {}

impl InitializePluginsUseCase {
    pub async fn execute(container: Arc<AetherContainer>) -> crate::Result<()> {
        container
            .sync_plugins_service()
            .execute()
            .await
            .map_err(aether_core::Error::from)?;
        // The first plugin loaded begins the record otherwise.
        if let Err(err) = container.begin_writable_folder_record().await {
            tracing::warn!("Could not record which folders plugins may have written to: {err}");
        }
        Self::load_enabled_plugins(container).await?;
        Ok(())
    }

    async fn load_enabled_plugins(container: Arc<AetherContainer>) -> crate::Result<()> {
        let settings = container
            .get_settings_use_case()
            .execute()
            .await
            .map_err(aether_core::Error::from)?;

        for plugin_id in settings.enabled_plugins() {
            // Stored by an older launcher, or by hand: no plugin can have such an id.
            let Ok(id) = PluginId::try_from(plugin_id.as_str()) else {
                tracing::warn!("Skipping enabled plugin '{plugin_id}': not a plugin id");
                continue;
            };
            match container.enable_plugin_use_case().execute(id).await {
                Ok(()) => {}
                Err(PluginError::AlreadyLoaded { .. }) => {
                    tracing::debug!("Plugin {plugin_id} is already loaded");
                }
                Err(e) => tracing::error!("Failed to load plugin {plugin_id}: {e}"),
            }
        }

        Ok(())
    }
}
