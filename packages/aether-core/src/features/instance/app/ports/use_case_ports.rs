use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

use async_trait::async_trait;
use dashmap::DashMap;

use crate::features::events::ProgressBarId;
use crate::features::instance::app::PlanProgress;
use crate::features::instance::app::{
    ChangeContentState, ContentCompatibilityCheckParams, ContentCompatibilityResult,
    ContentGetParams, ContentGetVersionParams, ContentListVersionsParams, ContentProviderEntry,
    ContentSearchCapabilitiesParams, EditInstance, EditInstanceIcon, ImportContent, ImportInstance,
    LinkContentSources, LinkedContentSources, PackCopy, PackFileChoice, PackUpdate, RemoveContent,
    UnlinkContentSource,
};
use crate::features::instance::domain::{
    BrokenInstance, ContentFileView, ContentItem, ContentPath, ContentVersion, CreatedInstance,
    ImporterCapabilityMetadata, InstallPlan, Instance, InstanceError, InstanceGame, InstanceGroup,
    InstanceGroupEdit, InstanceGroupId, InstanceGroupName, InstanceId, NewInstance,
    NewInstanceContent, OptionalFilesChoice, OptionalPackFiles, PendingPack, PlanOrigin,
    ResolveTarget,
};
use crate::features::instance::{
    ContentDependents, ContentId, ContentInstallOutcome, ContentInstallParams,
    ContentInstallPreview, ContentSearchCapabilities, ContentSearchParams, ContentSearchResult,
    ContentVersionId,
};
use crate::features::process::MinecraftProcessMetadata;
use crate::shared::capability::{CapabilityEntry, CapabilityId, PluginId};

