use std::sync::Arc;

use async_trait::async_trait;

use crate::features::plugins::{
    PluginError, PluginExtractor, PluginInstallPreview, PluginManifest, PluginManifestPreview,
    PluginReleasePreview, PluginSourceType,
};

use super::plugin_installs::OfferedSource;
use super::ports::PreviewPluginReleaseUseCasePort;
use super::release_archive::{ReleaseArchive, ReleaseSource, download_release_archive};
use super::{PluginInstalls, PluginProviderFactory, ReleaseArchiveCache, ReplacementReader};

/// Describes a release from its archive, not from what the publisher states beside it, and what
/// installing it would replace.
pub(crate) struct PreviewPluginReleaseUseCase {
    plugin_extractor: Arc<dyn PluginExtractor>,
    provider_factory: Arc<PluginProviderFactory>,
    archive_cache: Arc<ReleaseArchiveCache>,
    replacement_reader: ReplacementReader,
    installs: Arc<PluginInstalls>,
}

impl PreviewPluginReleaseUseCase {
    pub(crate) fn new(
        plugin_extractor: Arc<dyn PluginExtractor>,
        provider_factory: Arc<PluginProviderFactory>,
        archive_cache: Arc<ReleaseArchiveCache>,
        replacement_reader: ReplacementReader,
        installs: Arc<PluginInstalls>,
    ) -> Self {
        Self {
            plugin_extractor,
            provider_factory,
            archive_cache,
            replacement_reader,
            installs,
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

        let offered = OfferedSource {
            source_type: &source_type,
            identifier: &read.identifier,
            repository_id: &read.repository_id,
        };
        let replaced_source = match &existing.replaces {
            Some(replaces) => Some(
                self.installs
                    .replaced_source(
                        &read.manifest.metadata.id,
                        replaces.source.as_ref(),
                        offered,
                        &self.provider_factory,
                    )
                    .await?,
            ),
            None => None,
        };

        Ok(PluginInstallPreview {
            release: read.preview,
            identifier: read.identifier,
            repository_id: read.repository_id,
            redirected_from: read.redirected_from,
            replaces: existing.replaces,
            replaced_source,
            has_leftover_cache: existing.has_leftover_cache,
        })
    }
}

/// The preview of a release, with what it was made from.
pub(super) struct ReadRelease {
    pub(super) preview: PluginReleasePreview,
    pub(super) manifest: PluginManifest,
    /// What the provider calls the source now.
    pub(super) identifier: String,
    /// The provider's own id of the repository `identifier` names.
    pub(super) repository_id: String,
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
    let metadata = extractor.read_metadata(archive.file.path()).await?;

    let preview = PluginReleasePreview {
        tag: listed.release.tag_name,
        manifest: PluginManifestPreview::from(&metadata.manifest),
        capabilities: metadata.capabilities,
        archive_sha256: archive.file.sha256().to_owned(),
    };
    Ok(ReadRelease {
        preview,
        manifest: metadata.manifest,
        identifier: listed.identifier,
        repository_id: archive.repository_id.clone(),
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
