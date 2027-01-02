use std::{sync::Arc, time::Instant};

use async_trait::async_trait;

use super::super::content_provider::PlanProgress;
use super::check_pack_update::next_pack_version;
use crate::features::instance::app::ensure_not_running;
use crate::features::instance::app::ports::{
    InstallPlanExecutorPort, InstanceInstallService, ListPackFilesUseCasePort,
    UpdateInstanceUseCasePort,
};
use crate::features::process::RunningGameService;
use crate::{
    features::{
        instance::{
            ApplyPackReport, ContentProvider, ContentProviderRejection, ContentVersionId,
            DeliveredFileStorage, Instance, InstanceError, InstanceGame, InstanceId,
            InstanceInstallStage, InstanceLockGuard, InstanceLocks, InstanceStorage,
            InstanceStorageExt, OptionalFilesChoice, PackCopyService, PackCopySide, PackInfo,
            PendingPack, PlanOrigin, ResolveInstallPlanParams, ResolveTarget, Updater,
            UpdaterFailure,
        },
        minecraft::ModLoader,
        plugins::UserAction,
    },
    shared::capability::CapabilityRegistry,
};

/// Updates the pack an instance was installed from. Only for the user to ask for: it is a
/// `UserAction`.
///
/// A pack whose provider resolves install plans is updated by running the plan of its next
/// version through the executor, like any other content; a pack of a plugin that deploys it
/// itself (packwiz) goes through that plugin's [`Updater`].
///
/// The whole update runs under the instance's lock ([`InstanceLocks`]): another plan waits for
/// it, and the instance is not launched halfway through. It is refused while the game runs.
///
/// An instance that was not installed, its pack still [pending](PendingPack) or not, gets its
/// game installed after the pack: the plan installs one only when it moves the instance to it.
pub struct UpdateInstanceUseCase {
    instance_storage: Arc<dyn InstanceStorage>,
    updaters_registry: Arc<dyn CapabilityRegistry<Arc<dyn Updater>>>,
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    plan_executor: Arc<dyn InstallPlanExecutorPort>,
    install_service: Arc<dyn InstanceInstallService>,
    instance_locks: Arc<InstanceLocks>,
    running_games: Arc<dyn RunningGameService>,
    delivered_files: Arc<dyn DeliveredFileStorage>,
    pack_copies: Arc<dyn PackCopyService>,
    list_pack_files: Arc<dyn ListPackFilesUseCasePort>,
    pack_report: Arc<ApplyPackReport>,
}

/// How an update went through.
enum Updated {
    /// By a plan.
    Plan {
        /// The version it installed, when the provider named it.
        version_id: Option<ContentVersionId>,
        /// How many files it left the user a choice in.
        files_to_choose: usize,
    },
    /// By the plugin's updater. What it told of the pack is applied already.
    Updater,
}

/// How an update failed.
struct Failed {
    error: InstanceError,
    /// Whether the instance is as it was before the update. A plugin's updater answers for its
    /// own: it says when what it left is not to be played.
    put_back: bool,
}

impl From<InstanceError> for Failed {
    fn from(error: InstanceError) -> Self {
        Self {
            error,
            put_back: true,
        }
    }
}

impl From<UpdaterFailure> for Failed {
    fn from(failure: UpdaterFailure) -> Self {
        Self {
            error: failure.error,
            put_back: !failure.files_changed,
        }
    }
}

