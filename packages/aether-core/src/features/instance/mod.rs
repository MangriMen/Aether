mod app;
mod domain;
pub mod infra;

#[cfg(test)]
mod tests;

// ── Domain models (pure data containers) ──
pub use domain::{
    AnchoredPath, AtomicInstallParams, BaseContentParams, BoxedSource, BrokenInstance,
    BrokenInstanceOrigin, BrokenInstanceReason, BrokenRecord, CapabilityId, CapabilityMetadata,
    ChannelVersion, ContentAuthor, ContentCategory, ContentCategoryGroup, ContentDependency,
    ContentDependencyStatus, ContentDependents, ContentDonationLink, ContentDownloadFailure,
    ContentEnvironment, ContentFile, ContentFileFailure, ContentFileUpdateInfo, ContentFileView,
    ContentId, ContentIdentity, ContentInstall, ContentInstallOutcome, ContentInstallParams,
    ContentInstallPreview, ContentItem, ContentLicense, ContentLinks, ContentLoaderFilter,
    ContentMetadata, ContentPath, ContentProviderCapabilityMetadata, ContentProviderRejection,
    ContentSearchCapabilities, ContentSearchParams, ContentSearchResult, ContentSearchSort,
    ContentSideSupport, ContentSource, ContentType, ContentVersion, ContentVersionDependency,
    ContentVersionDependencyType, ContentVersionFile, ContentVersionId, ContentVersionMetadata,
    ContentVersionStatus, ContentVersionType, CreatedInstance, FileSide,
    INSTANCE_METADATA_FOLDER_NAME, ImporterCapabilityMetadata, InstallFileEntry, InstallPlan,
    InstallReason, InstallTarget, Instance, InstanceBuilder, InstanceError, InstanceField,
    InstanceGame, InstanceGroup, InstanceGroupEdit, InstanceGroupId, InstanceGroupName,
    InstanceGroupNameRejection, InstanceId, InstanceInstallStage, InstanceName,
    InstanceRelativePath, InstanceSnapshot, InstanceValidationErrorReason, InvalidContentId,
    InvalidId, InvalidInstanceGroupName, InvalidPagination, InvalidRelativePath, ManualDownload,
    ModpackInstallParams, NewInstance, NewInstanceContent, OptionalFile, OptionalFilesChoice,
    OptionalPackFile, OptionalPackFiles, OverrideLocation, OverrideSource, Pack, PackEntry,
    PackFile, PackFileDownload, PackFileOption, PackInfo, PackMetadata, PackReport, PackSource,
    PageIndex, PageSize, PaginationField, PaginationRejection, PendingPack, PlanOrigin, PlatformId,
    PluginId, ProviderId, ProviderIdError, ReadFailure, ReleaseChannel,
    RequestedContentVersionStatus, ResolveInstallPlanParams, ResolveTarget, ResolvedFile,
    StorageError, UpdaterCapabilityMetadata, VersionRequirements, folder_key, is_valid_id,
    parse_file_hash, select_version,
};