/// `parent_bar`: the bar of whatever the instance is created for (a pack being installed into
/// it), which the bar of the install of its game goes under; at the top without one.
#[async_trait]
pub trait CreateInstanceUseCasePort: Send + Sync {
    async fn execute(
        &self,
        new_instance: NewInstance,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<InstanceId, InstanceError>;

    /// Create an instance whose pack the caller is about to deploy: it stays `PackInstalling`
    /// (not launchable) once the game is installed, and the caller moves it to `Installed` when
    /// the pack's content is in. Until then the instance keeps the pack as pending
    /// ([`PendingPack`]): in `version`, or without one in the version its pack info names.
    async fn execute_for_pack(
        &self,
        new_instance: NewInstance,
        version: Option<ContentVersionId>,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<InstanceId, InstanceError>;
}

/// Creates an instance and installs content into it, as one piece of work. An error means there
/// is no instance; what became of the content is in the answer.
#[async_trait]
pub trait CreateInstanceWithContentUseCasePort: Send + Sync {
    async fn execute(
        &self,
        new_instance: NewInstance,
        content: NewInstanceContent,
    ) -> Result<CreatedInstance, InstanceError>;
}

/// Moves an existing instance to another game, as a part of delivering its pack. Nothing happens
/// when it already runs it; a failure may leave it on the new game, for the caller to put back.
///
/// `parent_bar`: the bar of whatever moves it (a pack update), which the bar of the install
/// of the new game goes under; at the top without one.
#[async_trait]
pub trait ChangeInstanceGameUseCasePort: Send + Sync {
    async fn execute(
        &self,
        instance_id: InstanceId,
        game: InstanceGame,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError>;

    /// The game `instance` would be moved to by a request for `game`, its loader version looked
    /// up; `None` when the instance runs it already.
    async fn resolve_move(
        &self,
        instance: &Instance,
        game: InstanceGame,
    ) -> Result<Option<InstanceGame>, InstanceError>;
}

#[async_trait]
pub trait GetInstanceUseCasePort: Send + Sync {
    async fn execute(&self, instance_id: InstanceId) -> Result<Instance, InstanceError>;
}

#[async_trait]
pub trait ListInstancesUseCasePort: Send + Sync {
    async fn execute(&self) -> Result<Vec<Instance>, InstanceError>;
}

#[async_trait]
pub trait GetPinnedInstanceUseCasePort: Send + Sync {
    async fn execute(&self) -> Result<Option<InstanceId>, InstanceError>;
}

#[async_trait]
pub trait PinInstanceUseCasePort: Send + Sync {
    async fn execute(&self, instance_id: InstanceId) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait UnpinInstanceUseCasePort: Send + Sync {
    async fn execute(&self, instance_id: InstanceId) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait ListInstanceGroupsUseCasePort: Send + Sync {
    async fn execute(&self) -> Result<Vec<InstanceGroup>, InstanceError>;
}

#[async_trait]
pub trait CreateInstanceGroupUseCasePort: Send + Sync {
    async fn execute(
        &self,
        name: InstanceGroupName,
        instance_ids: Vec<InstanceId>,
    ) -> Result<InstanceGroupId, InstanceError>;
}

#[async_trait]
pub trait EditInstanceGroupUseCasePort: Send + Sync {
    async fn execute(
        &self,
        id: InstanceGroupId,
        edit: InstanceGroupEdit,
    ) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait MoveInstanceGroupUseCasePort: Send + Sync {
    /// Puts the group right before `before`, or after all the others with `None`.
    async fn execute(
        &self,
        id: InstanceGroupId,
        before: Option<InstanceGroupId>,
    ) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait RemoveInstanceGroupUseCasePort: Send + Sync {
    async fn execute(&self, id: InstanceGroupId) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait ListBrokenInstancesUseCasePort: Send + Sync {
    async fn execute(&self) -> Result<Vec<BrokenInstance>, InstanceError>;
}

/// Removes the instance with the id of a broken one, as the list of them gave it.
#[async_trait]
pub trait RemoveBrokenInstanceUseCasePort: Send + Sync {
    async fn execute(&self, id: String) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait EditInstanceUseCasePort: Send + Sync {
    async fn execute(
        &self,
        instance_id: InstanceId,
        edit_instance: EditInstance,
    ) -> Result<Instance, InstanceError>;
}

#[async_trait]
pub trait EditInstanceIconUseCasePort: Send + Sync {
    async fn execute(
        &self,
        edit_instance_icon: EditInstanceIcon,
    ) -> Result<Instance, InstanceError>;
}

#[async_trait]
pub trait RemoveInstanceUseCasePort: Send + Sync {
    async fn execute(&self, instance_id: InstanceId) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait UpdateInstanceUseCasePort: Send + Sync {
    /// `version` — the pack version to install, as [`CheckPackUpdateUseCasePort`] named it;
    /// `None` — the one still [pending](crate::features::instance::PendingPack), otherwise the
    /// one the update picks. A plugin that updates its packs itself ignores it.
    ///
    /// `optional_files` — what the user chose of what [`ListOptionalPackFilesUseCasePort`] listed,
    /// for a plugin that updates its packs itself; `None` — they were not asked.
    ///
    /// Returns in how many files this update left the user a choice, each of them listed by
    /// [`ListPackFilesUseCasePort`]: that list also has the files of the updates before it. After
    /// an update that went on with one cut short, all of the list.
    async fn execute(
        &self,
        instance_id: InstanceId,
        version: Option<ContentVersionId>,
        optional_files: Option<OptionalFilesChoice>,
    ) -> Result<usize, InstanceError>;
}

/// What of a pack a plugin delivers itself the user may leave out, asked before an import or an
/// update so that no lock is held while they choose. Empty when there is nothing to choose, or
/// whoever delivers the pack does not tell.
#[async_trait]
pub trait ListOptionalPackFilesUseCasePort: Send + Sync {
    /// Of the pack at `path`, which `importer_id` of the plugin would import.
    async fn of_source(
        &self,
        plugin_id: PluginId,
        importer_id: CapabilityId,
        path: String,
    ) -> Result<OptionalPackFiles, InstanceError>;

    /// Of the pack of an instance, as an update would bring it.
    async fn of_instance(
        &self,
        instance_id: InstanceId,
    ) -> Result<OptionalPackFiles, InstanceError>;
}

/// The files of an instance the user can choose between theirs and the pack's of, and the changed
/// ones the pack no longer has.
#[async_trait]
pub trait ListPackFilesUseCasePort: Send + Sync {
    async fn execute(&self, instance_id: InstanceId) -> Result<Vec<PackFileChoice>, InstanceError>;
}

/// Puts the chosen copies into the instance. A copy that is no longer there is passed over; the
/// first one that cannot be put in ends the call, the ones before it staying in.
#[async_trait]
pub trait ChoosePackFilesUseCasePort: Send + Sync {
    async fn execute(
        &self,
        instance_id: InstanceId,
        copies: Vec<PackCopy>,
    ) -> Result<(), InstanceError>;

    /// Take the file at `path`, which the pack no longer has, out of the instance: it becomes the
    /// user's copy, to be put back by choosing it. Passed over when it is no longer such a file.
    async fn remove_dropped(
        &self,
        instance_id: InstanceId,
        path: ContentPath,
    ) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait CheckPackUpdateUseCasePort: Send + Sync {
    async fn execute(&self, instance_id: InstanceId) -> Result<PackUpdate, InstanceError>;
}

// ── Instance lifecycle ──

#[async_trait]
pub trait ImportInstanceUseCasePort: Send + Sync {
    async fn execute(&self, import_instance: ImportInstance) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait ListImportersUseCasePort: Send + Sync {
    async fn execute(
        &self,
    ) -> Result<Vec<CapabilityEntry<ImporterCapabilityMetadata>>, InstanceError>;
}

#[async_trait]
pub trait LaunchInstanceWithActiveAccountUseCasePort: Send + Sync {
    async fn execute(
        &self,
        instance_id: InstanceId,
    ) -> Result<MinecraftProcessMetadata, InstanceError>;
}

/// Stops what the instance is doing to run the game: its launch, or its game.
#[async_trait]
pub trait StopInstanceUseCasePort: Send + Sync {
    async fn execute(&self, instance_id: InstanceId) -> Result<(), InstanceError>;
}

// ── Content management ──

#[async_trait]
pub trait ChangeContentStateUseCasePort: Send + Sync {
    async fn execute(&self, input: ChangeContentState) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait ImportContentUseCasePort: Send + Sync {
    async fn execute(&self, input: ImportContent) -> Result<(), InstanceError>;
}

#[async_trait]
pub trait ListContentUseCasePort: Send + Sync {
    async fn execute(
        &self,
        instance_id: InstanceId,
    ) -> Result<DashMap<String, ContentFileView>, InstanceError>;
}

#[async_trait]
pub trait LocateContentFileUseCasePort: Send + Sync {
    /// The file of `content_path` as it is on disk: a disabled one is not at its content path.
    /// `None` — the instance has no such file. A path that leads out of it is an error.
    async fn execute(
        &self,
        instance_id: InstanceId,
        content_path: ContentPath,
    ) -> Result<Option<PathBuf>, InstanceError>;
}

#[async_trait]
pub trait RemoveContentUseCasePort: Send + Sync {
    async fn execute(&self, input: RemoveContent) -> Result<(), InstanceError>;
}

// ── Content providers ──

#[async_trait]
pub trait SearchContentUseCasePort: Send + Sync {
    async fn execute(
        &self,
        search_params: ContentSearchParams,
    ) -> Result<ContentSearchResult, InstanceError>;
}

#[async_trait]
pub trait GetContentUseCasePort: Send + Sync {
    async fn execute(&self, get_params: ContentGetParams) -> Result<ContentItem, InstanceError>;
}

#[async_trait]
pub trait InstallContentUseCasePort: Send + Sync {
    async fn execute(
        &self,
        install_params: ContentInstallParams,
    ) -> Result<ContentInstallOutcome, InstanceError>;
}

/// What [`InstallContentUseCasePort`] would do with the same params.
#[async_trait]
pub trait PreviewContentInstallUseCasePort: Send + Sync {
    async fn execute(
        &self,
        install_params: ContentInstallParams,
    ) -> Result<ContentInstallPreview, InstanceError>;
}

/// Which contents of an instance need the files at `content_paths`, to be told before they are
/// removed. Changes nothing.
#[async_trait]
pub trait FindContentDependentsUseCasePort: Send + Sync {
    async fn execute(
        &self,
        instance_id: InstanceId,
        content_paths: Vec<ContentPath>,
    ) -> Result<ContentDependents, InstanceError>;
}

/// Finds out where files without a source came from, by their bytes, and records it. Shows a bar,
/// from which it may be called off; an error means that no file was linked.
#[async_trait]
pub trait LinkContentSourcesUseCasePort: Send + Sync {
    async fn execute(
        &self,
        input: LinkContentSources,
    ) -> Result<LinkedContentSources, InstanceError>;
}

/// Takes the source away from a file of an instance: its records change, the file does not.
#[async_trait]
pub trait UnlinkContentSourceUseCasePort: Send + Sync {
    async fn execute(&self, input: UnlinkContentSource) -> Result<(), InstanceError>;
}

/// Carries out an [`InstallPlan`]: the one path for installing
/// and updating content, a single mod and a whole modpack alike.
#[async_trait]
pub trait InstallPlanExecutorPort: Send + Sync {
    /// Apply `plan`, which `origin.provider_id` resolved for `origin.content_id`, and return
    /// the id of the instance it went into — the one it names, or the one it created.
    ///
    /// `origin.provider_id` is whose word the plan's direct URLs are: they are downloaded under
    /// its network policy (see [`ContentDownloader`](crate::features::instance::ContentDownloader)).
    /// The whole `origin` is what the installed files are recorded under: in an existing
    /// instance only the files of the same origin are replaced or removed (see [`PlanOrigin`]).
    async fn execute(
        &self,
        plan: InstallPlan,
        origin: PlanOrigin,
    ) -> Result<InstanceId, InstanceError>;

    /// Start the bar of a run for `content_id` before its plan is resolved, so that the
    /// download of a pack's archive in the resolving shows, and may be called off. Meant for
    /// [`Self::execute_in`]; a bar never executed is ended by [`PlanProgress::end`], or
    /// completes when dropped.
    ///
    /// `content_name` — what the bar calls the content, when it is not the pack of the instance.
    async fn begin(
        &self,
        target: &ResolveTarget,
        content_id: &ContentId,
        content_name: Option<String>,
    ) -> PlanProgress;

    /// As [`Self::execute`], under a bar started by [`Self::begin`]: ended by this call,
    /// whichever way it goes.
    ///
    /// `delivers` — the plan is of the pack the instance is made of: an existing instance keeps
    /// it as pending from the moment its files start to change. The caller settles that with the
    /// install stage once the run is over: takes it off when the pack is in, writes back what was
    /// pending before when the run failed and has [put the instance back](PlanProgress::put_back).
    async fn execute_in(
        &self,
        plan: InstallPlan,
        origin: PlanOrigin,
        delivers: Option<PendingPack>,
        progress: &PlanProgress,
    ) -> Result<InstanceId, InstanceError>;
}

#[async_trait]
pub trait CheckContentCompatibilityUseCasePort: Send + Sync {
    async fn execute(
        &self,
        instance_ids: HashSet<InstanceId>,
        check_params: ContentCompatibilityCheckParams,
    ) -> Result<HashMap<InstanceId, ContentCompatibilityResult>, InstanceError>;
}

#[async_trait]
pub trait GetSearchCapabilitiesUseCasePort: Send + Sync {
    async fn execute(
        &self,
        params: ContentSearchCapabilitiesParams,
    ) -> Result<ContentSearchCapabilities, InstanceError>;
}

#[async_trait]
pub trait GetContentVersionUseCasePort: Send + Sync {
    async fn execute(
        &self,
        get_params: ContentGetVersionParams,
    ) -> Result<ContentVersion, InstanceError>;
}

#[async_trait]
pub trait ListContentVersionsUseCasePort: Send + Sync {
    async fn execute(
        &self,
        get_params: ContentListVersionsParams,
    ) -> Result<Vec<ContentVersion>, InstanceError>;
}

#[async_trait]
pub trait ListProvidersUseCasePort: Send + Sync {
    async fn execute(&self) -> Result<Vec<ContentProviderEntry>, InstanceError>;
}
