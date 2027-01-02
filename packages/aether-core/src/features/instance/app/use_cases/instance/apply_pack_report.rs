use std::sync::Arc;

use crate::features::instance::{
    ChangeInstanceGameUseCasePort, Instance, InstanceError, InstanceGame, InstanceId,
    InstanceInstallStage, InstanceStorage, InstanceStorageExt, PackReport, PendingPack,
};

/// Brings an instance to what the plugin that delivers its pack [told of it](PackReport): the
/// game its mods are for, and the label of the version. For the holder of the instance's lock.
pub struct ApplyPackReport {
    instance_storage: Arc<dyn InstanceStorage>,
    change_game: Arc<dyn ChangeInstanceGameUseCasePort>,
}

impl ApplyPackReport {
    pub fn new(
        instance_storage: Arc<dyn InstanceStorage>,
        change_game: Arc<dyn ChangeInstanceGameUseCasePort>,
    ) -> Self {
        Self {
            instance_storage,
            change_game,
        }
    }

    /// As a part of an update, which has marked the pack pending and settles the stage itself.
    pub async fn in_update(
        &self,
        instance_id: &InstanceId,
        mut report: PackReport,
    ) -> Result<(), InstanceError> {
        self.keep_only_a_move(instance_id, &mut report).await?;
        self.apply(instance_id, report).await
    }

    /// Before a launch. A game that cannot be installed leaves the pack pending, as an update cut
    /// short does: its mods are for that game already, so the old one is not to be started.
    ///
    /// Returns the instance as it is to be launched.
    pub async fn before_launch(
        &self,
        instance_id: &InstanceId,
        mut report: PackReport,
    ) -> Result<Instance, InstanceError> {
        self.keep_only_a_move(instance_id, &mut report).await?;
        if report.game.is_some() {
            self.move_before_launch(instance_id, report).await?;
        } else {
            self.apply(instance_id, report).await?;
        }
        self.instance_storage.get(instance_id).await
    }

    async fn apply(
        &self,
        instance_id: &InstanceId,
        report: PackReport,
    ) -> Result<(), InstanceError> {
        if let Some(game) = report.game {
            self.change_game
                .execute(instance_id.clone(), game, None)
                .await?;
        }
        if let Some(version_id) = report.version_id {
            self.record_version(instance_id, version_id).await;
        }
        Ok(())
    }

    /// Takes the game out of `report` when the instance is not to be moved to it.
    async fn keep_only_a_move(
        &self,
        instance_id: &InstanceId,
        report: &mut PackReport,
    ) -> Result<(), InstanceError> {
        if let Some(game) = report.game.take() {
            let instance = self.instance_storage.get(instance_id).await?;
            report.game = self.find_move(&instance, game).await;
        }
        Ok(())
    }

    /// The game `instance` is to be moved to, if it is.
    async fn find_move(&self, instance: &Instance, game: InstanceGame) -> Option<InstanceGame> {
        match self.change_game.resolve_move(instance, game.clone()).await {
            Ok(moves_to) => moves_to,
            // As offline. Any version of the loader will do for the pack, so the one there does.
            Err(err) if game.leaves_loader_version_of(instance) => {
                tracing::warn!(
                    "Could not look up the loader version for \"{}\", it keeps its own: {err}",
                    instance.id()
                );
                None
            }
            // It moves for certain: the move fails for the same reason, and leaves the pack
            // pending.
            Err(_) => Some(game),
        }
    }

    async fn move_before_launch(
        &self,
        instance_id: &InstanceId,
        report: PackReport,
    ) -> Result<(), InstanceError> {
        self.instance_storage
            .upsert_with(instance_id, |instance| {
                // The install of the game takes no lock, and would settle the stage of this one.
                if instance.install_stage != InstanceInstallStage::Installed {
                    return Err(InstanceError::InstanceStillInstalling {
                        instance_id: instance.id().to_string(),
                    });
                }
                instance.pending_pack = Some(PendingPack { version: None });
                instance.install_stage = InstanceInstallStage::PackInstalling;
                Ok(())
            })
            .await?;

        let result = self.apply(instance_id, report).await;

        let installed = result.is_ok();
        let settled = self
            .instance_storage
            .upsert_with(instance_id, |instance| {
                if installed {
                    instance.mark_installed();
                } else {
                    instance.install_stage = InstanceInstallStage::NotInstalled;
                }
                Ok(())
            })
            .await;
        // Why the game did not change comes first.
        result.and(settled)
    }

    /// Only a label: not worth failing what it is told after.
    async fn record_version(&self, instance_id: &InstanceId, version_id: String) {
        let recorded = self
            .instance_storage
            .update(
                instance_id,
                Box::new(move |instance| {
                    let Some(pack_info) = instance
                        .pack_info
                        .as_mut()
                        .filter(|pack_info| pack_info.version_id != version_id)
                    else {
                        return Ok(false);
                    };
                    pack_info.version_id = version_id;
                    Ok(true)
                }),
            )
            .await;
        if let Err(err) = recorded {
            tracing::warn!("Could not record the pack version of \"{instance_id}\": {err}");
        }
    }
}
