use std::{path::Path, sync::Arc};

use crate::features::instance::PluginId;
use crate::features::plugins::{
    PluginCapabilities, PluginError, PluginManifest, PluginRegistry, PluginReplacement,
    PluginSettingsStorage, PluginSourceStorage, PluginStorage, PluginUpdateDiff, ReplacedPlugin,
};
use crate::features::settings::{LocationInfo, SettingsStorage};

use super::release_installer::replaced_state;

/// Reads what installing a build would replace, or inherit, for a preview to show.
pub(crate) struct ReplacementReader {
    registry: Arc<PluginRegistry>,
    storage: Arc<dyn PluginStorage>,
    source_storage: Arc<dyn PluginSourceStorage>,
    settings_storage: Arc<dyn PluginSettingsStorage>,
    app_settings_storage: Arc<dyn SettingsStorage>,
    location_info: Arc<LocationInfo>,
}

/// What is already there under the id of a build about to be installed.
pub(super) struct Existing {
    pub(super) replaces: Option<PluginReplacement>,
    /// Nothing is replaced, yet a cache left by a removed plugin of the same id goes to this one.
    pub(super) has_leftover_cache: bool,
}

impl ReplacementReader {
    pub(crate) fn new(
        registry: Arc<PluginRegistry>,
        storage: Arc<dyn PluginStorage>,
        source_storage: Arc<dyn PluginSourceStorage>,
        settings_storage: Arc<dyn PluginSettingsStorage>,
        app_settings_storage: Arc<dyn SettingsStorage>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            registry,
            storage,
            source_storage,
            settings_storage,
            app_settings_storage,
            location_info,
        }
    }

    pub(super) async fn read(
        &self,
        manifest: &PluginManifest,
        capabilities: Option<&PluginCapabilities>,
    ) -> Result<Existing, PluginError> {
        let plugin_id = &manifest.metadata.id;
        let replaces = self.replacement(plugin_id, manifest, capabilities).await?;
        let has_leftover_cache = replaces.is_none()
            && has_entries(&self.location_info.plugin_cache_dir(plugin_id)).await;

        Ok(Existing {
            replaces,
            has_leftover_cache,
        })
    }

    async fn replacement(
        &self,
        plugin_id: &PluginId,
        manifest: &PluginManifest,
        capabilities: Option<&PluginCapabilities>,
    ) -> Result<Option<PluginReplacement>, PluginError> {
        // So that what is shown and what the token stands for are one state.
        let _files_lock = self.registry.lock_files(plugin_id).await;
        let _settings_lock = self.registry.lock_settings(plugin_id).await;

        let Some(state) = replaced_state(
            self.storage.as_ref(),
            self.app_settings_storage.as_ref(),
            plugin_id,
        )
        .await?
        else {
            return Ok(None);
        };

        let installed = match self.storage.get(plugin_id).await {
            Ok(installed) => Some(ReplacedPlugin {
                diff: PluginUpdateDiff::between(
                    &installed.manifest,
                    installed.capabilities.as_ref(),
                    manifest,
                    capabilities,
                ),
                version: installed.manifest.metadata.version.to_string(),
            }),
            Err(err) => {
                tracing::warn!("Installed plugin '{plugin_id}' cannot be read: {err}");
                None
            }
        };
        let source = self
            .source_storage
            .get(plugin_id)
            .await
            .unwrap_or_else(|err| {
                tracing::warn!("Source of plugin '{plugin_id}' cannot be read: {err}");
                None
            });

        Ok(Some(PluginReplacement {
            token: state.token,
            installed,
            source,
            settings: self.settings_storage.get(plugin_id).await?,
            enabled: state.enabled,
        }))
    }
}

/// A folder that cannot be listed counts as holding something.
async fn has_entries(dir: &Path) -> bool {
    match tokio::fs::read_dir(dir).await {
        Ok(mut entries) => !matches!(entries.next_entry().await, Ok(None)),
        Err(err) => err.kind() != std::io::ErrorKind::NotFound,
    }
}
