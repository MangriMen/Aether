use async_trait::async_trait;
use std::{collections::HashSet, sync::Arc};

use super::{
    content_dependencies::{ContentDependencies, SearchPurpose},
    install_plan_executor::{PlanProgress, is_installed_by, is_pack_of, override_key},
    install_request::{InstallRequest, origin_of},
};
use crate::features::instance::app::ports::{InstallContentUseCasePort, InstallPlanExecutorPort};
use crate::{
    features::instance::{
        ContentDependencyStatus, ContentFileService, ContentId, ContentInstallOutcome,
        ContentInstallParams, ContentPath, ContentProvider, ContentSource, ContentVersionId,
        InstallFileEntry, InstallPlan, InstallReason, InstallTarget, InstanceError, InstanceId,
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
    content_file_service: Arc<dyn ContentFileService>,
    instance_locks: Arc<InstanceLocks>,
}

/// What a run does besides applying the plan it is given.
struct RunOptions {
    /// The pack the run brings to its instance.
    delivers: Option<PendingPack>,
    /// The version of single content the caller named.
    named_version: Option<ContentVersionId>,
    skip_dependencies: bool,
}

impl InstallContentUseCase {
    pub fn new(
        pack_storage: Arc<dyn PackStorage>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        instance_storage: Arc<dyn InstanceStorage>,
        plan_executor: Arc<dyn InstallPlanExecutorPort>,
        dependencies: Arc<ContentDependencies>,
        content_file_service: Arc<dyn ContentFileService>,
        instance_locks: Arc<InstanceLocks>,
    ) -> Self {
        Self {
            pack_storage,
            provider_registry,
            instance_storage,
            plan_executor,
            dependencies,
            content_file_service,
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
        let content_name = match &install_params {
            ContentInstallParams::Modpack(_) => None,
            ContentInstallParams::Atomic(params) => params.content_name.clone(),
        };
        let options = match install_params {
            ContentInstallParams::Modpack(params) => RunOptions {
                delivers: Some(PendingPack {
                    version: params.base.content_version,
                }),
                named_version: None,
                skip_dependencies: true,
            },
            ContentInstallParams::Atomic(params) => RunOptions {
                delivers: None,
                named_version: params.base.content_version,
                skip_dependencies: params.skip_dependencies,
            },
        };

        // Started before the plan is resolved: a pack's archive is downloaded then.
        let progress = self
            .plan_executor
            .begin(&requested, &content_id, content_name)
            .await;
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

        // A pack goes into a new instance, and nothing is told of its files: they are neither the
        // user's choice one by one nor needed by a mod.
        if let InstallTarget::Existing { instance_id, .. } = &plan.target {
            let reason = self
                .reason_of(
                    instance_id,
                    &origin,
                    &plan.files,
                    options.named_version.as_ref(),
                )
                .await?;
            for file in &mut plan.files {
                file.reason = reason;
            }
        }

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

    /// Why the content of `origin` is in the instance once its `files` are installed.
    ///
    /// Asking for content is choosing it, also when the launcher had installed it for a mod. Only
    /// a named version over another one is no choice of the content: it changes the version of
    /// what is there, and keeps what was recorded about it. A file that is not known to be another
    /// version, such as one the user put at the path of the new one, does not count as that.
    async fn reason_of(
        &self,
        instance_id: &InstanceId,
        origin: &PlanOrigin,
        files: &[InstallFileEntry],
        named_version: Option<&ContentVersionId>,
    ) -> Result<Option<InstallReason>, InstanceError> {
        let chosen = Some(InstallReason::Requested);
        let Some(named_version) = named_version else {
            return Ok(chosen);
        };

        let planned_paths: HashSet<_> = files
            .iter()
            .map(|file| override_key(&file.relative_path))
            .collect();
        // A provider with ids of its own may hand out files of another platform, which are
        // recorded with the versions of that one.
        let planned_versions: HashSet<_> = files
            .iter()
            .filter_map(|file| match &file.source {
                ContentSource::Direct { identity, .. } => Some(&identity.as_ref()?.version),
                ContentSource::ProviderRef { version, .. } => version.as_ref(),
            })
            .chain([named_version])
            .collect();

        let mut recorded = Vec::new();
        for (content_path, record) in self.pack_storage.get_pack_files(instance_id).await? {
            let updates = record.update.as_ref();
            let is_own = is_installed_by(&record, origin)
                || updates
                    .and_then(|updates| updates.get(&origin.provider_id))
                    .is_some_and(|info| info.content_id == origin.content_id);
            let is_replaced = is_own || planned_paths.contains(&override_key(&content_path));
            if !is_replaced || !self.is_on_disk(instance_id, &content_path).await {
                continue;
            }

            let is_other_version = updates.is_some_and(|updates| {
                is_own
                    && !updates.is_empty()
                    && updates.values().all(|info| {
                        let version = info.version.as_ref();
                        version.is_some_and(|version| !planned_versions.contains(version))
                    })
            });
            if !is_other_version {
                return Ok(chosen);
            }
            recorded.push(record.install_reason);
        }

        // Of several copies the one that says the most against removing the file wins.
        Ok(if recorded.is_empty() || recorded.contains(&chosen) {
            chosen
        } else if recorded.contains(&None) {
            None
        } else {
            Some(InstallReason::Dependency)
        })
    }

    /// Whether the file of a record is there, enabled or not. One that cannot be looked at counts
    /// as there: what its record tells is not lost.
    async fn is_on_disk(&self, instance_id: &InstanceId, content_path: &ContentPath) -> bool {
        let located = self
            .content_file_service
            .locate_content_file(instance_id, content_path)
            .await;
        !matches!(located, Ok(None))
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
