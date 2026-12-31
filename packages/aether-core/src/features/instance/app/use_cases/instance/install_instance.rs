use std::sync::Arc;

use async_trait::async_trait;
use tokio_util::sync::CancellationToken;

use crate::features::instance::app::ensure_not_running;
use crate::features::{
    events::{ProgressBarId, ProgressEventType, ProgressService, ProgressServiceExt},
    instance::{
        InstallCancellations, Instance, InstanceError, InstanceId, InstanceInstallService,
        InstanceInstallStage, InstanceLockGuard, InstanceLocks, InstanceStorage,
        InstanceStorageExt, PendingPack, app::RegisteredInstall,
    },
    minecraft::{
        InstallMinecraftParams, LoaderVersionId, LoaderVersionPreference, LoaderVersionService,
        MinecraftInstallService, ModLoader,
    },
    process::RunningGameService,
    settings::LocationInfo,
};

pub struct InstallInstanceUseCase {
    instance_storage: Arc<dyn InstanceStorage>,
    loader_version_service: Arc<dyn LoaderVersionService>,
    install_minecraft_service: Arc<dyn MinecraftInstallService>,
    progress_service: Arc<dyn ProgressService>,
    location_info: Arc<LocationInfo>,
    instance_locks: Arc<InstanceLocks>,
    running_games: Arc<dyn RunningGameService>,
    cancellations: Arc<InstallCancellations>,
}

/// The instance as an install of its game alone found it.
struct Before {
    stage: InstanceInstallStage,
    pending_pack: Option<PendingPack>,
}

impl InstallInstanceUseCase {
    pub fn new(
        instance_storage: Arc<dyn InstanceStorage>,
        loader_version_service: Arc<dyn LoaderVersionService>,
        install_minecraft_service: Arc<dyn MinecraftInstallService>,
        progress_service: Arc<dyn ProgressService>,
        location_info: Arc<LocationInfo>,
        instance_locks: Arc<InstanceLocks>,
        running_games: Arc<dyn RunningGameService>,
    ) -> Self {
        Self {
            instance_storage,
            loader_version_service,
            install_minecraft_service,
            progress_service,
            location_info,
            instance_locks,
            running_games,
            cancellations: Arc::default(),
        }
    }

    /// Install under a registry shared with whoever removes instances, which calls off the
    /// install of the instance it removes.
    #[must_use]
    pub fn with_cancellations(mut self, cancellations: Arc<InstallCancellations>) -> Self {
        self.cancellations = cancellations;
        self
    }

    /// Write that the game alone is being installed, and tell what the instance was before.
    async fn begin(
        &self,
        instance_id: &InstanceId,
        force: bool,
    ) -> Result<(Instance, Before), InstanceError> {
        let mut stage = InstanceInstallStage::NotInstalled;
        let instance = self
            .instance_storage
            .update(
                instance_id,
                Box::new(|instance| {
                    // Not to take the stage from the delivery, which settles it itself.
                    if instance.install_stage == InstanceInstallStage::PackInstalling {
                        return Err(InstanceError::InstanceStillInstalling {
                            instance_id: instance.id().to_string(),
                        });
                    }
                    // A repair puts the game back as it was, and would pass for the whole pack.
                    if force && instance.pending_pack.is_some() {
                        return Err(InstanceError::PackNotDelivered {
                            instance_id: instance.id().to_string(),
                        });
                    }
                    stage = instance.install_stage;
                    instance.install_stage = InstanceInstallStage::Installing;
                    Ok(true)
                }),
            )
            .await?;
        let pending_pack = instance.pending_pack.clone();
        Ok((
            instance,
            Before {
                stage,
                pending_pack,
            },
        ))
    }

