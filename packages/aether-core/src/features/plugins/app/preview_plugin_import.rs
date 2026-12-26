use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;

use crate::features::plugins::{
    PluginError, PluginExtractor, PluginImportPreview, PluginManifestPreview,
};
use crate::features::settings::LocationInfo;

use super::ReplacementReader;
use super::ports::PreviewPluginImportUseCasePort;
use super::temp_file::snapshot_archive;

/// Describes a local archive, and what importing it would replace, without installing anything.
pub(crate) struct PreviewPluginImportUseCase {
    extractor: Arc<dyn PluginExtractor>,
    replacement_reader: ReplacementReader,
    location_info: Arc<LocationInfo>,
}

impl PreviewPluginImportUseCase {
    pub(crate) fn new(
        extractor: Arc<dyn PluginExtractor>,
        replacement_reader: ReplacementReader,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            extractor,
            replacement_reader,
            location_info,
        }
    }

    pub(crate) async fn execute(&self, path: &Path) -> Result<PluginImportPreview, PluginError> {
        let archive = snapshot_archive(&self.location_info, path).await?;
        let metadata = self.extractor.read_metadata(archive.path()).await?;
        let existing = self
            .replacement_reader
            .read(&metadata.manifest, metadata.capabilities.as_ref())
            .await?;

        Ok(PluginImportPreview {
            has_leftover_cache: existing.has_leftover_cache,
            replaces: existing.replaces,
            manifest: PluginManifestPreview::from(&metadata.manifest),
            capabilities: metadata.capabilities,
            archive_sha256: archive.sha256().to_owned(),
        })
    }
}

#[async_trait]
impl PreviewPluginImportUseCasePort for PreviewPluginImportUseCase {
    async fn execute(&self, path: PathBuf) -> Result<PluginImportPreview, PluginError> {
        self.execute(&path).await
    }
}