impl UpdateInstanceUseCase {
    #[expect(
        clippy::too_many_arguments,
        reason = "one collaborator per argument, wired once in the DI container"
    )]
    pub fn new(
        instance_storage: Arc<dyn InstanceStorage>,
        updaters_registry: Arc<dyn CapabilityRegistry<Arc<dyn Updater>>>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        plan_executor: Arc<dyn InstallPlanExecutorPort>,
        install_service: Arc<dyn InstanceInstallService>,
        instance_locks: Arc<InstanceLocks>,
        running_games: Arc<dyn RunningGameService>,
        delivered_files: Arc<dyn DeliveredFileStorage>,
        pack_copies: Arc<dyn PackCopyService>,
        list_pack_files: Arc<dyn ListPackFilesUseCasePort>,
        pack_report: Arc<ApplyPackReport>,
    ) -> Self {
        Self {
            instance_storage,
            updaters_registry,
            provider_registry,
            plan_executor,
            install_service,
            instance_locks,
            running_games,
            delivered_files,
            pack_copies,
            list_pack_files,
            pack_report,
        }
    }

    /// How many files the user has a choice in after an update that went on with one cut short:
    /// which copies that one kept is not known any more, so all there are count. `by_this_run`
    /// when they cannot be listed.
    async fn files_to_choose_after_resume(
        &self,
        instance_id: &InstanceId,
        by_this_run: usize,
    ) -> usize {
        match self.list_pack_files.execute(instance_id.clone()).await {
            Ok(files) => files.len(),
            Err(err) => {
                tracing::warn!(
                    "Could not list the files of the pack of \"{instance_id}\" to choose: {err}"
                );
                by_this_run
            }
        }
    }

    /// Hands the instance `lock` is of to the plugin that deploys its pack, and lends it the
    /// lock: it may enable and disable content on the way. The instance is moved to the game the
    /// plugin says the pack needs.
    async fn update_by_plugin(
        &self,
        lock: &InstanceLockGuard,
        instance: &Instance,
        pack_info: &PackInfo,
        optional_files: Option<OptionalFilesChoice>,
    ) -> Result<(), Failed> {
        let instance_id = lock.instance_id();
        let updater = self
            .updaters_registry
            .find_by_plugin_and_capability_id(
                &pack_info.provider_id.plugin_id,
                &pack_info.provider_id.capability_id,
            )
            .await
            .map_err(|_| InstanceError::UpdaterNotFound {
                modpack_id: pack_info.modpack_id.to_string(),
            })?;

        // From the start: when the plugin begins to change files is not known here, nor is the
        // version it brings.
        self.instance_storage
            .upsert_with(instance_id, |instance| {
                instance.pending_pack = Some(PendingPack { version: None });
                Ok(())
            })
            .await?;
        // Which files the plugin writes is not known either: what a plan remembered of them
        // would make them look edited by the user.
        self.delivered_files.forget_delivered(instance_id).await?;
        let report = updater
            .capability
            .update(lock, InstanceGame::of(instance), optional_files)
            .await?;

        // Of the version before, but the pack is updated already: one left is only a choice more.
        if let Err(err) = self
            .pack_copies
            .remove_copies(instance_id, PackCopySide::Pack)
            .await
        {
            tracing::warn!(
                "Could not remove the old copies of the pack of \"{instance_id}\": {err}"
            );
        }
        // The mods are for the new game already: the instance is not to be played without it.
        self.pack_report
            .in_update(instance_id, report)
            .await
            .map_err(|error| Failed {
                error,
                put_back: false,
            })
    }

    async fn update(
        &self,
        lock: &InstanceLockGuard,
        instance: &Instance,
        pack_info: &PackInfo,
        version: Option<ContentVersionId>,
        optional_files: Option<OptionalFilesChoice>,
    ) -> Result<Updated, Failed> {
        let provider = self
            .provider_registry
            .find_by_plugin_and_capability_id(
                &pack_info.provider_id.plugin_id,
                &pack_info.provider_id.capability_id,
            )
            .await;
        let Ok(provider) = provider else {
            self.update_by_plugin(lock, instance, pack_info, optional_files)
                .await?;
            return Ok(Updated::Updater);
        };
        let provider = provider.capability;

        // Asked first, so the plan is of the very version the pack info will name afterwards.
        let version_id = match version {
            Some(version) => Some(version),
            None => next_pack_version(provider.as_ref(), pack_info)
                .await?
                .and_then(|metadata| metadata.version_id),
        };

        let requested = ResolveTarget::Existing {
            instance_id: instance.id().clone(),
            game_version: instance.game_version.clone(),
            loader: (instance.loader != ModLoader::Vanilla).then_some(instance.loader),
        };
        // Started before the plan is resolved: the pack's archive is downloaded then.
        let progress = self
            .plan_executor
            .begin(&requested, &pack_info.modpack_id, None)
            .await;
        let result = self
            .update_by_plan(
                lock,
                instance,
                pack_info,
                provider.as_ref(),
                version_id,
                requested,
                optional_files,
                &progress,
            )
            .await;
        progress.end(&result).await;
        result.map_err(|error| Failed {
            error,
            put_back: progress.put_back(),
        })
    }

    #[expect(
        clippy::too_many_arguments,
        reason = "one caller, which has each of them at hand"
    )]
    async fn update_by_plan(
        &self,
        lock: &InstanceLockGuard,
        instance: &Instance,
        pack_info: &PackInfo,
        provider: &dyn ContentProvider,
        version_id: Option<ContentVersionId>,
        requested: ResolveTarget,
        optional_files: Option<OptionalFilesChoice>,
        progress: &PlanProgress,
    ) -> Result<Updated, InstanceError> {
        let plan = match progress
            .resolve_plan(
                provider,
                ResolveInstallPlanParams {
                    content_id: pack_info.modpack_id.clone(),
                    version: version_id.clone(),
                    installed_version: pack_info.provider_version(),
                    content_type: None,
                    target: requested.clone(),
                },
            )
            .await
        {
            Ok(plan) => plan,
            // A plugin that deploys its packs itself has no plans to give.
            Err(InstanceError::UnsupportedOperation {
                operation: "resolve_install_plan",
                ..
            }) => {
                progress.hand_over_to_plugin().await;
                return match self
                    .update_by_plugin(lock, instance, pack_info, optional_files)
                    .await
                {
                    Ok(()) => Ok(Updated::Updater),
                    Err(failed) => {
                        if !failed.put_back {
                            progress.leave_changed();
                        }
                        Err(failed.error)
                    }
                };
            }
            Err(err) => return Err(err),
        };

        // A built-in provider is not behind the plugin proxy that checks this.
        if !requested.is_answered_by(&plan.target) {
            return Err(InstanceError::ContentProviderError {
                reason: ContentProviderRejection::WrongTarget {
                    provider_id: provider.provider_id(),
                },
            });
        }

        let origin = PlanOrigin {
            provider_id: pack_info.provider_id.clone(),
            content_id: pack_info.modpack_id.clone(),
        };
        self.plan_executor
            .execute_in(
                plan,
                origin,
                Some(PendingPack {
                    version: version_id.clone(),
                }),
                progress,
            )
            .await?;
        Ok(Updated::Plan {
            version_id,
            files_to_choose: progress.files_to_choose(),
        })
    }
}

