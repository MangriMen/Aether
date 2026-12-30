use async_trait::async_trait;

use crate::{
    features::minecraft::{MinecraftApplicationError, vanilla},
    shared::request_client::Retries,
};

#[async_trait]
pub trait VersionManifestService: Send + Sync {
    async fn execute(
        &self,
        retries: Retries,
    ) -> Result<vanilla::VersionManifest, MinecraftApplicationError>;
}