    /// The loader version an instance is installed with. An instance that still holds `Stable`
    /// or `Latest` gets the version they resolve to now, stored as exact, so a later reinstall
    /// does not move to a newer one. A loader that cannot be resolved is left as it is: the
    /// install reports why.
    async fn pin_loader_version(&self, instance: &mut Instance) {
        if instance.loader == ModLoader::Vanilla {
            return;
        }
        let Some(preference) = instance.loader_version.clone() else {
            return;
        };
        if matches!(preference, LoaderVersionPreference::Exact(_)) {
            return;
        }

        let resolved = match self
            .loader_version_service
            .resolve_for_keeps(&instance.game_version, &instance.loader, Some(&preference))
            .await
        {
            Ok(Some(resolved)) => resolved,
            Ok(None) => return,
            Err(err) => {
                tracing::warn!(error = %err, "Could not resolve the loader version to pin");
                return;
            }
        };
        let id = match LoaderVersionId::try_from(resolved.id) {
            Ok(id) => id,
            Err(err) => {
                tracing::warn!(error = %err, "The resolved loader version is not a valid id");
                return;
            }
        };
        let exact = LoaderVersionPreference::Exact(id);

        let stored = exact.clone();
        let game_version = instance.game_version.clone();
        let loader = instance.loader;
        match self
            .instance_storage
            .upsert_with(instance.id(), move |it| {
                // Only for the game it was resolved for: an edit that landed meanwhile wins.
                if it.game_version == game_version
                    && it.loader == loader
                    && it.loader_version == Some(preference)
                {
                    it.loader_version = Some(stored);
                }
                Ok(())
            })
            .await
        {
            Ok(()) => instance.loader_version = Some(exact),
            Err(err) => tracing::warn!(error = %err, "Could not store the pinned loader version"),
        }
    }

    /// Write the stage the install of the game alone ended in. What the install ended in comes
    /// first; a stage that could not be written is logged.
    async fn settle_stage(
        &self,
        instance_id: &InstanceId,
        result: Result<(), InstanceError>,
        before: Before,
    ) -> Result<(), InstanceError> {
        let installed = result.is_ok();
        let settled = self
            .instance_storage
            .upsert_with(instance_id, move |instance| {
                // The delivery of a pack began once another install had ended: the stage and the
                // pack are its own to settle.
                if instance.install_stage == InstanceInstallStage::PackInstalling
                    || instance.pending_pack != before.pending_pack
                {
                    return Ok(());
                }
                if installed {
                    // A pack left pending by an install cut short is done without.
                    instance.mark_installed();
                } else {
                    // `Installing` was written before the attempt, so a failed reinstall of a
                    // working instance must restore `Installed`.
                    instance.install_stage = match before.stage {
                        InstanceInstallStage::Installed => InstanceInstallStage::Installed,
                        _ => InstanceInstallStage::NotInstalled,
                    };
                }
                Ok(())
            })
            .await;
        match (result, settled) {
            (Ok(()), Err(err)) => Err(err),
            (result, Err(err)) => {
                tracing::warn!(error = %err, "Could not settle the install stage of \"{instance_id}\"");
                result
            }
            (result, Ok(())) => result,
        }
    }

    /// A forced install, which only a repair asks for, rewrites files a running game has open,
    /// so it is refused while there is one. Taking the lock waits out a launch, which holds it
    /// until its game is started. Only for callers that do not hold the lock already.
    async fn lock_for_repair(
        &self,
        instance_id: &InstanceId,
    ) -> Result<InstanceLockGuard, InstanceError> {
        let lock = self.instance_locks.lock(instance_id).await;
        ensure_not_running(self.running_games.as_ref(), instance_id).await?;
        Ok(lock)
    }

    pub async fn execute(
        &self,
        instance_id: InstanceId,
        force: bool,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        // From the start: a removal that comes while the loader version is still resolved
        // calls this install off too.
        let removal = self.cancellations.register(&instance_id);
        // Held for the whole repair: an update or another repair queued behind it would
        // otherwise start over it and write the stage that lets the instance be launched.
        let _repair_lock = if force {
            Some(self.lock_for_repair(&instance_id).await?)
        } else {
            None
        };
        let (instance, before) = self.begin(&instance_id, force).await?;
        self.install(instance, Some(before), force, parent_bar, removal)
            .await
    }

