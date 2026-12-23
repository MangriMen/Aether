use crate::features::instance::{InstanceError, InstanceId};
use crate::features::process::RunningGameService;

/// Refuse what must not happen under a running game. Looked up by instance id rather than read
/// from the instance, so a broken instance is checked too. A game only a saved record tells of
/// counts.
pub async fn ensure_not_running(
    running_games: &dyn RunningGameService,
    instance_id: &InstanceId,
) -> Result<(), InstanceError> {
    match running_games.running_game(instance_id).await? {
        Some(process_id) => Err(InstanceError::InstanceAlreadyRunning {
            instance_id: instance_id.to_string(),
            process_id,
        }),
        None => Ok(()),
    }
}
