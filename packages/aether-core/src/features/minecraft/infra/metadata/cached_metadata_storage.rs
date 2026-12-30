use std::time::Duration;

use async_trait::async_trait;

use crate::{
    features::minecraft::{MetadataStorage, MinecraftDomainError, ModLoader, modded, vanilla},
    shared::{cache::domain::Cache, cache::infra::CachedResource, request_client::Retries},
};

use super::{loader_manifest_key, version_manifest_key};

const CACHE_TTL: Duration = Duration::from_hours(168);

pub struct CachedMetadataStorage<C: Cache, S: MetadataStorage> {
    cached_resource: CachedResource<C>,
    storage: S,
}

impl<C: Cache, S: MetadataStorage> CachedMetadataStorage<C, S> {
    pub fn new(cache: C, storage: S) -> Self {
        Self {
            cached_resource: CachedResource::new(cache),
            storage,
        }
    }
}

#[async_trait]
impl<C: Cache, S: MetadataStorage> MetadataStorage for CachedMetadataStorage<C, S> {
    async fn get_version_manifest(
        &self,
        retries: Retries,
    ) -> Result<vanilla::VersionManifest, MinecraftDomainError> {
        self.cached_resource
            .get_cached(
                version_manifest_key,
                self.storage.get_version_manifest(retries),
                || "version-manifest".to_string(),
                CACHE_TTL,
            )
            .await
    }

    async fn get_loader_version_manifest(
        &self,
        loader: ModLoader,
        retries: Retries,
    ) -> Result<modded::Manifest, MinecraftDomainError> {
        self.cached_resource
            .get_cached(
                || loader_manifest_key(loader),
                self.storage.get_loader_version_manifest(loader, retries),
                || format!("loader manifest {}", loader.as_meta_str()),
                CACHE_TTL,
            )
            .await
    }
}
