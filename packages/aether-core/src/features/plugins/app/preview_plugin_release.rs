use std::sync::Arc;

use async_trait::async_trait;

use crate::features::plugins::{
    PluginError, PluginExtractor, PluginInstallPreview, PluginManifest, PluginManifestPreview,
    PluginReleasePreview, PluginSource, PluginSourceType,
};

use super::ports::PreviewPluginReleaseUseCasePort;
use super::release_archive::{ReleaseArchive, ReleaseSource, download_release_archive};
use super::{PluginProviderFactory, ReleaseArchiveCache, ReplacementReader};

/// Describes a release from its archive, not from what the publisher states beside it, and what
/// installing it would replace.
pub(crate) struct PreviewPluginReleaseUseCase {
    plugin_extractor: Arc<dyn PluginExtractor>,
    provider_factory: Arc<PluginProviderFactory>,
    archive_cache: Arc<ReleaseArchiveCache>,
    replacement_reader: ReplacementReader,
}

impl PreviewPluginReleaseUseCase {
    pub(crate) fn new(
        plugin_extractor: Arc<dyn PluginExtractor>,
        provider_factory: Arc<PluginProviderFactory>,
        archive_cache: Arc<ReleaseArchiveCache>,
        replacement_reader: ReplacementReader,
    ) -> Self {
        Self {
            plugin_extractor,
            provider_factory,
            archive_cache,
            replacement_reader,
        }
    }

    pub(crate) async fn execute(
        &self,
        source_type: PluginSourceType,
        identifier: &str,
        tag: &str,
    ) -> Result<PluginInstallPreview, PluginError> {
        let read = read_release(
            self.plugin_extractor.as_ref(),
            &self.provider_factory,
            &self.archive_cache,
            &source_type,
            ReleaseSource::Entered(identifier),
            tag,
        )
        .await?;
        let existing = self
            .replacement_reader
            .read(&read.manifest, read.preview.capabilities.as_ref())
            .await?;

        // With no source recorded, nothing says the plugin came from here.
        let changes_source = existing.replaces.as_ref().is_some_and(|replaces| {
            !replaces
                .source
                .as_ref()
                .is_some_and(|recorded| self.is_from(recorded, &source_type, &read.identifier))
        });

        Ok(PluginInstallPreview {
            changes_source,
            release: read.preview,
            identifier: read.identifier,
            redirected_from: read.redirected_from,
            replaces: existing.replaces,
            has_leftover_cache: existing.has_leftover_cache,
        })
    }

    /// Whether a plugin recorded as `recorded` came from where this release comes from.
    fn is_from(
        &self,
        recorded: &PluginSource,
        source_type: &PluginSourceType,
        identifier: &str,
    ) -> bool {
        let PluginSource::Remote {
            source_type: recorded_type,
            identifier: recorded_identifier,
            ..
        } = recorded
        else {
            return false;
        };

        self.provider_factory.is_same_source(
            (recorded_type, recorded_identifier),
            (source_type, identifier),
        )
    }
}

/// The preview of a release, with what it was made from.
pub(super) struct ReadRelease {
    pub(super) preview: PluginReleasePreview,
    pub(super) manifest: PluginManifest,
    /// What the provider calls the source now.
    pub(super) identifier: String,
    /// What it was asked for, if that is another source than `identifier`.
    pub(super) redirected_from: Option<String>,
}

/// Reads release `tag` from its archive.
pub(super) async fn read_release(
    extractor: &dyn PluginExtractor,
    factory: &PluginProviderFactory,
    cache: &Arc<ReleaseArchiveCache>,
    source_type: &PluginSourceType,
    source: ReleaseSource<'_>,
    tag: &str,
) -> Result<ReadRelease, PluginError> {
    let ReleaseArchive { listed, archive } =
        download_release_archive(factory, cache, source_type, source, tag).await?;
    let metadata = extractor.read_metadata(archive.path()).await?;

    let preview = PluginReleasePreview {
        tag: listed.release.tag_name,
        manifest: PluginManifestPreview::from(&metadata.manifest),
        capabilities: metadata.capabilities,
        archive_sha256: archive.sha256().to_owned(),
    };
    Ok(ReadRelease {
        preview,
        manifest: metadata.manifest,
        identifier: listed.identifier,
        redirected_from: listed.redirected_from,
    })
}

#[async_trait]
impl PreviewPluginReleaseUseCasePort for PreviewPluginReleaseUseCase {
    async fn execute(
        &self,
        source_type: PluginSourceType,
        identifier: &str,
        tag: &str,
    ) -> Result<PluginInstallPreview, PluginError> {
        self.execute(source_type, identifier, tag).await
    }
}
