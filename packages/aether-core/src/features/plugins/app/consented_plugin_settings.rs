use std::sync::Arc;

use async_trait::async_trait;

use crate::features::{
    instance::PluginId,
    plugins::{PluginError, PluginSettings, PluginSettingsStorage},
};

use super::PluginConsents;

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
        // First, so that a failure in between leaves the plugin with less than was agreed to, or
        // agreed to what it does not have, and never with access nobody agreed to.
        self.consents.set_access(plugin_id, settings).await?;
        self.inner.upsert(plugin_id, settings).await
    }
}
