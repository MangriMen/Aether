//! Keeping the pack of an existing instance as pending while it is delivered ([`PendingPack`]).

use super::{InstanceStorage, InstanceStorageExt};
use crate::features::instance::domain::{InstanceError, InstanceId, PendingPack};

/// Keep `pack` as pending from here on, before anything of the instance changes. Returns what was
/// pending before, for [`restore_pending_pack`].
pub(super) async fn mark_pack_pending(
    storage: &dyn InstanceStorage,
    instance_id: &InstanceId,
    pack: PendingPack,
) -> Result<Option<PendingPack>, InstanceError> {
    let mut before = None;
    storage
        .upsert_with(instance_id, |instance| {
            before = instance.pending_pack.replace(pack);
            Ok(())
        })
        .await?;
    Ok(before)
}

/// The delivery failed and left the instance as it was: so is what is pending in it. A failure to
/// write that is logged, the delivery's own error being the one to report.
pub(super) async fn restore_pending_pack(
    storage: &dyn InstanceStorage,
    instance_id: &InstanceId,
    before: Option<PendingPack>,
) {
    let restored = storage
        .upsert_with(instance_id, |instance| {
            instance.pending_pack = before;
            Ok(())
        })
        .await;
    match restored {
        // Removed meanwhile, and its record with it.
        Ok(()) | Err(InstanceError::NotFound { .. }) => {}
        Err(err) => tracing::error!(
            "Failed to restore what is pending in instance \"{instance_id}\": {err}"
        ),
    }
}