// ── App layer: Use Cases (Inbound Ports) ──
pub use app::{
    ApplyPackReport, BrokenInstanceSource, CachedContentAuthor, CachedContentIcon,
    CachedContentMetadata, CachedContentVersionMetadata, CachedVersionRequirements,
    ChangeContentState, ChangeContentStateUseCase, ChangeContentStateUseCasePort,
    ChangeInstanceGameUseCase, ChangeInstanceGameUseCasePort, CheckContentCompatibilityUseCase,
    CheckContentCompatibilityUseCasePort, CheckPackUpdateUseCase, CheckPackUpdateUseCasePort,
    ChoosePackFilesUseCase, ChoosePackFilesUseCasePort, ContentCompatibilityCheckParams,
    ContentCompatibilityResult, ContentCopies, ContentDependencies, ContentDownloader,
    ContentFileService, ContentGetParams, ContentGetVersionParams, ContentIconCache,
    ContentIconError, ContentInstalls, ContentListVersionsParams, ContentManagementPort,
    ContentMetadataCache, ContentProvider, ContentProviderEntry, ContentProviderPort,
    ContentSearchCapabilitiesParams, ContentStateAction, CreateInstanceGroupUseCase,
    CreateInstanceGroupUseCasePort, CreateInstanceUseCase, CreateInstanceUseCasePort,
    CreateInstanceWithContentUseCase, CreateInstanceWithContentUseCasePort, DeliveredFileStorage,
    DownloadEvent, DownloadReport, DroppedPackFiles, EditInstance, EditInstanceGroupUseCase,
    EditInstanceGroupUseCasePort, EditInstanceIcon, EditInstanceIconUseCase,
    EditInstanceIconUseCasePort, EditInstanceUseCase, EditInstanceUseCasePort,
    FindContentDependentsUseCase, FindContentDependentsUseCasePort, GetContentUseCase,
    GetContentUseCasePort, GetContentVersionUseCase, GetContentVersionUseCasePort,
    GetInstanceUseCase, GetInstanceUseCasePort, GetPinnedInstanceUseCase,
    GetPinnedInstanceUseCasePort, GetSearchCapabilitiesUseCase, GetSearchCapabilitiesUseCasePort,
    ImportContent, ImportContentUseCase, ImportContentUseCasePort, ImportInstance,
    ImportInstanceUseCase, ImportInstanceUseCasePort, ImportOutcome, Importer,
    InstallCancellations, InstallContentUseCase, InstallContentUseCasePort, InstallInstanceUseCase,
    InstallPlanExecutor, InstallPlanExecutorPort, InstanceChange, InstanceCrudPort,
    InstanceFeature, InstanceFileService, InstanceGroupStorage, InstanceGroupsPort,
    InstanceInstallService, InstanceLaunchService, InstanceLifecyclePort, InstanceLockGuard,
    InstanceLocks, InstanceServicesPort, InstanceStorage, InstanceStorageExt,
    InstanceWatcherService, KnownPackFile, LaunchCancellations, LaunchInstanceUseCase,
    LaunchInstanceWithActiveAccountUseCase, LaunchInstanceWithActiveAccountUseCasePort,
    LegacyInstanceSource, LinkContentSources, LinkContentSourcesUseCase,
    LinkContentSourcesUseCasePort, LinkedContentSources, ListBrokenInstancesUseCase,
    ListBrokenInstancesUseCasePort, ListContentUseCase, ListContentUseCasePort,
    ListContentVersionsUseCase, ListContentVersionsUseCasePort, ListImportersUseCase,
    ListImportersUseCasePort, ListInstanceGroupsUseCase, ListInstanceGroupsUseCasePort,
    ListInstancesUseCase, ListInstancesUseCasePort, ListOptionalPackFilesUseCase,
    ListOptionalPackFilesUseCasePort, ListPackFilesUseCase, ListPackFilesUseCasePort,
    ListProvidersUseCase, ListProvidersUseCasePort, LocateContentFileUseCase,
    LocateContentFileUseCasePort, LockRefused, MoveInstanceGroupUseCase,
    MoveInstanceGroupUseCasePort, PackCopy, PackCopyService, PackCopySide, PackFileChoice,
    PackFileDelivery, PackFileRemoval, PackFileVersion, PackStorage, PackUpdate,
    PinInstanceUseCase, PinInstanceUseCasePort, PinnedInstanceStorage, PlatformProviderSelection,
    PreviewContentInstallUseCase, PreviewContentInstallUseCasePort, PublishedFile,
    RegisteredContentInstall, RegisteredLaunch, RemoveBrokenInstanceUseCase,
    RemoveBrokenInstanceUseCasePort, RemoveContent, RemoveContentUseCase, RemoveContentUseCasePort,
    RemoveInstanceGroupUseCase, RemoveInstanceGroupUseCasePort, RemoveInstanceUseCase,
    RemoveInstanceUseCasePort, SearchContentUseCase, SearchContentUseCasePort, StopInstanceUseCase,
    StopInstanceUseCasePort, TrackedContentInstall, UnlinkContentSource,
    UnlinkContentSourceUseCase, UnlinkContentSourceUseCasePort, UnpinInstanceUseCase,
    UnpinInstanceUseCasePort, UpdateInstanceUseCase, UpdateInstanceUseCasePort, Updater,
    UpdaterFailure, remove_plan_leftovers, reset_stuck_install_stages,
};

// Used inside the crate only.
pub(crate) use app::ContentMetadataService;
pub(crate) use app::DISABLED_SUFFIX;
#[cfg(test)]
pub(crate) use app::{CONTENT_AUTHOR_TTL, CONTENT_METADATA_TTL, CONTENT_VERSION_METADATA_TTL};
pub use app::{ContentIconHousekeeping, IconAssetGuard, IconAssetReaper};
