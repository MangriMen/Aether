use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;

use crate::features::plugins::{
    PluginError, PluginExtractor, PluginImportOutcome, PluginRegistry, PluginSettingsStorage,
    PluginSource, PluginSourceStorage, PluginStorage, PluginSyncService, PluginVerificationStorage,
};
use crate::features::settings::{LocationInfo, SettingsStorage};

use super::ports::ImportPluginUseCasePort;
use super::release_archive::ensure_previewed_sha256;
use super::release_installer::{Previewed, ReleaseInstaller, forget_leftover_enabled};
use super::temp_file::snapshot_archive;

/// Installs a local archive the user has seen the preview of: the archive must hash to what was
/// shown, and the plugin it replaces must be as it was shown.
///
/// An installed plugin is replaced as a whole, as an update does: files the new archive does not
/// have must not stay behind to run with the new build. The user's settings stay. A local archive
/// is nobody's release, so the sha256 recorded for a provider's build goes with the old files and
/// the source becomes [`PluginSource::Local`].
///
/// The sync that follows loads the new build of a plugin that was running.
pub(crate) struct ImportPluginUseCase {
    plugin_extractor: Arc<dyn PluginExtractor>,
    installer: ReleaseInstaller,
    sync_plugins_service: Arc<dyn PluginSyncService>,
    app_settings_storage: Arc<dyn SettingsStorage>,
    location_info: Arc<LocationInfo>,
}

impl ImportPluginUseCase {
    // One port per collaborator, wired once in the DI container.
    #[expect(
        clippy::too_many_arguments,
        reason = "one collaborator per argument, wired once in the DI container"
    )]
    pub(crate) fn new(
        plugin_registry: Arc<PluginRegistry>,
        plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
        plugin_extractor: Arc<dyn PluginExtractor>,
        plugin_storage: Arc<dyn PluginStorage>,
        plugin_source_storage: Arc<dyn PluginSourceStorage>,
        plugin_verification_storage: Arc<dyn PluginVerificationStorage>,
        sync_plugins_service: Arc<dyn PluginSyncService>,
        app_settings_storage: Arc<dyn SettingsStorage>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            plugin_extractor,
            installer: ReleaseInstaller {
                registry: plugin_registry,
                storage: plugin_storage,
                source_storage: plugin_source_storage,
                verification_storage: plugin_verification_storage,
                settings_storage: plugin_settings_storage,
            },
            sync_plugins_service,
            app_settings_storage,
            location_info,
        }
    }

    pub(crate) async fn execute(
        &self,
        path: &Path,
        expected_sha256: &str,
        replaces_token: Option<&str>,
    ) -> Result<PluginImportOutcome, PluginError> {
        let archive = snapshot_archive(&self.location_info, path).await?;
        ensure_previewed_sha256(archive.sha256(), expected_sha256)?;
        let extracted = self.plugin_extractor.extract(archive.path()).await?;
        let plugin_id = extracted.plugin_id.clone();

        forget_leftover_enabled(
            self.installer.storage.as_ref(),
            self.app_settings_storage.as_ref(),
            &plugin_id,
        )
        .await?;
        let previewed = Previewed {
            app_settings_storage: self.app_settings_storage.as_ref(),
            token: replaces_token,
        };
        self.installer
            .install(extracted, &PluginSource::Local, false, Some(previewed))
            .await?;

        // The files are in place: a failed sync must not read as a failed import.
        match self.sync_plugins_service.execute().await {
            Ok(()) => Ok(PluginImportOutcome::Installed),
            Err(err) => {
                tracing::warn!(
                    "Plugin '{plugin_id}' was imported but the sync after it failed: {err}"
                );
                Ok(PluginImportOutcome::RestartRequired)
            }
        }
    }
}

#[async_trait]
impl ImportPluginUseCasePort for ImportPluginUseCase {
    async fn execute(
        &self,
        path: PathBuf,
        expected_sha256: &str,
        replaces_token: Option<&str>,
    ) -> Result<PluginImportOutcome, PluginError> {
        self.execute(&path, expected_sha256, replaces_token).await
    }
}