#[async_trait]
impl UpdateInstanceUseCasePort for UpdateInstanceUseCase {
    async fn execute(
        &self,
        instance_id: InstanceId,
        version: Option<ContentVersionId>,
        optional_files: Option<OptionalFilesChoice>,
    ) -> Result<usize, InstanceError> {
        // Before the wait for the lock: what the user answers during it, they answer to this too.
        let asked_at = Instant::now();
        // Taken before the instance is read: a plan that ran meanwhile changes its stage.
        let lock = self.instance_locks.lock(&instance_id).await;
        // Under the lock, so that a launch waited for is seen as the game it started.
        ensure_not_running(self.running_games.as_ref(), &instance_id).await?;
        let instance = self.instance_storage.get(&instance_id).await?;

        let pack_info = instance
            .pack_info
            .clone()
            .ok_or(InstanceError::PackInfoNotFound)?;

        let mut original_stage = instance.install_stage;
        let mut original_pending = None;
        self.instance_storage
            .upsert_with(&instance_id, |instance| {
                // The install of the game takes no lock, and would settle the stage of this
                // update. A stage left by a crash is reset at startup.
                if matches!(
                    instance.install_stage,
                    InstanceInstallStage::Installing | InstanceInstallStage::PackInstalling
                ) {
                    return Err(InstanceError::InstanceStillInstalling {
                        instance_id: instance.id().to_string(),
                    });
                }
                original_stage = instance.install_stage;
                original_pending.clone_from(&instance.pending_pack);
                // An update cut short before it changed anything is told by nothing pending, and
                // leaves the instance installed: one that was not has to say so from the start.
                if original_stage != InstanceInstallStage::Installed {
                    instance
                        .pending_pack
                        .get_or_insert_with(|| PendingPack::of(&pack_info, version.clone()));
                }
                instance.install_stage = InstanceInstallStage::PackInstalling;
                Ok(())
            })
            .await?;

        // A delivery cut short is gone on with, not swapped for a newer version.
        let version = version.or_else(|| original_pending.as_ref()?.version.clone());
        let is_resumed = original_pending.is_some();

        // Installing a new game on the way keeps the instance `PackInstalling`: the stage is
        // settled here, once the whole update is in or has failed.
        let result = UserAction::new(
            pack_info.provider_id.plugin_id.clone(),
            asked_at,
            Some(instance_id.clone()),
        )
        .run(self.update(&lock, &instance, &pack_info, version, optional_files))
        .await;
        let had_game = original_stage == InstanceInstallStage::Installed;

        self.instance_storage
            .upsert_with(&instance_id, |instance| {
                match &result {
                    Ok(updated) => {
                        if had_game {
                            instance.mark_installed();
                        } else {
                            // The pack is in, only the game is left: calling its install off, or
                            // a failure of it, does not cost the pack. Said to be installing
                            // already, or it would show as not installed until that begins.
                            instance.pending_pack = None;
                            instance.install_stage = InstanceInstallStage::Installing;
                        }
                        if let Updated::Plan {
                            version_id: Some(version_id),
                            ..
                        } = updated
                            && let Some(current) = instance.pack_info.as_mut()
                            && current.modpack_id == pack_info.modpack_id
                        {
                            current.version_id = version_id.to_string();
                        }
                    }
                    Err(failed) if failed.put_back => {
                        instance.install_stage = original_stage;
                        instance.pending_pack = original_pending;
                    }
                    // Changed halfway: the pack stays pending, in the version the plan was of.
                    Err(_) => instance.install_stage = InstanceInstallStage::NotInstalled,
                }
                Ok(())
            })
            .await?;

        if let Ok(Updated::Plan {
            version_id: None, ..
        }) = &result
        {
            tracing::warn!(
                "Pack \"{}\" of \"{instance_id}\" updated, but its provider did not name the \
                 version: the instance still records \"{}\"",
                pack_info.modpack_id,
                pack_info.version_id
            );
        }

        let files_to_choose = match result.map_err(|failed| failed.error)? {
            Updated::Plan {
                files_to_choose, ..
            } if is_resumed => {
                self.files_to_choose_after_resume(&instance_id, files_to_choose)
                    .await
            }
            Updated::Plan {
                files_to_choose, ..
            } => files_to_choose,
            Updated::Updater => 0,
        };
        if !had_game {
            // Not forced: a forced install takes the lock held here. Under a bar of its own: the
            // plan's has ended.
            self.install_service
                .execute(instance_id, false, None)
                .await?;
        }
        Ok(files_to_choose)
    }
}
