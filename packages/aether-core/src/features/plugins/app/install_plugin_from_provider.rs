use std::sync::Arc;

use async_trait::async_trait;

use crate::features::plugins::{
    PluginError, PluginExtractor, PluginInstallOutcome, PluginRegistry, PluginSettingsStorage,
    PluginSource, PluginSourceStorage, PluginSourceType, PluginStorage, PluginSyncService,
    PluginVerificationStorage,
};

use super::ports::InstallPluginFromProviderUseCasePort;
use super::release_archive::{ReleaseSource, download_release_archive, ensure_previewed_archive};
use super::release_installer::{Previewed, ReleaseInstaller, forget_leftover_enabled};
use crate::features::settings::SettingsStorage;

use super::{PluginConsents, PluginInstalls, PluginProviderFactory, ReleaseArchiveCache};

/// Installs the release a user picked, provided its archive hashes to what the preview showed.
///
/// The archive is unpacked before anything is written, and the files and the records about them
/// (trust on first use, source, settings) go in as a whole: an install that fails at any step
/// leaves the plugin as it was, installed or not. A plugin that is installed already is replaced
/// as an update does, keeping its settings, and must be as the preview showed it.
///
/// Once installed, the plugin is synced, so that the registry holds it. The install is done by
/// then, so a failed sync is not an error: the outcome says a restart is needed.
pub(crate) struct InstallPluginFromProviderUseCase {
    plugin_extractor: Arc<dyn PluginExtractor>,
    installer: ReleaseInstaller,
    provider_factory: Arc<PluginProviderFactory>,
    sync_plugins_service: Arc<dyn PluginSyncService>,
    archive_cache: Arc<ReleaseArchiveCache>,
    app_settings_storage: Arc<dyn SettingsStorage>,
}

impl InstallPluginFromProviderUseCase {
    // One port per collaborator, wired once in the DI container; a parameter struct would only
    // repeat the field list.
    #[expect(
        clippy::too_many_arguments,
        reason = "one collaborator per argument, wired once in the DI container"
    )]
    pub(crate) fn new(
        plugin_registry: Arc<PluginRegistry>,
        plugin_extractor: Arc<dyn PluginExtractor>,
        plugin_storage: Arc<dyn PluginStorage>,
        plugin_source_storage: Arc<dyn PluginSourceStorage>,
        plugin_verification_storage: Arc<dyn PluginVerificationStorage>,
        plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
        provider_factory: Arc<PluginProviderFactory>,
        sync_plugins_service: Arc<dyn PluginSyncService>,
        archive_cache: Arc<ReleaseArchiveCache>,
        app_settings_storage: Arc<dyn SettingsStorage>,
        consents: Arc<PluginConsents>,
        installs: Arc<PluginInstalls>,
    ) -> Self {
        Self {
            plugin_extractor,
            installer: ReleaseInstaller {
                registry: plugin_registry,
                storage: plugin_storage,
                source_storage: plugin_source_storage,
                verification_storage: plugin_verification_storage,
                settings_storage: plugin_settings_storage,
                consents,
                installs,
            },
            provider_factory,
            sync_plugins_service,
            archive_cache,
            app_settings_storage,
        }
    }

    pub(crate) async fn execute(
        &self,
        source_type: PluginSourceType,
        identifier: &str,
        tag: &str,
        expected_sha256: &str,
        replaces_token: Option<&str>,
    ) -> Result<PluginInstallOutcome, PluginError> {
        let downloaded = download_release_archive(
            &self.provider_factory,
            &self.archive_cache,
            &source_type,
            ReleaseSource::Entered(identifier),
            tag,
        )
        .await?;
        let release = downloaded.release;
        let identifier = downloaded.identifier;

        ensure_previewed_archive(&downloaded.archive, expected_sha256).await?;

        let extracted = self
            .plugin_extractor
            .extract(downloaded.archive.path())
            .await?;
        let plugin_id = extracted.plugin_id.clone();

        let source = PluginSource::Remote {
            source_type,
            identifier,
            current_tag: release.tag_name,
            current_version: release.version,
        };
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
            .install(extracted, &source, false, Some(previewed))
            .await?;

        Ok(self
            .installer
            .sync_installed(self.sync_plugins_service.as_ref(), &plugin_id)
            .await)
    }
}

#[async_trait]
impl InstallPluginFromProviderUseCasePort for InstallPluginFromProviderUseCase {
    async fn execute(
        &self,
        source_type: PluginSourceType,
        identifier: &str,
        tag: &str,
        expected_sha256: &str,
        replaces_token: Option<&str>,
    ) -> Result<PluginInstallOutcome, PluginError> {
        self.execute(
            source_type,
            identifier,
            tag,
            expected_sha256,
            replaces_token,
        )
        .await
    }
}
