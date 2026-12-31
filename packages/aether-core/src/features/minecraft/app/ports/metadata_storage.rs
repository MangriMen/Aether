use async_trait::async_trait;

use crate::{
    features::minecraft::{MinecraftDomainError, ModLoader, modded, vanilla},
    shared::request_client::Retries,
};

/// Whether a list has what its caller is after, so that an old copy of it may do while the
/// source fails. `None`: the caller wants the newest list.
pub type StandsIn<'a, T> = Option<&'a (dyn Fn(&T) -> bool + Send + Sync)>;

#[async_trait]
pub trait MetadataStorage: Send + Sync {
    async fn get_version_manifest(
        &self,
        retries: Retries,
        stands_in: StandsIn<'_, vanilla::VersionManifest>,
    ) -> Result<vanilla::VersionManifest, MinecraftDomainError>;
    async fn get_loader_version_manifest(
        &self,
        loader: ModLoader,
        retries: Retries,
        stands_in: StandsIn<'_, modded::Manifest>,
    ) -> Result<modded::Manifest, MinecraftDomainError>;
}
