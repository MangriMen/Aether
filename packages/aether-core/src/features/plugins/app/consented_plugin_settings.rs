use std::sync::Arc;

use async_trait::async_trait;

use crate::features::{
    instance::PluginId,
    plugins::{PluginError, PluginSettings, PluginSettingsStorage},
};

use super::{PluginConsents, edit_plugin_settings::settings_to_edit};

/// The plugin settings everything that acts on them reads and writes: what the user agreed to
/// ([`PluginConsents`]) limits the access they give, and what the user gives in the launcher is
/// agreed to.
///
/// The settings are read on every request of a plugin, so access that comes with a file copied
/// over them would be there at once. Here it gives nothing until the user is asked.
pub(crate) struct ConsentedPluginSettings {
    inner: Arc<dyn PluginSettingsStorage>,
    consents: Arc<PluginConsents>,
}

impl ConsentedPluginSettings {
    pub(crate) fn new(
        inner: Arc<dyn PluginSettingsStorage>,
        consents: Arc<PluginConsents>,
    ) -> Self {
        Self { inner, consents }
    }
}

#[async_trait]
impl PluginSettingsStorage for ConsentedPluginSettings {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        match self.inner.get(plugin_id).await? {
            Some(settings) => Ok(Some(self.consents.limit(plugin_id, settings).await?)),
            None => Ok(None),
        }
    }

    async fn upsert(
        &self,
        plugin_id: &PluginId,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        // `settings` were read here, without the access nobody agreed to. It stays in the file, so
        // that the user is asked about it when the plugin is enabled next, and what they wrote
        // there by hand is not lost to an unrelated change.
        let saved = settings_to_edit(self.inner.as_ref(), plugin_id)
            .await?
            .unwrap_or_default();
        let shown = self.consents.limit(plugin_id, saved.clone()).await?;
        let mut unagreed = self
            .consents
            .beyond(plugin_id, saved)
            .await?
            .unwrap_or_default();
        // A folder the user lets the plugin only read was read here as such, whatever the file
        // says. Missing from `settings`, it was taken away, and goes from the file as well.
        unagreed.allowed_paths.retain(|path| {
            let has = |settings: &PluginSettings| {
                settings
                    .allowed_paths
                    .iter()
                    .any(|other| other.is_same_folder(path))
            };
            has(settings) || !has(&shown)
        });

        // First, so that a failure in between leaves the plugin with less than was agreed to, or
        // agreed to what it does not have, and never with access nobody agreed to.
        self.consents.set_access(plugin_id, settings).await?;

        let settings = settings.clone().with_access_of(unagreed);
        self.inner.upsert(plugin_id, &settings).await
    }
}
