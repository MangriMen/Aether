use std::sync::Arc;

use async_trait::async_trait;

use crate::features::instance::PluginId;
use crate::features::plugins::{
    ConfirmedPluginUpdate, PluginError, PluginExtractor, PluginInstallOutcome, PluginRegistry,
    PluginSettingsStorage, PluginSourceStorage, PluginStorage, PluginSyncService,
    PluginVerificationStorage,
};
use crate::features::settings::SettingsStorage;

use super::ports::UpdatePluginUseCasePort;
use super::release_archive::{
    ReleaseSource, ShownRelease, download_shown_release, recorded_source,
};
use super::release_installer::{Previewed, ReleaseInstaller};
use super::{PluginConsents, PluginInstalls, PluginProviderFactory, ReleaseArchiveCache};

/// Updates a plugin to the release the user previewed, provided its archive hashes to what the
/// preview showed: the user agreed to what that archive asks for, not to whatever the release
/// holds by the time of the update. Works with any provider type.
///
/// The same goes for where the release comes from. The plugin's folder names the source, so it
/// confirms nothing by itself; the user, shown what the provider calls that source now, does.
/// It is then remembered under that name and by its id, as one they gave a link to is.
///
/// The new release replaces the plugin's files, and the user's settings of it carry over — all
/// but a force-enable, which confirms one specific build. An update that fails at any
/// step leaves the installed version, its settings, trust record and source as they were.
///
/// Once replaced, the plugin is synced, so that the registry holds the new build and a plugin
/// that was enabled runs it. The update is done by then, so a failed sync is not an error: the
/// outcome says a restart is needed.
pub(crate) struct UpdatePluginUseCase {
    plugin_extractor: Arc<dyn PluginExtractor>,
    plugin_source_storage: Arc<dyn PluginSourceStorage>,
    installer: ReleaseInstaller,
    provider_factory: Arc<PluginProviderFactory>,
    sync_plugins_service: Arc<dyn PluginSyncService>,
    archive_cache: Arc<ReleaseArchiveCache>,
}

impl UpdatePluginUseCase {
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
        consents: Arc<PluginConsents>,
        installs: Arc<PluginInstalls>,
        app_settings_storage: Arc<dyn SettingsStorage>,
    ) -> Self {
        Self {
            plugin_extractor,
            plugin_source_storage: plugin_source_storage.clone(),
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
        plugin_id: &PluginId,
        update: &ConfirmedPluginUpdate,
    ) -> Result<PluginInstallOutcome, PluginError> {
        let previewed = Previewed {
            token: Some(&update.token),
            shows_all_permissions: false,
        };
        // The install checks it too, but by then something was asked for and downloaded from
        // whatever source the plugin's folder names now.
        self.installer
            .ensure_as_previewed(plugin_id, &previewed)
            .await?;

        // The folder may name the shown source by a former name of it: it is asked for as it was
        // for the preview, and must be called what it was called there.
        let (source_type, recorded) =
            recorded_source(self.plugin_source_storage.as_ref(), plugin_id).await?;
        if source_type != update.source_type {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        }
        let downloaded = download_shown_release(
            &self.provider_factory,
            &self.archive_cache,
            &source_type,
            ReleaseSource::Recorded(&recorded),
            ShownRelease {
                identifier: &update.identifier,
                repository_id: &update.repository_id,
                tag: &update.tag,
                archive_sha256: &update.archive_sha256,
            },
        )
        .await?;

        // Unpacked before anything is removed: an archive that cannot be read, or that is of
        // another plugin, leaves the installed version in place.
        let extracted = self
            .plugin_extractor
            .extract(downloaded.archive.file.path())
            .await?;
        if &extracted.plugin_id != plugin_id {
            return Err(PluginError::IdMismatch {
                plugin_id: plugin_id.clone(),
                archive_id: extracted.plugin_id,
            });
        }

        let source = downloaded.into_source(source_type);
        self.installer
            .install(extracted, &source, previewed)
            .await?;

        // Once replaced, so that enabling the new build, which can take seconds, holds nothing.
        Ok(self
            .installer
            .sync_installed(self.sync_plugins_service.as_ref(), plugin_id)
            .await)
    }
}

#[async_trait]
impl UpdatePluginUseCasePort for UpdatePluginUseCase {
    async fn execute(
        &self,
        plugin_id: &PluginId,
        update: &ConfirmedPluginUpdate,
    ) -> Result<PluginInstallOutcome, PluginError> {
        self.execute(plugin_id, update).await
    }
}
