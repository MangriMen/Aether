use async_trait::async_trait;

use crate::features::minecraft::{
    GameVersion, LoaderVersionPreference, MinecraftDomainError, ModLoader, modded,
};

#[async_trait]
pub trait LoaderVersionService: Send + Sync {
    /// The build to start an installed game with: nothing is stored, so an old list does
    /// while the source fails.
    async fn resolve(
        &self,
        game_version: &GameVersion,
        loader: &ModLoader,
        loader_version: Option<&LoaderVersionPreference>,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError>;

    /// [`Self::resolve`] for a build that is about to be installed or stored: `Latest` and
    /// `Stable` are worth waiting for the source, as what they name stays.
    async fn resolve_for_keeps(
        &self,
        game_version: &GameVersion,
        loader: &ModLoader,
        loader_version: Option<&LoaderVersionPreference>,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
        self.resolve(game_version, loader, loader_version).await
    }

    async fn try_get_default(
        &self,
        game_version: &GameVersion,
        loader: &ModLoader,
    ) -> Result<Option<LoaderVersionPreference>, MinecraftDomainError>;
}
