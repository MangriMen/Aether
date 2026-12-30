use async_trait::async_trait;
use std::sync::Arc;

use super::{
    content_dependencies::{ContentDependencies, SearchPurpose},
    install_plan_executor::{PlanProgress, is_pack_of},
    install_request::{InstallRequest, origin_of},
};
use crate::features::instance::app::ports::{InstallContentUseCasePort, InstallPlanExecutorPort};
use crate::{
    features::instance::{
        ContentDependencyStatus, ContentId, ContentInstallOutcome, ContentInstallParams,
        ContentProvider, InstallPlan, InstallTarget, InstanceError, InstanceId,
        InstanceInstallStage, InstanceLocks, InstanceStorage, PackStorage, PendingPack, PlanOrigin,
        ResolveTarget, app::extensions::InstanceStorageExt,
    },
    shared::capability::CapabilityRegistry,
};

pub struct InstallContentUseCase {
    pack_storage: Arc<dyn PackStorage>,
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    instance_storage: Arc<dyn InstanceStorage>,
    plan_executor: Arc<dyn InstallPlanExecutorPort>,
    dependencies: Arc<ContentDependencies>,
    instance_locks: Arc<InstanceLocks>,
}

/// What a run does besides applying the plan it is given.
struct RunOptions {
    /// The pack the run brings to its instance.
    delivers: Option<PendingPack>,
    skip_dependencies: bool,
}

impl InstallContentUseCase {
    pub fn new(
        pack_storage: Arc<dyn PackStorage>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        instance_storage: Arc<dyn InstanceStorage>,
        plan_executor: Arc<dyn InstallPlanExecutorPort>,
        dependencies: Arc<ContentDependencies>,
        instance_locks: Arc<InstanceLocks>,
    ) -> Self {
        Self {
            pack_storage,
            provider_registry,
            instance_storage,
            plan_executor,
            dependencies,
            instance_locks,
        }
    }

    /// Content installed into an existing instance is installed under the instance's lock
    /// ([`InstanceLocks`]): after any plan already running there, and never while the instance
    /// is being launched. A modpack makes an instance of its own.
    ///
    /// The dependencies the instance lacks are installed by the same plan, unless the caller
    /// skips them: one bar, and one rollback for all.
    pub async fn execute(
        &self,
        install_params: ContentInstallParams,
    ) -> Result<ContentInstallOutcome, InstanceError> {
        let _lock = match &install_params {
            ContentInstallParams::Atomic(params) => {
                Some(self.instance_locks.lock(&params.instance_id).await)
            }
            ContentInstallParams::Modpack(_) => None,
        };

        let InstallRequest {
            provider,
            params,
            content_id,
        } = InstallRequest::of(
            &install_params,
            self.provider_registry.as_ref(),
            self.pack_storage.as_ref(),
        )
        .await?;
        let requested = params.target.clone();
        let options = match install_params {
            ContentInstallParams::Modpack(params) => RunOptions {
                delivers: Some(PendingPack {
                    version: params.base.content_version,
                }),
                skip_dependencies: true,
            },
            ContentInstallParams::Atomic(params) => RunOptions {
                delivers: None,
                skip_dependencies: params.skip_dependencies,
            },
        };

        // Started before the plan is resolved: a pack's archive is downloaded then.
        let progress = self.plan_executor.begin(&requested, &content_id).await;
        let result = async {
            let plan = progress.resolve_plan(provider.as_ref(), params).await?;
            self.execute_plan(
                provider.as_ref(),
                plan,
                &requested,
                &content_id,
                options,
                &progress,
            )
            .await
        }
        .await;
        progress.end(&result).await;
        result
    }

    async fn execute_plan(
        &self,
        provider: &dyn ContentProvider,
        mut plan: InstallPlan,
        requested: &ResolveTarget,
        content_id: &ContentId,
        options: RunOptions,
        progress: &PlanProgress,
    ) -> Result<ContentInstallOutcome, InstanceError> {
        let origin = origin_of(provider, &plan, requested, content_id)?;

        // Before the dependencies join it: the file asked for is the only one of the plan.
        let installed_as = match (&plan.target, plan.files.as_slice()) {
            (InstallTarget::Existing { .. }, [file]) => Some(file.content_type),
            _ => None,
        };

        let mut outcome = ContentInstallOutcome {
            installed_as,
            ..ContentInstallOutcome::default()
        };
        if !options.skip_dependencies {
            let mut resolved = progress
                .unless_cancelled(self.dependencies.of_plan(
                    provider,
                    &plan,
                    &origin,
                    content_id,
                    SearchPurpose::Install,
                ))
                .await?;
            // The files are written in the order of the plan: a run killed halfway does not leave
            // the mod asked for without what it needs.
            resolved.files.append(&mut plan.files);
            plan.files = resolved.files;
            for dependency in resolved.dependencies {
                match dependency.status {
                    ContentDependencyStatus::Missing => {
                        outcome.missing_dependencies.push(dependency);
                    }
                    ContentDependencyStatus::Disabled => {
                        outcome.disabled_dependencies.push(dependency);
                    }
                    ContentDependencyStatus::Install
                    | ContentDependencyStatus::Installed
                    | ContentDependencyStatus::OtherVersion
                    | ContentDependencyStatus::Incompatible => {}
                }
            }
        }

        let instance_id = self
            .plan_executor
            .execute_in(plan, origin.clone(), options.delivers, progress)
            .await?;

        self.finish_pack_install(&instance_id, &origin).await?;
        Ok(outcome)
    }

    /// A pack's instance stays `PackInstalling` until a plan of that very pack has run through:
    /// then it is ready. A plan of anything else leaves the stage alone.
    async fn finish_pack_install(
        &self,
        instance_id: &InstanceId,
        origin: &PlanOrigin,
    ) -> Result<(), InstanceError> {
        let instance = self.instance_storage.get(instance_id).await?;
        if instance.install_stage != InstanceInstallStage::PackInstalling
            || !is_pack_of(&instance, origin)
        {
            return Ok(());
        }

        self.instance_storage
            .upsert_with(instance_id, |instance| {
                instance.mark_installed();
                Ok(())
            })
            .await?;

        Ok(())
    }
}

#[async_trait]
impl InstallContentUseCasePort for InstallContentUseCase {
    async fn execute(
        &self,
        install_params: ContentInstallParams,
    ) -> Result<ContentInstallOutcome, InstanceError> {
        self.execute(install_params).await
    }
}
