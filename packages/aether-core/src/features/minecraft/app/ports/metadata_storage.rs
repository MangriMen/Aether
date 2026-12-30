use async_trait::async_trait;

use crate::{
    features::minecraft::{MinecraftDomainError, ModLoader, modded, vanilla},
    shared::request_client::Retries,
};

#[async_trait]
pub trait MetadataStorage: Send + Sync {
    async fn get_version_manifest(
        &self,
        retries: Retries,
    ) -> Result<vanilla::VersionManifest, MinecraftDomainError>;
    async fn get_loader_version_manifest(
        &self,
        loader: ModLoader,
        retries: Retries,
    ) -> Result<modded::Manifest, MinecraftDomainError>;
}
