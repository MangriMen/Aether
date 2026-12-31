use std::sync::Arc;

use async_trait::async_trait;

use crate::features::instance::PluginId;
use crate::features::plugins::{
    PluginError, PluginExtractor, PluginReplacement, PluginSourceStorage, PluginStorage,
    PluginUpdatePreview, PluginUpdateSource, UpdateSourceStatus,
};

use super::plugin_consents::installed_plugin;
use super::plugin_installs::OfferedSource;
use super::ports::PreviewPluginUpdateUseCasePort;
use super::preview_plugin_release::{ReadRelease, read_release};
use super::release_archive::{ReleaseSource, recorded_source};
use super::{PluginInstalls, PluginProviderFactory, ReleaseArchiveCache, ReplacementReader};

/// Shows a release of an installed plugin before the update to it: where it comes from, what its
/// archive asks for, and how that differs from the version installed now. The update is then
/// given what was shown, and installs that or nothing.
pub(crate) struct PreviewPluginUpdateUseCase {
    plugin_extractor: Arc<dyn PluginExtractor>,
    plugin_storage: Arc<dyn PluginStorage>,
    plugin_source_storage: Arc<dyn PluginSourceStorage>,
    provider_factory: Arc<PluginProviderFactory>,
    archive_cache: Arc<ReleaseArchiveCache>,
    replacement_reader: ReplacementReader,
    installs: Arc<PluginInstalls>,
}

impl PreviewPluginUpdateUseCase {
    pub(crate) fn new(
        plugin_extractor: Arc<dyn PluginExtractor>,
        plugin_storage: Arc<dyn PluginStorage>,
        plugin_source_storage: Arc<dyn PluginSourceStorage>,
        provider_factory: Arc<PluginProviderFactory>,
        archive_cache: Arc<ReleaseArchiveCache>,
        replacement_reader: ReplacementReader,
        installs: Arc<PluginInstalls>,
    ) -> Self {
        Self {
            plugin_extractor,
            plugin_storage,
            plugin_source_storage,
            provider_factory,
            archive_cache,
            replacement_reader,
            installs,
        }
    }

    pub(crate) async fn execute(
        &self,
        plugin_id: &PluginId,
        tag: &str,
    ) -> Result<PluginUpdatePreview, PluginError> {
        let (source_type, recorded) =
            recorded_source(self.plugin_source_storage.as_ref(), plugin_id).await?;

        let ReadRelease {
            preview: release,
            manifest,
            identifier,
            repository_id,
            redirected_from,
        } = read_release(
            self.plugin_extractor.as_ref(),
            &self.provider_factory,
            &self.archive_cache,
            &source_type,
            ReleaseSource::Recorded(&recorded),
            tag,
        )
        .await?;

        // The update refuses such an archive: it is not offered as one.
        if &manifest.metadata.id != plugin_id {
            return Err(PluginError::IdMismatch {
                plugin_id: plugin_id.clone(),
                archive_id: manifest.metadata.id,
            });
        }

        // Read once the release is there: a download can take long, and what is shown is the
        // plugin as it is now.
        let installed = installed_plugin(self.plugin_storage.as_ref(), plugin_id).await?;
        let status = self
            .installs
            .source_status(
                &installed,
                OfferedSource {
                    source_type: &source_type,
                    identifier: &identifier,
                    repository_id: &repository_id,
                },
                &self.provider_factory,
            )
            .await?;
        let status = match (status, redirected_from) {
            (UpdateSourceStatus::Unconfirmed, Some(from)) => {
                UpdateSourceStatus::Redirected { from }
            }
            (status, _) => status,
        };
        let replacement = self
            .replacement_reader
            .replacement(plugin_id, &manifest, release.capabilities.as_ref())
            .await?;

        let Some(PluginReplacement {
            token,
            installed: Some(current),
            source: Some(source),
            settings,
            has_unagreed_access,
            ..
        }) = replacement
        else {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        };
        // The folder names another source by now than the release was read from.
        if !source.is_remote(&source_type, &recorded) {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        }

        Ok(PluginUpdatePreview {
            release,
            source: PluginUpdateSource {
                source_type,
                identifier,
                repository_id,
                status,
            },
            installed_version: current.version,
            diff: current.diff,
            settings,
            has_unagreed_access,
            token,
        })
    }
}

#[async_trait]
impl PreviewPluginUpdateUseCasePort for PreviewPluginUpdateUseCase {
    async fn execute(
        &self,
        plugin_id: &PluginId,
        tag: &str,
    ) -> Result<PluginUpdatePreview, PluginError> {
        self.execute(plugin_id, tag).await
    }
}
