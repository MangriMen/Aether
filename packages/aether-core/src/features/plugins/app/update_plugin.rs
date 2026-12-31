use std::sync::Arc;

use async_trait::async_trait;

use crate::features::instance::PluginId;
use crate::features::plugins::{
    ConfirmedPluginUpdate, PluginError, PluginExtractor, PluginInstallOutcome, PluginRegistry,
    PluginSettingsStorage, PluginSource, PluginSourceStorage, PluginStorage, PluginSyncService,
    PluginVerificationStorage,
};
use crate::features::settings::SettingsStorage;

use super::ports::UpdatePluginUseCasePort;
use super::release_archive::{ReleaseSource, download_release_archive, ensure_previewed_archive};
use super::release_installer::{Previewed, ReleaseInstaller};
use super::{PluginConsents, PluginInstalls, PluginProviderFactory, ReleaseArchiveCache};

/// Updates a plugin to the release the user previewed, provided its archive hashes to what the
/// preview showed: the user agreed to what that archive asks for, not to whatever the release
/// holds by the time of the update. Works with any provider type.
///
/// The same goes for where the release comes from. The plugin's folder names the source, so it
/// confirms nothing by itself; the user, shown that source, does. It is then remembered as one
/// they gave a link to is.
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
        // The token would refuse it too, but only after something was downloaded.
        self.ensure_source_is_as_shown(plugin_id, update).await?;

        let downloaded = download_release_archive(
            &self.provider_factory,
            &self.archive_cache,
            &update.source_type,
            ReleaseSource::Recorded(&update.identifier),
            &update.tag,
        )
        .await?;

        ensure_previewed_archive(&downloaded.archive, &update.archive_sha256).await?;

        // Unpacked before anything is removed: an archive that cannot be read, or that is of
        // another plugin, leaves the installed version in place.
        let extracted = self
            .plugin_extractor
            .extract(downloaded.archive.path())
            .await?;
        if &extracted.plugin_id != plugin_id {
            return Err(PluginError::IdMismatch {
                plugin_id: plugin_id.clone(),
                archive_id: extracted.plugin_id,
            });
        }

        let updated_source = PluginSource::Remote {
            source_type: update.source_type.clone(),
            identifier: downloaded.identifier,
            current_tag: downloaded.release.tag_name,
            current_version: downloaded.release.version,
        };
        let previewed = Previewed {
            token: Some(&update.token),
            shows_all_permissions: false,
        };

        self.installer
            .install(extracted, &updated_source, previewed)
            .await?;

        // Once replaced, so that enabling the new build, which can take seconds, holds nothing.
        Ok(self
            .installer
            .sync_installed(self.sync_plugins_service.as_ref(), plugin_id)
            .await)
    }

    /// Refuses the update if the plugin's folder no longer names the source the user was shown.
    async fn ensure_source_is_as_shown(
        &self,
        plugin_id: &PluginId,
        update: &ConfirmedPluginUpdate,
    ) -> Result<(), PluginError> {
        let recorded = self.plugin_source_storage.get(plugin_id).await?;
        if !recorded.is_some_and(|source| source.is_remote(&update.source_type, &update.identifier))
        {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        }
        Ok(())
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
