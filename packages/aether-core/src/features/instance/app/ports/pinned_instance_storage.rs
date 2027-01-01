use async_trait::async_trait;

use crate::features::instance::domain::{InstanceError, InstanceId};

/// The one instance the user has pinned, if any. Removing an instance removes its pin.
#[async_trait]
pub trait PinnedInstanceStorage: Send + Sync {
    async fn get(&self) -> Result<Option<InstanceId>, InstanceError>;

    /// Pins this instance instead of the one pinned before. Fails with
    /// [`InstanceError::NotFound`] and changes nothing when there is no such instance.
    async fn pin(&self, id: &InstanceId) -> Result<(), InstanceError>;

    /// Removes the pin of this instance; that of another one stays.
    async fn unpin(&self, id: &InstanceId) -> Result<(), InstanceError>;
}
