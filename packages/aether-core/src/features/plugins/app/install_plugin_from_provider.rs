use std::sync::Arc;

use async_trait::async_trait;

use crate::features::plugins::{
    PluginError, PluginExtractor, PluginInstallOutcome, PluginRegistry, PluginSettingsStorage,
    PluginSourceStorage, PluginSourceType, PluginStorage, PluginSyncService,
    PluginVerificationStorage,
};

use super::ports::InstallPluginFromProviderUseCasePort;
use super::release_archive::{ReleaseSource, ShownRelease, download_shown_release};
use super::release_installer::{Previewed, ReleaseInstaller, forget_leftover_enabled};
use crate::features::settings::SettingsStorage;

use super::{PluginConsents, PluginInstalls, PluginProviderFactory, ReleaseArchiveCache};

/// Installs the release a user picked, provided it comes from where the preview showed and its
/// archive hashes to what was shown. `identifier` is the preview's, not what the user entered:
/// the provider may call that plugin otherwise. `repository_id` tells the repository shown from
/// another that has taken its name since.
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
                app_settings_storage,
            },
            provider_factory,
            sync_plugins_service,
            archive_cache,
        }
    }

    pub(crate) async fn execute(
        &self,
        source_type: PluginSourceType,
        identifier: &str,
        repository_id: &str,
        tag: &str,
        expected_sha256: &str,
        replaces_token: Option<&str>,
    ) -> Result<PluginInstallOutcome, PluginError> {
        let downloaded = download_shown_release(
            &self.provider_factory,
            &self.archive_cache,
            &source_type,
            ReleaseSource::Recorded(identifier),
            ShownRelease {
                identifier,
                repository_id,
                tag,
                archive_sha256: expected_sha256,
            },
        )
        .await?;

        let extracted = self
            .plugin_extractor
            .extract(downloaded.archive.file.path())
            .await?;
        let plugin_id = extracted.plugin_id.clone();

        let source = downloaded.into_source(source_type);
        forget_leftover_enabled(
            self.installer.storage.as_ref(),
            self.installer.app_settings_storage.as_ref(),
            &plugin_id,
        )
        .await?;
        let previewed = Previewed {
            token: replaces_token,
            shows_all_permissions: true,
        };
        self.installer
            .install(extracted, &source, previewed)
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
        repository_id: &str,
        tag: &str,
        expected_sha256: &str,
        replaces_token: Option<&str>,
    ) -> Result<PluginInstallOutcome, PluginError> {
        self.execute(
            source_type,
            identifier,
            repository_id,
            tag,
            expected_sha256,
            replaces_token,
        )
        .await
    }
}