    /// See [`InstanceInstallService::execute_for_pack`].
    pub async fn execute_for_pack(
        &self,
        instance_id: InstanceId,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        let removal = self.cancellations.register(&instance_id);
        let instance = self.instance_storage.get(&instance_id).await?;
        self.install(instance, None, false, parent_bar, removal)
            .await
    }

    /// Install the game of `instance`. What the instance was `before` settles its stage in the
    /// end; without it the stage is not touched.
    async fn install(
        &self,
        mut instance: Instance,
        before: Option<Before>,
        force: bool,
        parent_bar: Option<&ProgressBarId>,
        removal: RegisteredInstall,
    ) -> Result<(), InstanceError> {
        let instance_id = instance.id().clone();
        self.pin_loader_version(&mut instance).await;

        let install_dir = self.location_info.instance_dir(&instance_id);

        // Under the bar of a pack being installed into the instance, if any. The shared
        // downloads the game waits on are mirrored under this one.
        let event_type = ProgressEventType::MinecraftDownload {
            instance_id: instance_id.clone(),
            instance_name: instance.name().to_string(),
        };
        // A bar of its own can be called off by the user; under a pack's bar the pack's is the
        // one that is, and its install of the game ends in a point of no return of its own.
        let (loading_bar, cancel) = match parent_bar {
            Some(parent) => (
                self.progress_service
                    .init_child_progress_safe(
                        parent.id,
                        event_type,
                        100.0,
                        "Downloading Minecraft".to_string(),
                    )
                    .await,
                CancellationToken::new(),
            ),
            None => {
                self.progress_service
                    .init_cancellable_progress_safe(
                        event_type,
                        100.0,
                        "Downloading Minecraft".to_string(),
                    )
                    .await
            }
        };

        tracing::info!(
            "Installing instance: \"{}\" (minecraft: \"{}\", modloader: \"{:?}\" \"{:?}\")",
            instance.name(),
            instance.game_version,
            instance.loader,
            instance.loader_version
        );

        let params = InstallMinecraftParams {
            game_version: instance.game_version.clone(),
            loader: instance.loader,
            loader_version: instance.loader_version.clone(),
            install_dir,
            java_path: instance.java_path_override(),
        };
        // Dropped halfway on a call-off: what is downloaded stays, the files are written whole
        // and the next install takes up where this one stopped. Called off by the button of the
        // bar, or by the removal of the instance.
        let result = tokio::select! {
            () = cancel.cancelled() => Err(InstanceError::Cancelled),
            () = removal.token.cancelled() => Err(InstanceError::Cancelled),
            result = self.install_minecraft_service.execute(params, loading_bar.as_ref(), force) => {
                result.map_err(InstanceError::from)
            }
        };

        if let Some(bar) = loading_bar.as_ref().filter(|_| result.is_ok()) {
            // Done: too late to call it off.
            self.progress_service.close_cancellation_safe(bar).await;
        }

        if result.is_ok() {
            tracing::info!(
                "Installed instance: \"{}\" (minecraft: \"{}\", modloader: \"{:?}\" \"{:?}\")",
                instance.name(),
                instance.game_version,
                instance.loader,
                instance.loader_version
            );
        }
        let result = match before {
            Some(before) => self.settle_stage(&instance_id, result, before).await,
            None => result,
        };
        drop(removal);

        if let Some(loading_bar) = loading_bar {
            match &result {
                Ok(()) => {
                    self.progress_service
                        .emit_progress_safe(
                            &loading_bar,
                            1.000_000_000_01,
                            Some("Finished installing"),
                        )
                        .await;
                }
                Err(InstanceError::Cancelled) => loading_bar.cancel().await,
                Err(err) => loading_bar.fail(err.clone()).await,
            }
        }

        result
    }
}

#[async_trait]
impl InstanceInstallService for InstallInstanceUseCase {
    async fn execute(
        &self,
        instance_id: InstanceId,
        force: bool,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        self.execute(instance_id, force, parent_bar).await
    }

    async fn execute_for_pack(
        &self,
        instance_id: InstanceId,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        self.execute_for_pack(instance_id, parent_bar).await
    }
}
