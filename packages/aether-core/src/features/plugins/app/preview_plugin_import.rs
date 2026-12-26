use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;

use crate::features::instance::PluginId;
use crate::features::plugins::{
    ArchiveMetadata, PluginError, PluginExtractor, PluginImportPreview, PluginManifestPreview,
    PluginRegistry, PluginReplacement, PluginSettingsStorage, PluginSourceStorage, PluginStorage,
    PluginUpdateDiff, ReplacedPlugin,
};
use crate::features::settings::{LocationInfo, SettingsStorage};

use super::ports::PreviewPluginImportUseCasePort;
use super::release_installer::replaced_state;
use super::temp_file::snapshot_archive;

/// Describes a local archive, and what importing it would replace, without installing anything.
pub(crate) struct PreviewPluginImportUseCase {
    registry: Arc<PluginRegistry>,
    extractor: Arc<dyn PluginExtractor>,
    storage: Arc<dyn PluginStorage>,
    source_storage: Arc<dyn PluginSourceStorage>,
    settings_storage: Arc<dyn PluginSettingsStorage>,
    app_settings_storage: Arc<dyn SettingsStorage>,
    location_info: Arc<LocationInfo>,
}

impl PreviewPluginImportUseCase {
    pub(crate) fn new(
        registry: Arc<PluginRegistry>,
        extractor: Arc<dyn PluginExtractor>,
        storage: Arc<dyn PluginStorage>,
        source_storage: Arc<dyn PluginSourceStorage>,
        settings_storage: Arc<dyn PluginSettingsStorage>,
        app_settings_storage: Arc<dyn SettingsStorage>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            registry,
            extractor,
            storage,
            source_storage,
            settings_storage,
            app_settings_storage,
            location_info,
        }
    }

    pub(crate) async fn execute(&self, path: &Path) -> Result<PluginImportPreview, PluginError> {
        let archive = snapshot_archive(&self.location_info, path).await?;
        let metadata = self.extractor.read_metadata(archive.path()).await?;
        let replaces = self.replacement(&metadata).await?;
        let has_leftover_cache = replaces.is_none()
            && has_entries(
                &self
                    .location_info
                    .plugin_cache_dir(&metadata.manifest.metadata.id),
            )
            .await;

        Ok(PluginImportPreview {
            has_leftover_cache,
            manifest: PluginManifestPreview::from(&metadata.manifest),
            capabilities: metadata.capabilities,
            archive_sha256: archive.sha256().to_owned(),
            replaces,
        })
    }

    async fn replacement(
        &self,
        new: &ArchiveMetadata,
    ) -> Result<Option<PluginReplacement>, PluginError> {
        let plugin_id: &PluginId = &new.manifest.metadata.id;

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
                    &new.manifest,
                    new.capabilities.as_ref(),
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

#[async_trait]
impl PreviewPluginImportUseCasePort for PreviewPluginImportUseCase {
    async fn execute(&self, path: PathBuf) -> Result<PluginImportPreview, PluginError> {
        self.execute(&path).await
    }
}
