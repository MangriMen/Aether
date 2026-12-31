use std::sync::Arc;

use async_trait::async_trait;

use crate::features::instance::PluginId;
use crate::features::plugins::{PluginError, PluginSettingsStorage, PluginSettingsView};

use super::{
    PluginConsents, WritableFolders, edit_plugin_settings::settings_to_edit,
    ports::GetPluginSettingsUseCasePort,
};

pub(crate) struct GetPluginSettingsUseCase {
    /// As they are on disk: the screen also shows the access nobody agreed to, as such.
    settings_storage: Arc<dyn PluginSettingsStorage>,
    consents: Arc<PluginConsents>,
    writable_folders: Arc<WritableFolders>,
}

impl GetPluginSettingsUseCase {
    pub(crate) fn new(
        settings_storage: Arc<dyn PluginSettingsStorage>,
        consents: Arc<PluginConsents>,
        writable_folders: Arc<WritableFolders>,
    ) -> Self {
        Self {
            settings_storage,
            consents,
            writable_folders,
        }
    }

    pub(crate) async fn execute(
        &self,
        plugin_id: PluginId,
    ) -> Result<PluginSettingsView, PluginError> {
        let saved = settings_to_edit(self.settings_storage.as_ref(), &plugin_id).await?;
        let mut view = self.consents.view(&plugin_id, saved).await?;
        if let Some(settings) = &view.settings {
            view.behind_links = self
                .writable_folders
                .behind_links(&plugin_id, &settings.allowed_paths)
                .await?;
        }
        Ok(view)
    }
}

#[async_trait]
impl GetPluginSettingsUseCasePort for GetPluginSettingsUseCase {
    async fn execute(&self, plugin_id: PluginId) -> Result<PluginSettingsView, PluginError> {
        self.execute(plugin_id).await
    }
}
