use crate::features::instance::{InstanceError, InstanceInstallStage, InstanceStorage};

/// Moves instances that a crash or a kill left in a transient stage out of it, where the user can
/// go on with them.
///
/// Must run before anything installs: a stage written by the previous process is stale by
/// definition, and `Installing` / `PackInstalling` would keep the instance unlaunchable for good.
///
/// They come back `NotInstalled`, a pack that is still to be delivered staying pending
/// ([`PendingPack`](crate::features::instance::PendingPack)). That includes an installed instance
/// whose reinstall was cut short: the stage it had before is not kept, so it is repaired from
/// there. Only an update of a pack with nothing pending comes back `Installed`: it was cut short
/// before it changed anything.
/// Returns how many instances were reset.
pub async fn reset_stuck_install_stages(
    storage: &dyn InstanceStorage,
) -> Result<usize, InstanceError> {
    let mut reset = 0;
    for listed in storage.list().await? {
        let mut moved = None;
        storage
            .update(
                listed.id(),
                Box::new(|instance| {
                    let settled = match instance.install_stage {
                        InstanceInstallStage::Installed | InstanceInstallStage::NotInstalled => {
                            return Ok(false);
                        }
                        // Without a pack info the pack could not be kept as pending.
                        InstanceInstallStage::PackInstalling
                            if instance.pack_info.is_some() && instance.pending_pack.is_none() =>
                        {
                            InstanceInstallStage::Installed
                        }
                        InstanceInstallStage::Installing | InstanceInstallStage::PackInstalling => {
                            InstanceInstallStage::NotInstalled
                        }
                    };
                    moved = Some((instance.install_stage, settled));
                    instance.install_stage = settled;
                    Ok(true)
                }),
            )
            .await?;
        if let Some((stuck, settled)) = moved {
            tracing::warn!(
                "Instance \"{}\" was left in stage {stuck:?}; reset to {settled:?}",
                listed.name()
            );
            reset += 1;
        }
    }
    Ok(reset)
}
