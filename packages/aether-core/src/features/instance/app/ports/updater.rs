use async_trait::async_trait;

use crate::features::instance::{
    app::InstanceLockGuard,
    domain::{InstanceError, InstanceGame, PackReport, UpdaterCapabilityMetadata},
};

/// How an update by a plugin failed.
#[derive(Debug)]
pub struct UpdaterFailure {
    pub error: InstanceError,
    /// The plugin had begun to change the instance's files, and what is left is not to be
    /// played.
    pub files_changed: bool,
}

impl From<InstanceError> for UpdaterFailure {
    fn from(error: InstanceError) -> Self {
        Self {
            error,
            files_changed: false,
        }
    }
}

#[async_trait]
pub trait Updater: Send + Sync {
    fn metadata(&self) -> &UpdaterCapabilityMetadata;

    /// Updates the pack of the instance `lock` is of, which runs `game` now. The updater changes
    /// its content under that lock, but not its game: it tells which one the pack needs.
    async fn update(
        &self,
        lock: &InstanceLockGuard,
        game: InstanceGame,
    ) -> Result<PackReport, UpdaterFailure>;
}
