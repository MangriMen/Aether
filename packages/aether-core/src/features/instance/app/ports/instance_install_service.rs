use async_trait::async_trait;

use crate::features::{
    events::ProgressBarId,
    instance::{InstanceError, InstanceId},
};

#[async_trait]
pub trait InstanceInstallService: Send + Sync {
    /// Install the game of the instance, which is ready to be launched then: a pack still pending
    /// is done without. Refused while a pack is being delivered into it.
    ///
    /// Its bar goes under `parent_bar` (a plan being installed into the instance), or at the top
    /// without one; the shared downloads it waits on (its Java, its game version) are mirrored
    /// under that bar.
    async fn execute(
        &self,
        instance_id: InstanceId,
        force: bool,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError>;

    /// Install the game as a part of delivering a pack into the instance: its stage and the
    /// pending pack are left to whoever delivers the pack.
    async fn execute_for_pack(
        &self,
        instance_id: InstanceId,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError>;
}
