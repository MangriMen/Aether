use std::sync::Arc;

use async_trait::async_trait;
use chrono::Utc;
use log::info;

use crate::features::{
    events::ProgressBarId,
    instance::{
        Instance, InstanceError, InstanceGame, InstanceId, InstanceInstallService, InstanceStorage,
        InstanceStorageExt, app::ports::ChangeInstanceGameUseCasePort,
    },
    minecraft::LoaderVersionService,
};

use super::resolve_loader_version;

/// Moves an existing instance to another game version or loader: what a pack update whose
/// new version runs on another game asks for.
///
/// The new game is written to the instance and installed (the client and the loader) as for a
/// new instance. If installing fails, the instance keeps the new game: whoever delivers the pack
/// puts the old one back, with all else the delivery changed.
pub struct ChangeInstanceGameUseCase {
    instance_storage: Arc<dyn InstanceStorage>,
    loader_version_service: Arc<dyn LoaderVersionService>,
    instance_install_service: Arc<dyn InstanceInstallService>,
}

impl ChangeInstanceGameUseCase {
    pub fn new(
        instance_storage: Arc<dyn InstanceStorage>,
        loader_version_service: Arc<dyn LoaderVersionService>,
        instance_install_service: Arc<dyn InstanceInstallService>,
    ) -> Self {
        Self {
            instance_storage,
            loader_version_service,
            instance_install_service,
        }
    }

    pub async fn execute(
        &self,
        instance_id: InstanceId,
        game: InstanceGame,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        let instance = self.instance_storage.get(&instance_id).await?;
        let Some(game) = self.resolve_move(&instance, game).await? else {
            return Ok(());
        };

        info!(
            "Moving instance \"{instance_id}\" from minecraft \"{}\" ({:?} {:?}) to \"{}\" ({:?} {:?})",
            instance.game_version,
            instance.loader,
            instance.loader_version,
            game.game_version,
            game.mod_loader,
            game.loader_version
        );

        self.instance_storage
            .upsert_with(&instance_id, move |instance| {
                instance.game_version = game.game_version;
                instance.loader = game.mod_loader;
                instance.loader_version = game.loader_version;
                instance.modified = Utc::now();
                Ok(())
            })
            .await?;

        self.instance_install_service
            .execute_for_pack(instance_id, parent_bar)
            .await
    }

    pub async fn resolve_move(
        &self,
        instance: &Instance,
        game: InstanceGame,
    ) -> Result<Option<InstanceGame>, InstanceError> {
        if game.is_run_by(instance) {
            return Ok(None);
        }
        let loader_version = resolve_loader_version(
            self.loader_version_service.as_ref(),
            &game.game_version,
            game.mod_loader,
            game.loader_version.clone(),
        )
        .await?;

        // A request for `Stable` or `Latest` is the version it resolves to: when that is the one
        // the instance already has, nothing moves.
        let resolved = InstanceGame {
            loader_version,
            ..game
        };
        Ok((!resolved.is_run_by(instance)).then_some(resolved))
    }
}

#[async_trait]
impl ChangeInstanceGameUseCasePort for ChangeInstanceGameUseCase {
    async fn execute(
        &self,
        instance_id: InstanceId,
        game: InstanceGame,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        self.execute(instance_id, game, parent_bar).await
    }

    async fn resolve_move(
        &self,
        instance: &Instance,
        game: InstanceGame,
    ) -> Result<Option<InstanceGame>, InstanceError> {
        self.resolve_move(instance, game).await
    }
}
