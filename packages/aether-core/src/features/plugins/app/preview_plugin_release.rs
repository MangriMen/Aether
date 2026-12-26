use std::sync::Arc;

use async_trait::async_trait;

use crate::features::plugins::{
    PluginError, PluginExtractor, PluginInstallPreview, PluginManifest, PluginManifestPreview,
    PluginReleasePreview, PluginSourceType,
};

use super::ports::PreviewPluginReleaseUseCasePort;
use super::release_archive::{ReleaseSource, download_release_archive};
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

        Ok(PluginInstallPreview {
            release: read.preview,
            identifier: read.identifier,
            replaces: existing.replaces,
            has_leftover_cache: existing.has_leftover_cache,
        })
    }
}

/// The preview of a release, with what it was made from.
pub(super) struct ReadRelease {
    pub(super) preview: PluginReleasePreview,
    pub(super) manifest: PluginManifest,
    /// The provider's own form of the source that was asked for.
    pub(super) identifier: String,
}

/// Reads release `tag` from its archive.
pub(super) async fn read_release(
    extractor: &dyn PluginExtractor,
    factory: &PluginProviderFactory,
    cache: &Arc<ReleaseArchiveCache>,
    source_type: &PluginSourceType,
    identifier: ReleaseSource<'_>,
    tag: &str,
) -> Result<ReadRelease, PluginError> {
    let downloaded = download_release_archive(factory, cache, source_type, identifier, tag).await?;
    let metadata = extractor.read_metadata(downloaded.archive.path()).await?;

    let preview = PluginReleasePreview {
        tag: downloaded.release.tag_name,
        manifest: PluginManifestPreview::from(&metadata.manifest),
        capabilities: metadata.capabilities,
        archive_sha256: downloaded.archive.sha256().to_owned(),
    };
    Ok(ReadRelease {
        preview,
        manifest: metadata.manifest,
        identifier: downloaded.identifier,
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
