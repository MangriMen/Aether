use async_trait::async_trait;

use crate::{
    features::minecraft::{GameVersion, MinecraftApplicationError, vanilla},
    shared::request_client::Retries,
};

#[async_trait]
pub trait VersionManifestService: Send + Sync {
    /// `wanted` is the one version the caller is after, if it is after one: an old list that
    /// has it may then do while the source fails.
    async fn execute(
        &self,
        retries: Retries,
        wanted: Option<&GameVersion>,
    ) -> Result<vanilla::VersionManifest, MinecraftApplicationError>;
}
