use std::sync::Arc;

use crate::{
    features::minecraft::{
        GameVersion, MetadataStorage, MinecraftApplicationError, VersionManifestService, vanilla,
    },
    shared::request_client::Retries,
};

pub struct GetVersionManifestUseCase {
    metadata_storage: Arc<dyn MetadataStorage>,
}

#[async_trait::async_trait]
impl VersionManifestService for GetVersionManifestUseCase {
    async fn execute(
        &self,
        retries: Retries,
        wanted: Option<&GameVersion>,
    ) -> Result<vanilla::VersionManifest, MinecraftApplicationError> {
        let has = wanted.map(|wanted| {
            move |manifest: &vanilla::VersionManifest| {
                manifest.versions.iter().any(|it| it.id == wanted.as_str())
            }
        });

        Ok(self
            .metadata_storage
            .get_version_manifest(retries, has.as_ref().map(|has| has as _))
            .await?)
    }
}

impl GetVersionManifestUseCase {
    pub fn new(metadata_storage: Arc<dyn MetadataStorage>) -> Self {
        Self { metadata_storage }
    }
}
