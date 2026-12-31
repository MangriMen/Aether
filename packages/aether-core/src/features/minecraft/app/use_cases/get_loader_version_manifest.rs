use std::sync::Arc;

use async_trait::async_trait;

use crate::{
    features::minecraft::{
        MetadataStorage, ModLoader, app::MinecraftApplicationError,
        app::ports::GetLoaderVersionManifestUseCasePort, modded,
    },
    shared::request_client::Retries,
};

pub struct GetLoaderVersionManifestUseCase {
    metadata_storage: Arc<dyn MetadataStorage>,
}

impl GetLoaderVersionManifestUseCase {
    pub fn new(metadata_storage: Arc<dyn MetadataStorage>) -> Self {
        Self { metadata_storage }
    }
}

#[async_trait]
impl GetLoaderVersionManifestUseCasePort for GetLoaderVersionManifestUseCase {
    async fn execute(
        &self,
        loader: ModLoader,
    ) -> Result<modded::Manifest, MinecraftApplicationError> {
        // Only screens ask here; an install resolves its loader by `LoaderVersionResolver`.
        Ok(self
            .metadata_storage
            .get_loader_version_manifest(loader, Retries::Brief, None)
            .await?)
    }
}
