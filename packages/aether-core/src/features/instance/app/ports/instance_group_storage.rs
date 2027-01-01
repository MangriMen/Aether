use async_trait::async_trait;

use crate::features::instance::domain::{
    InstanceError, InstanceGroup, InstanceGroupEdit, InstanceGroupId,
};

/// The groups of instances, in the order the user keeps them. Removing an instance removes it
/// from its groups.
///
/// An instance that does not exist (removed in the meantime) is left out of a group, silently.
/// A name another group has is [`InstanceError::GroupNameTaken`] and changes nothing.
#[async_trait]
pub trait InstanceGroupStorage: Send + Sync {
    async fn list(&self) -> Result<Vec<InstanceGroup>, InstanceError>;

    /// Adds the group after the others.
    async fn create(&self, group: &InstanceGroup) -> Result<(), InstanceError>;

    /// Applies the whole change or none of it.
    async fn edit(
        &self,
        id: InstanceGroupId,
        edit: &InstanceGroupEdit,
    ) -> Result<(), InstanceError>;

    /// Puts the group right before `before`, or after all the others with `None`.
    async fn move_before(
        &self,
        id: InstanceGroupId,
        before: Option<InstanceGroupId>,
    ) -> Result<(), InstanceError>;

    /// Removes the group, not its instances. A group already removed is not an error.
    async fn remove(&self, id: InstanceGroupId) -> Result<(), InstanceError>;
}
