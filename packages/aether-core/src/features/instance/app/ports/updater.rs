use async_trait::async_trait;

use crate::features::instance::{
    app::InstanceLockGuard,
    domain::{InstanceError, UpdaterCapabilityMetadata},
};

#[async_trait]
pub trait Updater: Send + Sync {
    fn metadata(&self) -> &UpdaterCapabilityMetadata;

    /// Updates the pack of the instance `lock` is of. The updater changes its content under that
    /// lock.
    async fn update(&self, lock: &InstanceLockGuard) -> Result<(), InstanceError>;
}
