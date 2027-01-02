use crate::features::instance::{InstanceGame, InstanceId};

/// The pack of an instance has moved to another game. Its launch goes on with the one it has:
/// the user decides on the update.
#[derive(Debug, Clone)]
pub struct PackGameWaitingEvent {
    pub instance_id: InstanceId,
    pub game: InstanceGame,
}
