use crate::features::instance::InstanceId;

/// A launch brought an instance optional files new to its pack, taken or left as the pack has it:
/// the user is told that there is a choice.
#[derive(Debug, Clone)]
pub struct PackOptionalFilesEvent {
    pub instance_id: InstanceId,
    /// How many of them, at least one.
    pub count: u32,
}
