use std::sync::Arc;

use async_trait::async_trait;

use super::super::content_provider::PlanProgress;
use super::check_pack_update::next_pack_version;
use crate::features::instance::app::ports::{InstallPlanExecutorPort, UpdateInstanceUseCasePort};
use crate::features::instance::app::{
    ensure_not_running,
    pending_pack::{mark_pack_pending, restore_pending_pack},
};
use crate::features::process::RunningGameService;
use crate::{
    features::{
        instance::{
            ContentProvider, ContentProviderRejection, ContentVersionId, Instance, InstanceError,
            InstanceId, InstanceInstallStage, InstanceLocks, InstanceStorage, InstanceStorageExt,
            PackInfo, PendingPack, PlanOrigin, ResolveInstallPlanParams, ResolveTarget, Updater,
        },
        minecraft::ModLoader,
    },
    shared::capability::CapabilityRegistry,
};

/// Updates the pack an instance was installed from.
///
/// A pack whose provider resolves install plans is updated by running the plan of its next
/// version through the executor, like any other content; a pack of a plugin that deploys it
/// itself (packwiz) goes through that plugin's [`Updater`].
///
/// The whole update runs under the instance's lock ([`InstanceLocks`]): another plan waits for
/// it, and the instance is not launched halfway through. It is refused while the game runs.
pub struct UpdateInstanceUseCase {
    instance_storage: Arc<dyn InstanceStorage>,
    updaters_registry: Arc<dyn CapabilityRegistry<Arc<dyn Updater>>>,
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    plan_executor: Arc<dyn InstallPlanExecutorPort>,
    instance_locks: Arc<InstanceLocks>,
    running_games: Arc<dyn RunningGameService>,
}

/// How an update went through.
enum Updated {
    /// By a plan; the version it installed, when the provider named it.
    Plan {
        version_id: Option<ContentVersionId>,
    },
    /// By the plugin's updater, which keeps the pack info itself.
    Updater,
}

impl UpdateInstanceUseCase {
    pub fn new(
        instance_storage: Arc<dyn InstanceStorage>,
        updaters_registry: Arc<dyn CapabilityRegistry<Arc<dyn Updater>>>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        plan_executor: Arc<dyn InstallPlanExecutorPort>,
        instance_locks: Arc<InstanceLocks>,
        running_games: Arc<dyn RunningGameService>,
    ) -> Self {
        Self {
            instance_storage,
            updaters_registry,
            provider_registry,
            plan_executor,
            instance_locks,
            running_games,
        }
    }

    pub async fn update_by_plugin(
        &self,
        instance_id: &InstanceId,
        pack_info: &PackInfo,
    ) -> Result<(), InstanceError> {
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
        let storage = self.instance_storage.as_ref();
        let pending_before =
            mark_pack_pending(storage, instance_id, PendingPack { version: None }).await?;
        let result = updater.capability.update(instance_id).await;
        if result.is_err() {
            restore_pending_pack(storage, instance_id, pending_before).await;
        }
        result
    }

    async fn update(
        &self,
        instance: &Instance,
        pack_info: &PackInfo,
        version: Option<ContentVersionId>,
    ) -> Result<Updated, InstanceError> {
        let provider = self
            .provider_registry
            .find_by_plugin_and_capability_id(
                &pack_info.provider_id.plugin_id,
                &pack_info.provider_id.capability_id,
            )
            .await;
        let Ok(provider) = provider else {
            self.update_by_plugin(instance.id(), pack_info).await?;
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
            .begin(&requested, &pack_info.modpack_id)
            .await;
        let result = self
            .update_by_plan(
                instance,
                pack_info,
                provider.as_ref(),
                version_id,
                requested,
                &progress,
            )
            .await;
        progress.end(&result).await;
        result
    }

    async fn update_by_plan(
        &self,
        instance: &Instance,
        pack_info: &PackInfo,
        provider: &dyn ContentProvider,
        version_id: Option<ContentVersionId>,
        requested: ResolveTarget,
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
                self.update_by_plugin(instance.id(), pack_info).await?;
                return Ok(Updated::Updater);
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
        Ok(Updated::Plan { version_id })
    }
}

#[async_trait]
impl UpdateInstanceUseCasePort for UpdateInstanceUseCase {
    async fn execute(
        &self,
        instance_id: InstanceId,
        version: Option<ContentVersionId>,
    ) -> Result<(), InstanceError> {
        // Taken before the instance is read: a plan that ran meanwhile changes its stage.
        let _lock = self.instance_locks.lock(&instance_id).await;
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
                    instance.pending_pack.get_or_insert_with(|| PendingPack {
                        version: version.clone().or_else(|| pack_info.provider_version()),
                    });
                }
                instance.install_stage = InstanceInstallStage::PackInstalling;
                Ok(())
            })
            .await?;

        // Installing a new game on the way keeps the instance `PackInstalling`: the stage is
        // settled here, once the whole update is in or has failed.
        let result = self.update(&instance, &pack_info, version).await;

        self.instance_storage
            .upsert_with(&instance_id, |instance| {
                match &result {
                    Ok(updated) => {
                        instance.mark_installed();
                        if let Updated::Plan {
                            version_id: Some(version_id),
                        } = updated
                            && let Some(current) = instance.pack_info.as_mut()
                            && current.modpack_id == pack_info.modpack_id
                        {
                            current.version_id = version_id.to_string();
                        }
                    }
                    // A failed plan has put the instance back as it was (`InstallPlanExecutor`);
                    // a plugin's updater answers for its own. The pack is still pending only when
                    // the plan could not.
                    Err(_) if original_stage == InstanceInstallStage::Installed => {
                        instance.install_stage = if instance.pending_pack.is_some() {
                            InstanceInstallStage::NotInstalled
                        } else {
                            InstanceInstallStage::Installed
                        };
                    }
                    Err(_) => {
                        instance.install_stage = original_stage;
                        instance.pending_pack = original_pending;
                    }
                }
                Ok(())
            })
            .await?;

        if let Ok(Updated::Plan { version_id: None }) = &result {
            tracing::warn!(
                "Pack \"{}\" of \"{instance_id}\" updated, but its provider did not name the \
                 version: the instance still records \"{}\"",
                pack_info.modpack_id,
                pack_info.version_id
            );
        }

        result.map(|_| ())
    }
}
