use crate::features::instance::{InstanceGame, InstanceId};

#[derive(Clone, Debug)]
pub enum PluginInternalEvent {
    Loaded,
    Unloaded,
    BeforeInstanceLaunch {
        instance_id: InstanceId,
        /// What the instance runs now.
        game: InstanceGame,
    },
    AfterInstanceLaunch {
        instance_id: InstanceId,
    },
}
