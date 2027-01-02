use std::sync::{Arc, OnceLock};

use super::activity_leases::Leased;
use crate::features::{
    auth::{
        ActiveAccountHelper, AuthFeature, CreateOfflineAccountUseCase,
        CreateOfflineAccountUseCasePort, GetAccountsUseCase, GetAccountsUseCasePort, LogoutUseCase,
        LogoutUseCasePort, SetActiveAccountUseCase, SetActiveAccountUseCasePort,
    },
    events::{
        CancelProgressUseCase, CancelProgressUseCasePort, Event, EventEmitter, EventEmitterExt,
        EventsFeature, ListProgressBarsUseCase, ListProgressBarsUseCasePort, PluginEvent,
        ProgressBarStorage, ProgressService, SharedEventEmitter,
    },
    game_log::{
        GameLogFeature, GameLogStore, GameLogTailService, ListGameLogSourcesUseCase,
        ListGameLogSourcesUseCasePort, ReadGameLogUseCase, ReadGameLogUseCasePort,
        infra::{FsGameLogStore, FsGameLogTail, FsGameOutputCapture},
    },
    instance::{
        ApplyPackReport, ChangeContentStateUseCase, ChangeContentStateUseCasePort,
        ChangeInstanceGameUseCase, ChangeInstanceGameUseCasePort, CheckContentCompatibilityUseCase,
        CheckContentCompatibilityUseCasePort, CheckPackUpdateUseCase, CheckPackUpdateUseCasePort,
        ChoosePackFilesUseCase, ChoosePackFilesUseCasePort, ContentDependencies,
        ContentFileService, ContentIconCache, ContentInstalls, ContentMetadataCache,
        ContentMetadataService, ContentProvider, CreateInstanceGroupUseCase,
        CreateInstanceGroupUseCasePort, CreateInstanceUseCase, CreateInstanceUseCasePort,
        CreateInstanceWithContentUseCase, CreateInstanceWithContentUseCasePort,
        DeliveredFileStorage, EditInstanceGroupUseCase, EditInstanceGroupUseCasePort,
        EditInstanceIconUseCase, EditInstanceIconUseCasePort, EditInstanceUseCase,
        EditInstanceUseCasePort, FindContentDependentsUseCase, FindContentDependentsUseCasePort,
        GetContentUseCase, GetContentUseCasePort, GetContentVersionUseCase,
        GetContentVersionUseCasePort, GetInstanceUseCase, GetInstanceUseCasePort,
        GetPinnedInstanceUseCase, GetPinnedInstanceUseCasePort, GetSearchCapabilitiesUseCase,
        GetSearchCapabilitiesUseCasePort, IconAssetReaper, ImportContentUseCase,
        ImportContentUseCasePort, ImportInstanceUseCase, ImportInstanceUseCasePort, Importer,
        InstallCancellations, InstallContentUseCase, InstallContentUseCasePort,
        InstallInstanceUseCase, InstallPlanExecutor, InstallPlanExecutorPort, InstanceFileService,
        InstanceGroupStorage, InstanceInstallService, InstanceLaunchService, InstanceLocks,
        InstanceStorage, InstanceWatcherService, LaunchCancellations, LaunchInstanceUseCase,
        LaunchInstanceWithActiveAccountUseCase, LaunchInstanceWithActiveAccountUseCasePort,
        LinkContentSourcesUseCase, LinkContentSourcesUseCasePort, ListBrokenInstancesUseCase,
        ListBrokenInstancesUseCasePort, ListContentUseCase, ListContentUseCasePort,
        ListContentVersionsUseCase, ListContentVersionsUseCasePort, ListImportersUseCase,
        ListImportersUseCasePort, ListInstanceGroupsUseCase, ListInstanceGroupsUseCasePort,
        ListInstancesUseCase, ListInstancesUseCasePort, ListOptionalPackFilesUseCase,
        ListOptionalPackFilesUseCasePort, ListPackFilesUseCase, ListPackFilesUseCasePort,
        ListProvidersUseCase, ListProvidersUseCasePort, LocateContentFileUseCase,
        LocateContentFileUseCasePort, MoveInstanceGroupUseCase, MoveInstanceGroupUseCasePort,
        PackCopyService, PackStorage, PinInstanceUseCase, PinInstanceUseCasePort,
        PinnedInstanceStorage, PlatformProviderSelection, PreviewContentInstallUseCase,
        PreviewContentInstallUseCasePort, RemoveBrokenInstanceUseCase,
        RemoveBrokenInstanceUseCasePort, RemoveContentUseCase, RemoveContentUseCasePort,
        RemoveInstanceGroupUseCase, RemoveInstanceGroupUseCasePort, RemoveInstanceUseCase,
        RemoveInstanceUseCasePort, SearchContentUseCase, SearchContentUseCasePort,
        StopInstanceUseCase, StopInstanceUseCasePort, TrackedContentInstall,
        UnlinkContentSourceUseCase, UnlinkContentSourceUseCasePort, UnpinInstanceUseCase,
        UnpinInstanceUseCasePort, UpdateInstanceUseCase, UpdateInstanceUseCasePort, Updater,
    },
    java::{
        DiscoverJavaUseCase, DiscoverJavaUseCasePort, EditJavaUseCase, EditJavaUseCasePort,
        GetActiveJavaInstallationsUseCase, GetActiveJavaInstallationsUseCasePort, GetJavaUseCase,
        InstallJavaUseCase, JavaFeature, JavaInstallService, JavaQueryService, ListJavaUseCase,
        ListJavaUseCasePort, RemoveJavaUseCase, RemoveJavaUseCasePort, TestJreUseCase,
        TestJreUseCasePort, infra::get_default_discovery_paths,
    },
    minecraft::{
        GetLoaderVersionManifestUseCase, GetLoaderVersionManifestUseCasePort,
        GetMinecraftLaunchCommandUseCase, GetVersionManifestUseCase, InstallMinecraftUseCase,
        LoaderVersionResolver, LoaderVersionService, MinecraftFeature, MinecraftFileHealthService,
        MinecraftHealthService, MinecraftInstallService, MinecraftLaunchCommandService,
        VersionManifestService,
    },
    plugins::{
        CheckForPluginUpdatesUseCase, CheckForPluginUpdatesUseCasePort, CommandApprover,
        ConfirmPluginPermissionsUseCase, ConfirmPluginPermissionsUseCasePort,
        ConsentedPluginSettings, DeclineNewPluginAccessUseCase, DeclineNewPluginAccessUseCasePort,
        DisablePluginUseCase, EditPluginSettingsUseCase, EditPluginSettingsUseCasePort,
        EnablePluginUseCase, EnablePluginUseCasePort, ForceEnablePluginUseCase,
        ForceEnablePluginUseCasePort, GetPluginApiVersionUseCase, GetPluginApiVersionUseCasePort,
        GetPluginDtoUseCase, GetPluginDtoUseCasePort, GetPluginReadmeUseCase,
        GetPluginReadmeUseCasePort, GetPluginSettingsUseCase, GetPluginSettingsUseCasePort,
        GrantPluginFolderAccessUseCase, GrantPluginFolderAccessUseCasePort,
        GrantPluginHostAccessUseCase, GrantPluginHostAccessUseCasePort,
        GrantPluginLocalHostAccessUseCase, GrantPluginLocalHostAccessUseCasePort,
        ImportPluginUseCase, ImportPluginUseCasePort, InstallPluginFromProviderUseCase,
        InstallPluginFromProviderUseCasePort, ListPluginReleasesUseCase,
        ListPluginReleasesUseCasePort, ListPluginsDtoUseCase, ListPluginsDtoUseCasePort,
        ListSkippedPluginDirsUseCase, ListSkippedPluginDirsUseCasePort, LoadConfigType,
        PluginConsentStorage, PluginConsents, PluginDisableService, PluginError, PluginExtractor,
        PluginInstallStorage, PluginInstalls, PluginLoader, PluginLoaderRegistry,
        PluginProviderFactory, PluginRegistry, PluginSettingsEditor, PluginSettingsStorage,
        PluginSourceStorage, PluginStorage, PluginSyncService, PluginVerificationStorage,
        PluginsFeature, PreviewPluginImportUseCase, PreviewPluginImportUseCasePort,
        PreviewPluginPermissionsUseCase, PreviewPluginPermissionsUseCasePort,
        PreviewPluginReleaseUseCase, PreviewPluginReleaseUseCasePort, PreviewPluginUpdateUseCase,
        PreviewPluginUpdateUseCasePort, ReleaseArchiveCache, ReloadPluginUseCase,
        ReloadPluginUseCasePort, RemovePluginUseCase, RemovePluginUseCasePort, ReplacementReader,
        SyncPluginsUseCase, UpdatePluginUseCase, UpdatePluginUseCasePort, WritableFolderStorage,
        WritableFolders,
    },
    process::{
        AdoptGameProcessesUseCase, AdoptGameProcessesUseCasePort, FindRunningGameUseCase,
        KillProcessUseCase, KillProcessUseCasePort, LaunchGate, ListProcessMetadataUseCase,
        ListProcessMetadataUseCasePort, ManageProcessService, ManageProcessUseCase,
        PrepareRestartUseCase, ProcessFeature, ProcessProbe, ProcessRecordStorage,
        ProcessStartService, ProcessStorage, RestartService, RunningGameService,
        StartProcessUseCase, TakeSkippedHookNoticesUseCase, TakeSkippedHookNoticesUseCasePort,
        TrackProcessService, TrackProcessUseCase, infra::FsCrashEvidence,
    },
    settings::{
        EditDefaultInstanceSettingsUseCase, EditDefaultInstanceSettingsUseCasePort,
        EditSettingsUseCase, EditSettingsUseCasePort, GetDefaultInstanceSettingsUseCase,
        GetDefaultInstanceSettingsUseCasePort, GetSettingsUseCase, GetSettingsUseCasePort,
        LocationInfo, SettingsFeature,
    },
};
use crate::{
    features::{
        instance::{
            ContentManagementPort, ContentProviderPort, InstanceCrudPort, InstanceGroupsPort,
            InstanceLifecyclePort, InstanceServicesPort, infra::SettingsPlatformProviderSelection,
        },
        plugins::infra::ProviderContentDownloader,
    },
    shared::{
        cache::domain::AssetsStorage,
        capability::CapabilityRegistry,
        fetch::FetchSemaphore,
        housekeeping::ActivityGate,
        limits::{ContentInstallLimits, PluginSandboxLimits},
        request_client::RequestClient,
    },
};

struct UseCaseCache {
    list_instances_uc: OnceLock<Arc<dyn crate::features::instance::ListInstancesUseCasePort>>,
    get_instance_uc: OnceLock<Arc<dyn crate::features::instance::GetInstanceUseCasePort>>,
    edit_instance_uc: OnceLock<Arc<dyn crate::features::instance::EditInstanceUseCasePort>>,
    icon_asset_reaper: OnceLock<IconAssetReaper>,
    edit_instance_icon_uc:
        OnceLock<Arc<dyn crate::features::instance::EditInstanceIconUseCasePort>>,
    remove_instance_uc: OnceLock<Arc<dyn crate::features::instance::RemoveInstanceUseCasePort>>,
    start_process_uc: OnceLock<Arc<dyn ProcessStartService>>,
    track_process_uc: OnceLock<Arc<dyn TrackProcessService>>,
    manage_process_uc: OnceLock<Arc<dyn ManageProcessService>>,
    skipped_hook_notices: OnceLock<Arc<TakeSkippedHookNoticesUseCase>>,
    install_instance_uc: OnceLock<Arc<dyn InstanceInstallService>>,
    disable_plugin_uc: OnceLock<Arc<dyn PluginDisableService>>,
    sync_plugins_uc: OnceLock<Arc<dyn PluginSyncService>>,
    /// One for the whole app: its lock keeps two changes of the records apart.
    plugin_consents: OnceLock<Arc<PluginConsents>>,
    plugin_installs: OnceLock<Arc<PluginInstalls>>,
    /// One for the whole app, for the same reason.
    writable_folders: OnceLock<Arc<WritableFolders>>,
    release_archive_cache: Arc<ReleaseArchiveCache>,
    health_service: OnceLock<Arc<dyn MinecraftHealthService>>,
    launch_command_service: OnceLock<Arc<dyn MinecraftLaunchCommandService>>,
    launch_instance_uc: OnceLock<Arc<dyn InstanceLaunchService>>,
    minecraft_install_uc: OnceLock<Arc<dyn MinecraftInstallService>>,
}

impl UseCaseCache {
    fn new() -> Self {
        Self {
            list_instances_uc: OnceLock::new(),
            get_instance_uc: OnceLock::new(),
            edit_instance_uc: OnceLock::new(),
            icon_asset_reaper: OnceLock::new(),
            edit_instance_icon_uc: OnceLock::new(),
            remove_instance_uc: OnceLock::new(),
            start_process_uc: OnceLock::new(),
            track_process_uc: OnceLock::new(),
            manage_process_uc: OnceLock::new(),
            skipped_hook_notices: OnceLock::new(),
            install_instance_uc: OnceLock::new(),
            disable_plugin_uc: OnceLock::new(),
            sync_plugins_uc: OnceLock::new(),
            plugin_consents: OnceLock::new(),
            plugin_installs: OnceLock::new(),
            writable_folders: OnceLock::new(),
            release_archive_cache: Arc::new(ReleaseArchiveCache::new()),
            health_service: OnceLock::new(),
            launch_command_service: OnceLock::new(),
            launch_instance_uc: OnceLock::new(),
            minecraft_install_uc: OnceLock::new(),
        }
    }
}

pub struct StorageParams {
    pub credentials_storage: Arc<dyn crate::features::auth::CredentialsStorage>,
    pub settings_storage: Arc<dyn crate::features::settings::SettingsStorage>,
    pub default_instance_settings_storage:
        Arc<dyn crate::features::settings::DefaultInstanceSettingsStorage>,
    pub process_storage: Arc<dyn ProcessStorage>,
    /// The started games, kept so that a later launcher finds the ones still running.
    pub process_record_storage: Arc<dyn ProcessRecordStorage>,
    pub instance_storage: Arc<dyn InstanceStorage>,
    /// The records of `instance_storage` that cannot be read.
    pub broken_instances: Arc<dyn crate::features::instance::BrokenInstanceSource>,
    pub pinned_instance_storage: Arc<dyn PinnedInstanceStorage>,
    pub instance_group_storage: Arc<dyn InstanceGroupStorage>,
    /// The legacy folders that hold an instance file the launcher does not use.
    pub legacy_instances: Arc<dyn crate::features::instance::LegacyInstanceSource>,
    pub pack_storage: Arc<dyn PackStorage>,
    /// What the pack of an instance put in, to tell the files the user edited.
    pub delivered_file_storage: Arc<dyn DeliveredFileStorage>,
    pub content_file_service: Arc<dyn ContentFileService>,
    pub pack_copy_service: Arc<dyn PackCopyService>,
    /// The project metadata of installed content, shown in an instance's content list.
    pub content_metadata_cache: Arc<dyn ContentMetadataCache>,
    /// The icons of that metadata, as local files the UI shows.
    pub content_icon_cache: Arc<dyn ContentIconCache>,
    pub instance_file_service: Arc<dyn InstanceFileService>,
    pub java_storage: Arc<dyn crate::features::java::JavaStorage>,
    pub java_installation_service: Arc<dyn crate::features::java::JavaInstallationService>,
    pub java_installation_tracker: Arc<dyn crate::features::java::JavaInstallationTracker>,
    pub jre_provider: Arc<dyn crate::features::java::JreProvider>,
    pub metadata_storage: Arc<dyn crate::features::minecraft::MetadataStorage>,
    pub assets_storage: Arc<dyn AssetsStorage>,
    /// The caches the user may empty by hand.
    pub cache_cleaners: Vec<(
        crate::features::settings::CacheKind,
        Arc<dyn crate::shared::housekeeping::CacheCleaner>,
    )>,
}

pub struct MinecraftParams {
    pub minecraft_downloader: Arc<dyn crate::features::minecraft::MinecraftDownloader>,
    pub mod_loader_processor: Arc<dyn crate::features::minecraft::ModLoaderProcessor>,
}

pub struct PluginParams {
    pub registry: Arc<PluginRegistry>,
    pub loader_registry: Arc<PluginLoaderRegistry>,
    pub storage: Arc<dyn PluginStorage>,
    pub source_storage: Arc<dyn PluginSourceStorage>,
    pub verification_storage: Arc<dyn PluginVerificationStorage>,
    /// Whatever the files say, agreed to or not. What acts on the settings takes
    /// [`PluginsFeature::plugin_settings_storage`] instead.
    pub settings_on_disk: Arc<dyn PluginSettingsStorage>,
    /// Over the same files.
    pub settings_editor: Arc<dyn PluginSettingsEditor>,
    pub consent_storage: Arc<dyn PluginConsentStorage>,
    pub install_storage: Arc<dyn PluginInstallStorage>,
    pub writable_folder_storage: Arc<dyn WritableFolderStorage>,
    pub provider_factory: Arc<PluginProviderFactory>,
    pub extractor: Arc<dyn PluginExtractor>,
    /// Asks the user whether a plugin may run a command. The registry holds the same one.
    pub command_approver: Arc<dyn CommandApprover>,
}

pub struct AetherContainerParams {
    pub storage: StorageParams,
    pub minecraft: MinecraftParams,
    pub plugins: PluginParams,
    pub event_emitter: SharedEventEmitter,
    pub progress_bar_storage: Arc<dyn ProgressBarStorage>,
    pub progress_service: Arc<dyn ProgressService>,
    pub location_info: Arc<LocationInfo>,
    /// Knows the launcher's own process, read once when it was built.
    pub process_probe: Arc<dyn ProcessProbe>,
    /// The process-wide cap on concurrent downloads. Shared with downloads plugins make
    /// through the host (`download_to_cache`), so they count against the same limit.
    pub fetch_semaphore: Arc<FetchSemaphore>,
    /// The application's HTTP client. It follows redirects unchecked, so it is for URLs from
    /// the core and from built-in providers only — never for a URL a plugin supplied.
    pub request_client: Arc<dyn RequestClient>,
    pub instance_watcher_service: Arc<dyn InstanceWatcherService>,
    pub importers_registry: Arc<dyn CapabilityRegistry<Arc<dyn Importer>>>,
    pub updaters_registry: Arc<dyn CapabilityRegistry<Arc<dyn Updater>>>,
    pub content_provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    /// Size limits on what installing content brings in.
    pub content_limits: ContentInstallLimits,
    /// Limits on what a plugin may do through the host.
    pub sandbox_limits: PluginSandboxLimits,
}

pub struct AetherContainer {
    cache: UseCaseCache,
    params: AetherContainerParams,
    /// Shared by everything that changes an instance's content or launches it.
    instance_locks: Arc<InstanceLocks>,
    /// Shared by what works for an instance without its lock and the removal of instances.
    install_cancellations: Arc<InstallCancellations>,
    launch_cancellations: Arc<LaunchCancellations>,
    /// Every install of content goes through it: use cases are created per call.
    content_installs: Arc<ContentInstalls>,
    /// Launches share it, a restart of the launcher takes it alone.
    launch_gate: Arc<LaunchGate>,
    /// Held busy by installs and instance locks, paused while the caches are emptied.
    activity_gate: Arc<ActivityGate>,
    /// One for the process: it keeps which refreshes run and what providers could not tell.
    content_metadata: Arc<ContentMetadataService>,
    /// One for the process: it knows whether the caches are being emptied.
    cache_storage: Arc<crate::features::settings::CacheStorageUseCase>,
}

impl AetherContainer {
    pub fn new(params: AetherContainerParams) -> Arc<Self> {
        params.sandbox_limits.assert_consistent();
        // Remove archives a previous run left behind.
        crate::features::plugins::clean_plugin_archives();
        crate::features::plugins::clean_import_snapshots(&params.location_info);

        let content_metadata = Arc::new(ContentMetadataService::new(
            params.storage.content_metadata_cache.clone(),
            params.storage.content_icon_cache.clone(),
            params.content_provider_registry.clone(),
            params.event_emitter.clone(),
        ));
        params.event_emitter.on::<PluginEvent, _>({
            let content_metadata = content_metadata.clone();
            move |event| match event {
                PluginEvent::Edit { plugin_id } => {
                    content_metadata.forget_unsupported(&plugin_id);
                }
                PluginEvent::Sync
                | PluginEvent::CommandApprovalRequested { .. }
                | PluginEvent::CommandApprovalResolved { .. } => {}
            }
        });

        let activity_gate = Arc::new(ActivityGate::new());
        let instance_locks = Arc::new(InstanceLocks::with_gate(activity_gate.clone()));
        let cache_storage = Arc::new(crate::features::settings::CacheStorageUseCase::new(
            params.storage.cache_cleaners.clone(),
            Arc::new(activity_gate.clone()),
            params.event_emitter.clone(),
        ));

        Arc::new(Self {
            cache: UseCaseCache::new(),
            params,
            instance_locks,
            install_cancellations: Arc::default(),
            launch_cancellations: Arc::default(),
            content_installs: Arc::default(),
            launch_gate: Arc::default(),
            activity_gate,
            content_metadata,
            cache_storage,
        })
    }

    pub fn activity_gate(&self) -> Arc<ActivityGate> {
        self.activity_gate.clone()
    }
    pub fn storage(&self) -> &StorageParams {
        &self.params.storage
    }
    pub fn minecraft(&self) -> &MinecraftParams {
        &self.params.minecraft
    }
    pub fn plugins(&self) -> &PluginParams {
        &self.params.plugins
    }
    pub fn content_limits(&self) -> ContentInstallLimits {
        self.params.content_limits
    }
    pub fn sandbox_limits(&self) -> PluginSandboxLimits {
        self.params.sandbox_limits
    }
    pub fn event_emitter(&self) -> SharedEventEmitter {
        self.params.event_emitter.clone()
    }
    pub fn location_info(&self) -> Arc<LocationInfo> {
        self.params.location_info.clone()
    }
    pub fn fetch_semaphore(&self) -> Arc<FetchSemaphore> {
        self.params.fetch_semaphore.clone()
    }
    pub fn progress_bar_storage(&self) -> Arc<dyn ProgressBarStorage> {
        self.params.progress_bar_storage.clone()
    }
    pub fn progress_service(&self) -> Arc<dyn ProgressService> {
        self.params.progress_service.clone()
    }
    pub fn instance_watcher_service(&self) -> Arc<dyn InstanceWatcherService> {
        self.params.instance_watcher_service.clone()
    }
    fn content_dependencies(&self) -> Arc<ContentDependencies> {
        Arc::new(ContentDependencies::new(
            self.storage().pack_storage.clone(),
            self.content_provider_registry().clone(),
            self.storage().instance_storage.clone(),
            self.storage().content_file_service.clone(),
        ))
    }
    fn platform_selection(&self) -> Arc<dyn PlatformProviderSelection> {
        Arc::new(SettingsPlatformProviderSelection::new(
            self.storage().settings_storage.clone(),
        ))
    }
    /// One for the whole app: its lock is what keeps a release from deleting a reused icon.
    pub fn icon_asset_reaper(&self) -> IconAssetReaper {
        self.cache
            .icon_asset_reaper
            .get_or_init(|| {
                IconAssetReaper::new(
                    self.storage().instance_storage.clone(),
                    self.storage().assets_storage.clone(),
                )
            })
            .clone()
    }
    pub fn importers_registry(&self) -> Arc<dyn CapabilityRegistry<Arc<dyn Importer>>> {
        self.params.importers_registry.clone()
    }
    pub fn updaters_registry(&self) -> Arc<dyn CapabilityRegistry<Arc<dyn Updater>>> {
        self.params.updaters_registry.clone()
    }
    pub fn content_provider_registry(
        &self,
    ) -> Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>> {
        self.params.content_provider_registry.clone()
    }

    fn loader_version_resolver(&self) -> Arc<dyn LoaderVersionService> {
        Arc::new(LoaderVersionResolver::new(
            self.storage().metadata_storage.clone(),
        ))
    }

    fn get_version_manifest_use_case(&self) -> Arc<dyn VersionManifestService> {
        Arc::new(GetVersionManifestUseCase::new(
            self.storage().metadata_storage.clone(),
        ))
    }

    fn get_java_use_case(&self) -> Arc<dyn JavaQueryService> {
        Arc::new(GetJavaUseCase::new(
            self.storage().java_storage.clone(),
            self.storage().java_installation_service.clone(),
        ))
    }

    fn install_java_use_case(&self) -> Arc<dyn JavaInstallService> {
        let inner: Arc<dyn JavaInstallService> = Arc::new(InstallJavaUseCase::new(
            self.storage().java_storage.clone(),
            self.storage().java_installation_service.clone(),
            self.storage().jre_provider.clone(),
            self.location_info().clone(),
            self.storage().java_installation_tracker.clone(),
            self.progress_service(),
        ));
        Arc::new(Leased::new(inner, self.activity_gate.clone()))
    }

    fn minecraft_install_use_case(&self) -> Arc<dyn MinecraftInstallService> {
        self.cache
            .minecraft_install_uc
            .get_or_init(|| {
                let inner: Arc<dyn MinecraftInstallService> =
                    Arc::new(InstallMinecraftUseCase::new(
                        self.loader_version_resolver(),
                        self.get_version_manifest_use_case(),
                        self.minecraft().minecraft_downloader.clone(),
                        self.minecraft().mod_loader_processor.clone(),
                        self.storage().java_installation_service.clone(),
                        self.get_java_use_case(),
                        self.install_java_use_case(),
                        self.progress_service(),
                    ));
                Arc::new(Leased::new(inner, self.activity_gate.clone()))
            })
            .clone()
    }

    fn instance_install_service(&self) -> Arc<dyn InstanceInstallService> {
        self.cache
            .install_instance_uc
            .get_or_init(|| {
                Arc::new(
                    InstallInstanceUseCase::new(
                        self.storage().instance_storage.clone(),
                        self.loader_version_resolver(),
                        self.minecraft_install_use_case(),
                        self.progress_service().clone(),
                        self.location_info().clone(),
                        self.instance_locks.clone(),
                        self.running_game_service(),
                    )
                    .with_cancellations(self.install_cancellations.clone()),
                )
            })
            .clone()
    }

    fn health_service(&self) -> Arc<dyn MinecraftHealthService> {
        self.cache
            .health_service
            .get_or_init(|| {
                Arc::new(MinecraftFileHealthService::new(
                    self.loader_version_resolver(),
                    self.get_version_manifest_use_case(),
                    self.minecraft().minecraft_downloader.clone(),
                    self.get_java_use_case(),
                    self.location_info().clone(),
                ))
            })
            .clone()
    }

    fn launch_command_service(&self) -> Arc<dyn MinecraftLaunchCommandService> {
        self.cache
            .launch_command_service
            .get_or_init(|| {
                Arc::new(GetMinecraftLaunchCommandUseCase::new(
                    self.loader_version_resolver(),
                    self.get_version_manifest_use_case(),
                    self.minecraft().minecraft_downloader.clone(),
                    self.storage().java_installation_service.clone(),
                    self.get_java_use_case(),
                    self.install_java_use_case(),
                    self.location_info().clone(),
                ))
            })
            .clone()
    }

    fn change_instance_game_use_case(&self) -> Arc<dyn ChangeInstanceGameUseCasePort> {
        Arc::new(ChangeInstanceGameUseCase::new(
            self.storage().instance_storage.clone(),
            self.loader_version_resolver(),
            self.instance_install_service(),
        ))
    }

    fn apply_pack_report(&self) -> Arc<ApplyPackReport> {
        Arc::new(ApplyPackReport::new(
            self.storage().instance_storage.clone(),
            self.change_instance_game_use_case(),
        ))
    }

    fn launch_instance_use_case(&self) -> Arc<dyn InstanceLaunchService> {
        self.cache
            .launch_instance_uc
            .get_or_init(|| {
                let start = self.process_start_service();
                Arc::new(LaunchInstanceUseCase::new(
                    self.event_emitter(),
                    self.plugins().registry.clone(),
                    self.storage().instance_storage.clone(),
                    self.storage().default_instance_settings_storage.clone(),
                    self.location_info().clone(),
                    self.running_game_service(),
                    self.instance_install_service(),
                    self.health_service(),
                    self.launch_command_service(),
                    start,
                    self.instance_locks.clone(),
                    self.launch_cancellations.clone(),
                    self.launch_gate.clone(),
                    self.apply_pack_report(),
                ))
            })
            .clone()
    }

    fn track_process_service(&self) -> Arc<dyn TrackProcessService> {
        self.cache
            .track_process_uc
            .get_or_init(|| {
                Arc::new(TrackProcessUseCase::new(
                    self.storage().process_storage.clone(),
                    self.storage().instance_storage.clone(),
                    self.storage().process_record_storage.clone(),
                ))
            })
            .clone()
    }

    fn manage_process_service(&self) -> Arc<dyn ManageProcessService> {
        self.cache
            .manage_process_uc
            .get_or_init(|| {
                Arc::new(ManageProcessUseCase::new(
                    self.event_emitter().clone(),
                    self.storage().process_storage.clone(),
                    self.track_process_service(),
                    self.location_info().clone(),
                    self.skipped_hook_notices(),
                    Arc::new(FsCrashEvidence::new(self.location_info().clone())),
                ))
            })
            .clone()
    }

    /// One for the app: it holds the notices until the frontend first takes them.
    fn skipped_hook_notices(&self) -> Arc<TakeSkippedHookNoticesUseCase> {
        self.cache
            .skipped_hook_notices
            .get_or_init(|| {
                Arc::new(TakeSkippedHookNoticesUseCase::new(
                    self.event_emitter(),
                    self.storage().instance_storage.clone(),
                ))
            })
            .clone()
    }

    fn running_game_service(&self) -> Arc<dyn RunningGameService> {
        Arc::new(FindRunningGameUseCase::new(
            self.storage().process_storage.clone(),
            self.storage().process_record_storage.clone(),
            self.params.process_probe.clone(),
            self.storage().instance_storage.clone(),
            self.list_game_log_sources_use_case(),
            self.skipped_hook_notices(),
        ))
    }

    fn process_start_service(&self) -> Arc<dyn ProcessStartService> {
        self.cache
            .start_process_uc
            .get_or_init(|| {
                Arc::new(StartProcessUseCase::new(
                    self.event_emitter().clone(),
                    self.storage().process_storage.clone(),
                    self.manage_process_service(),
                    Arc::new(FsGameOutputCapture::new(
                        self.location_info().clone(),
                        self.event_emitter().clone(),
                    )),
                    self.storage().process_record_storage.clone(),
                    self.params.process_probe.clone(),
                ))
            })
            .clone()
    }

    fn disable_plugin_service(&self) -> Arc<dyn PluginDisableService> {
        self.cache
            .disable_plugin_uc
            .get_or_init(|| {
                Arc::new(DisablePluginUseCase::new(
                    self.plugins().registry.clone(),
                    self.plugins().loader_registry.clone(),
                    self.storage().settings_storage.clone(),
                ))
            })
            .clone()
    }

    fn sync_plugins_service(&self) -> Arc<dyn PluginSyncService> {
        self.cache
            .sync_plugins_uc
            .get_or_init(|| {
                Arc::new(SyncPluginsUseCase::new(
                    self.plugins().storage.clone(),
                    self.plugins().registry.clone(),
                    self.disable_plugin_service(),
                    self.enable_plugin_use_case(),
                    self.storage().settings_storage.clone(),
                    self.event_emitter().clone(),
                    self.plugin_consents(),
                ))
            })
            .clone()
    }

    fn plugin_consents(&self) -> Arc<PluginConsents> {
        self.cache
            .plugin_consents
            .get_or_init(|| {
                Arc::new(PluginConsents::new(
                    self.plugins().consent_storage.clone(),
                    self.plugins().storage.clone(),
                    self.plugins().settings_on_disk.clone(),
                    self.storage().settings_storage.clone(),
                ))
            })
            .clone()
    }

    fn plugin_installs(&self) -> Arc<PluginInstalls> {
        self.cache
            .plugin_installs
            .get_or_init(|| {
                Arc::new(PluginInstalls::new(
                    self.plugins().install_storage.clone(),
                    self.plugins().storage.clone(),
                    self.plugins().source_storage.clone(),
                ))
            })
            .clone()
    }

    /// Remembers which folders the installed plugins may have written to until now. For the start
    /// of the launcher, once the plugins are known: only the first call does anything.
    pub async fn begin_writable_folder_record(&self) -> Result<(), PluginError> {
        self.writable_folders().begin().await
    }

    pub(crate) fn writable_folders(&self) -> Arc<WritableFolders> {
        self.cache
            .writable_folders
            .get_or_init(|| {
                Arc::new(WritableFolders::new(
                    self.plugins().registry.clone(),
                    self.plugins().settings_on_disk.clone(),
                    self.plugins().writable_folder_storage.clone(),
                    self.location_info(),
                ))
            })
            .clone()
    }

    fn replacement_reader(&self) -> ReplacementReader {
        ReplacementReader::new(
            self.plugins().registry.clone(),
            self.plugins().storage.clone(),
            self.plugins().source_storage.clone(),
            self.plugins().settings_on_disk.clone(),
            self.plugin_consents(),
            self.storage().settings_storage.clone(),
            self.location_info(),
        )
    }
}

// Feature trait implementations

impl SettingsFeature for AetherContainer {
    fn clear_cache_use_case(&self) -> Arc<dyn crate::features::settings::ClearCacheUseCasePort> {
        self.cache_storage.clone()
    }
    fn get_storage_usage_use_case(
        &self,
    ) -> Arc<dyn crate::features::settings::GetStorageUsageUseCasePort> {
        Arc::new(crate::features::settings::GetStorageUsageUseCase::new(
            self.params.location_info.clone(),
        ))
    }
    fn get_cache_usage_use_case(
        &self,
    ) -> Arc<dyn crate::features::settings::GetCacheUsageUseCasePort> {
        self.cache_storage.clone()
    }
    fn is_cache_busy_use_case(&self) -> Arc<dyn crate::features::settings::IsCacheBusyUseCasePort> {
        self.cache_storage.clone()
    }
    fn get_settings_use_case(&self) -> Arc<dyn GetSettingsUseCasePort> {
        Arc::new(GetSettingsUseCase::new(
            self.storage().settings_storage.clone(),
        ))
    }
    fn get_default_instance_settings_use_case(
        &self,
    ) -> Arc<dyn GetDefaultInstanceSettingsUseCasePort> {
        Arc::new(GetDefaultInstanceSettingsUseCase::new(
            self.storage().default_instance_settings_storage.clone(),
        ))
    }
    fn edit_settings_use_case(&self) -> Arc<dyn EditSettingsUseCasePort> {
        Arc::new(EditSettingsUseCase::new(
            self.storage().settings_storage.clone(),
        ))
    }
    fn edit_default_instance_settings_use_case(
        &self,
    ) -> Arc<dyn EditDefaultInstanceSettingsUseCasePort> {
        Arc::new(EditDefaultInstanceSettingsUseCase::new(
            self.storage().default_instance_settings_storage.clone(),
        ))
    }
    fn location_info(&self) -> Arc<LocationInfo> {
        self.location_info().clone()
    }
}

impl AuthFeature for AetherContainer {
    fn create_offline_account_use_case(&self) -> Arc<dyn CreateOfflineAccountUseCasePort> {
        Arc::new(CreateOfflineAccountUseCase::new(
            self.storage().credentials_storage.clone(),
        ))
    }
    fn get_accounts_use_case(&self) -> Arc<dyn GetAccountsUseCasePort> {
        Arc::new(GetAccountsUseCase::new(
            self.storage().credentials_storage.clone(),
        ))
    }
    fn logout_use_case(&self) -> Arc<dyn LogoutUseCasePort> {
        Arc::new(LogoutUseCase::new(
            self.storage().credentials_storage.clone(),
        ))
    }
    fn set_active_account_use_case(&self) -> Arc<dyn SetActiveAccountUseCasePort> {
        Arc::new(SetActiveAccountUseCase::new(
            self.storage().credentials_storage.clone(),
        ))
    }
    fn active_account_helper(&self) -> Arc<ActiveAccountHelper> {
        Arc::new(ActiveAccountHelper)
    }
}

impl JavaFeature for AetherContainer {
    fn discover_java_use_case(&self) -> Arc<dyn DiscoverJavaUseCasePort> {
        Arc::new(DiscoverJavaUseCase::new(
            self.storage().java_installation_service.clone(),
            get_default_discovery_paths(),
        ))
    }
    fn edit_java_use_case(&self) -> Arc<dyn EditJavaUseCasePort> {
        Arc::new(EditJavaUseCase::new(
            self.storage().java_storage.clone(),
            self.storage().java_installation_service.clone(),
        ))
    }
    fn get_active_java_installations_use_case(
        &self,
    ) -> Arc<dyn GetActiveJavaInstallationsUseCasePort> {
        Arc::new(GetActiveJavaInstallationsUseCase::new(
            self.storage().java_installation_tracker.clone(),
        ))
    }
    fn list_java_use_case(&self) -> Arc<dyn ListJavaUseCasePort> {
        Arc::new(ListJavaUseCase::new(self.storage().java_storage.clone()))
    }
    fn remove_java_use_case(&self) -> Arc<dyn RemoveJavaUseCasePort> {
        Arc::new(RemoveJavaUseCase::new(self.storage().java_storage.clone()))
    }
    fn test_jre_use_case(&self) -> Arc<dyn TestJreUseCasePort> {
        Arc::new(TestJreUseCase::new(
            self.storage().java_installation_service.clone(),
        ))
    }
    fn get_java_use_case(&self) -> Arc<dyn JavaQueryService> {
        self.get_java_use_case()
    }
    fn install_java_use_case(&self) -> Arc<dyn JavaInstallService> {
        self.install_java_use_case()
    }
}

impl MinecraftFeature for AetherContainer {
    fn get_version_manifest_use_case(&self) -> Arc<dyn VersionManifestService> {
        self.get_version_manifest_use_case()
    }
    fn install_minecraft_use_case(&self) -> Arc<dyn MinecraftInstallService> {
        self.minecraft_install_use_case()
    }
    fn get_minecraft_launch_command_use_case(&self) -> Arc<dyn MinecraftLaunchCommandService> {
        self.launch_command_service()
    }
    fn get_loader_version_manifest_use_case(&self) -> Arc<dyn GetLoaderVersionManifestUseCasePort> {
        Arc::new(GetLoaderVersionManifestUseCase::new(
            self.storage().metadata_storage.clone(),
        ))
    }
    fn loader_version_service(&self) -> Arc<dyn LoaderVersionService> {
        self.loader_version_resolver()
    }
    fn minecraft_health_service(&self) -> Arc<dyn MinecraftHealthService> {
        self.health_service()
    }
}

impl InstanceGroupsPort for AetherContainer {
    // Not cached: nothing in them to keep.
    fn list_instance_groups_use_case(&self) -> Arc<dyn ListInstanceGroupsUseCasePort> {
        Arc::new(ListInstanceGroupsUseCase::new(
            self.storage().instance_group_storage.clone(),
        ))
    }
    fn create_instance_group_use_case(&self) -> Arc<dyn CreateInstanceGroupUseCasePort> {
        Arc::new(CreateInstanceGroupUseCase::new(
            self.storage().instance_group_storage.clone(),
        ))
    }
    fn edit_instance_group_use_case(&self) -> Arc<dyn EditInstanceGroupUseCasePort> {
        Arc::new(EditInstanceGroupUseCase::new(
            self.storage().instance_group_storage.clone(),
        ))
    }
    fn move_instance_group_use_case(&self) -> Arc<dyn MoveInstanceGroupUseCasePort> {
        Arc::new(MoveInstanceGroupUseCase::new(
            self.storage().instance_group_storage.clone(),
        ))
    }
    fn remove_instance_group_use_case(&self) -> Arc<dyn RemoveInstanceGroupUseCasePort> {
        Arc::new(RemoveInstanceGroupUseCase::new(
            self.storage().instance_group_storage.clone(),
        ))
    }
}

impl InstanceCrudPort for AetherContainer {
    fn create_instance_use_case(&self) -> Arc<dyn CreateInstanceUseCasePort> {
        Arc::new(CreateInstanceUseCase::new(
            self.storage().instance_storage.clone(),
            self.loader_version_resolver(),
            self.instance_install_service(),
            self.storage().instance_file_service.clone(),
            self.event_emitter().clone(),
            self.instance_watcher_service().clone(),
            self.icon_asset_reaper(),
        ))
    }
    fn create_instance_with_content_use_case(
        &self,
    ) -> Arc<dyn CreateInstanceWithContentUseCasePort> {
        Arc::new(CreateInstanceWithContentUseCase::new(
            self.create_instance_use_case(),
            self.install_content_use_case(),
            self.event_emitter().clone(),
        ))
    }
    fn get_instance_use_case(&self) -> Arc<dyn GetInstanceUseCasePort> {
        self.cache
            .get_instance_uc
            .get_or_init(|| {
                Arc::new(GetInstanceUseCase::new(
                    self.storage().instance_storage.clone(),
                ))
            })
            .clone()
    }
    fn list_instances_use_case(&self) -> Arc<dyn ListInstancesUseCasePort> {
        self.cache
            .list_instances_uc
            .get_or_init(|| {
                Arc::new(ListInstancesUseCase::new(
                    self.storage().instance_storage.clone(),
                ))
            })
            .clone()
    }
    fn get_pinned_instance_use_case(&self) -> Arc<dyn GetPinnedInstanceUseCasePort> {
        Arc::new(GetPinnedInstanceUseCase::new(
            self.storage().pinned_instance_storage.clone(),
        ))
    }
    fn pin_instance_use_case(&self) -> Arc<dyn PinInstanceUseCasePort> {
        Arc::new(PinInstanceUseCase::new(
            self.storage().pinned_instance_storage.clone(),
        ))
    }
    fn unpin_instance_use_case(&self) -> Arc<dyn UnpinInstanceUseCasePort> {
        Arc::new(UnpinInstanceUseCase::new(
            self.storage().pinned_instance_storage.clone(),
        ))
    }
    // Not cached: nothing in them to keep.
    fn list_broken_instances_use_case(&self) -> Arc<dyn ListBrokenInstancesUseCasePort> {
        Arc::new(ListBrokenInstancesUseCase::new(
            self.storage().instance_storage.clone(),
            self.storage().broken_instances.clone(),
            self.storage().legacy_instances.clone(),
            self.location_info(),
        ))
    }
    fn remove_broken_instance_use_case(&self) -> Arc<dyn RemoveBrokenInstanceUseCasePort> {
        Arc::new(RemoveBrokenInstanceUseCase::new(
            self.storage().instance_storage.clone(),
            self.list_broken_instances_use_case(),
            self.storage().broken_instances.clone(),
            self.remove_instance_use_case(),
        ))
    }
    fn edit_instance_use_case(&self) -> Arc<dyn EditInstanceUseCasePort> {
        self.cache
            .edit_instance_uc
            .get_or_init(|| {
                Arc::new(EditInstanceUseCase::new(
                    self.storage().instance_storage.clone(),
                ))
            })
            .clone()
    }
    fn edit_instance_icon_use_case(&self) -> Arc<dyn EditInstanceIconUseCasePort> {
        self.cache
            .edit_instance_icon_uc
            .get_or_init(|| {
                Arc::new(EditInstanceIconUseCase::new(
                    self.storage().instance_storage.clone(),
                    self.icon_asset_reaper(),
                ))
            })
            .clone()
    }
    fn remove_instance_use_case(&self) -> Arc<dyn RemoveInstanceUseCasePort> {
        self.cache
            .remove_instance_uc
            .get_or_init(|| {
                Arc::new(
                    RemoveInstanceUseCase::new(
                        self.storage().instance_storage.clone(),
                        self.instance_watcher_service().clone(),
                        self.storage().instance_file_service.clone(),
                        self.storage().pack_storage.clone(),
                        self.instance_locks.clone(),
                        self.icon_asset_reaper(),
                        self.running_game_service(),
                    )
                    .with_cancellations(self.install_cancellations.clone()),
                )
            })
            .clone()
    }
    // Not cached: its executor's downloader serves one update.
    fn update_instance_use_case(&self) -> Arc<dyn UpdateInstanceUseCasePort> {
        Arc::new(UpdateInstanceUseCase::new(
            self.storage().instance_storage.clone(),
            self.updaters_registry().clone(),
            self.content_provider_registry().clone(),
            self.install_plan_executor(),
            self.instance_install_service(),
            self.instance_locks.clone(),
            self.running_game_service(),
            self.storage().delivered_file_storage.clone(),
            self.storage().pack_copy_service.clone(),
            self.list_pack_files_use_case(),
            self.apply_pack_report(),
        ))
    }
    fn check_pack_update_use_case(&self) -> Arc<dyn CheckPackUpdateUseCasePort> {
        Arc::new(CheckPackUpdateUseCase::new(
            self.storage().instance_storage.clone(),
            self.content_provider_registry().clone(),
        ))
    }
    fn list_pack_files_use_case(&self) -> Arc<dyn ListPackFilesUseCasePort> {
        Arc::new(ListPackFilesUseCase::new(
            self.storage().content_file_service.clone(),
            self.storage().pack_copy_service.clone(),
            self.storage().delivered_file_storage.clone(),
            self.location_info(),
        ))
    }
    fn choose_pack_files_use_case(&self) -> Arc<dyn ChoosePackFilesUseCasePort> {
        Arc::new(ChoosePackFilesUseCase::new(
            self.storage().content_file_service.clone(),
            self.storage().pack_copy_service.clone(),
            self.storage().delivered_file_storage.clone(),
            self.instance_locks.clone(),
            self.running_game_service(),
            self.location_info(),
        ))
    }
}

impl InstanceLifecyclePort for AetherContainer {
    fn import_instance_use_case(&self) -> Arc<dyn ImportInstanceUseCasePort> {
        Arc::new(ImportInstanceUseCase::new(
            self.importers_registry().clone(),
            self.storage().instance_storage.clone(),
        ))
    }
    fn list_importers_use_case(&self) -> Arc<dyn ListImportersUseCasePort> {
        Arc::new(ListImportersUseCase::new(self.importers_registry().clone()))
    }
    fn list_optional_pack_files_use_case(&self) -> Arc<dyn ListOptionalPackFilesUseCasePort> {
        Arc::new(ListOptionalPackFilesUseCase::new(
            self.storage().instance_storage.clone(),
            self.importers_registry().clone(),
            self.updaters_registry().clone(),
            self.content_provider_registry().clone(),
        ))
    }
    fn launch_cancellations(&self) -> Arc<LaunchCancellations> {
        self.launch_cancellations.clone()
    }
    fn stop_instance_use_case(&self) -> Arc<dyn StopInstanceUseCasePort> {
        Arc::new(StopInstanceUseCase::new(
            self.launch_cancellations.clone(),
            self.storage().process_storage.clone(),
        ))
    }
    fn launch_instance_with_active_account_use_case(
        &self,
    ) -> Arc<dyn LaunchInstanceWithActiveAccountUseCasePort> {
        Arc::new(LaunchInstanceWithActiveAccountUseCase::new(
            self.storage().credentials_storage.clone(),
            self.launch_instance_use_case(),
        ))
    }
}

impl ContentManagementPort for AetherContainer {
    fn change_content_state_use_case(&self) -> Arc<dyn ChangeContentStateUseCasePort> {
        Arc::new(ChangeContentStateUseCase::new(
            self.event_emitter().clone(),
            self.storage().content_file_service.clone(),
            self.instance_locks.clone(),
        ))
    }
    fn import_content_use_case(&self) -> Arc<dyn ImportContentUseCasePort> {
        Arc::new(ImportContentUseCase::new(
            self.event_emitter().clone(),
            self.storage().pack_storage.clone(),
            self.location_info().clone(),
            self.instance_locks.clone(),
        ))
    }
    fn list_content_use_case(&self) -> Arc<dyn ListContentUseCasePort> {
        Arc::new(ListContentUseCase::new(
            self.storage().pack_storage.clone(),
            self.location_info().clone(),
            self.content_metadata.clone(),
            self.instance_locks.clone(),
        ))
    }
    fn locate_content_file_use_case(&self) -> Arc<dyn LocateContentFileUseCasePort> {
        Arc::new(LocateContentFileUseCase::new(
            self.storage().content_file_service.clone(),
            self.location_info().clone(),
        ))
    }
    fn remove_content_use_case(&self) -> Arc<dyn RemoveContentUseCasePort> {
        Arc::new(RemoveContentUseCase::new(
            self.event_emitter().clone(),
            self.storage().pack_storage.clone(),
            self.storage().content_file_service.clone(),
            self.instance_locks.clone(),
        ))
    }
}

impl ContentProviderPort for AetherContainer {
    fn search_content_use_case(&self) -> Arc<dyn SearchContentUseCasePort> {
        Arc::new(SearchContentUseCase::new(
            self.content_provider_registry().clone(),
        ))
    }
    fn get_search_capabilities_use_case(&self) -> Arc<dyn GetSearchCapabilitiesUseCasePort> {
        Arc::new(GetSearchCapabilitiesUseCase::new(
            self.content_provider_registry().clone(),
        ))
    }
    fn get_content_use_case(&self) -> Arc<dyn GetContentUseCasePort> {
        Arc::new(GetContentUseCase::new(
            self.content_provider_registry().clone(),
        ))
    }
    fn content_installs(&self) -> Arc<ContentInstalls> {
        self.content_installs.clone()
    }
    fn install_content_use_case(&self) -> Arc<dyn InstallContentUseCasePort> {
        let inner: Arc<dyn InstallContentUseCasePort> = Arc::new(InstallContentUseCase::new(
            self.storage().pack_storage.clone(),
            self.content_provider_registry().clone(),
            self.storage().instance_storage.clone(),
            self.install_plan_executor(),
            self.content_dependencies(),
            self.storage().content_file_service.clone(),
            self.instance_locks.clone(),
        ));
        Arc::new(TrackedContentInstall::new(
            Arc::new(Leased::new(inner, self.activity_gate.clone())),
            self.content_installs.clone(),
            self.event_emitter().clone(),
        ))
    }
    fn preview_content_install_use_case(&self) -> Arc<dyn PreviewContentInstallUseCasePort> {
        Arc::new(PreviewContentInstallUseCase::new(
            self.storage().pack_storage.clone(),
            self.content_provider_registry().clone(),
            self.content_dependencies(),
        ))
    }
    fn find_content_dependents_use_case(&self) -> Arc<dyn FindContentDependentsUseCasePort> {
        Arc::new(FindContentDependentsUseCase::new(
            self.storage().pack_storage.clone(),
            self.content_provider_registry().clone(),
            self.storage().content_file_service.clone(),
            self.storage().content_metadata_cache.clone(),
        ))
    }
    fn link_content_sources_use_case(&self) -> Arc<dyn LinkContentSourcesUseCasePort> {
        Arc::new(LinkContentSourcesUseCase::new(
            self.content_provider_registry().clone(),
            self.platform_selection(),
            self.storage().instance_storage.clone(),
            self.storage().pack_storage.clone(),
            self.storage().content_file_service.clone(),
            self.instance_locks.clone(),
            self.install_cancellations.clone(),
            self.progress_service(),
            self.event_emitter(),
        ))
    }
    fn unlink_content_source_use_case(&self) -> Arc<dyn UnlinkContentSourceUseCasePort> {
        Arc::new(UnlinkContentSourceUseCase::new(
            self.event_emitter(),
            self.storage().instance_storage.clone(),
            self.storage().pack_storage.clone(),
            self.instance_locks.clone(),
        ))
    }
    fn install_plan_executor(&self) -> Arc<dyn InstallPlanExecutorPort> {
        Arc::new(
            InstallPlanExecutor::new(
                self.content_provider_registry().clone(),
                self.platform_selection(),
                self.storage().instance_storage.clone(),
                self.create_instance_use_case(),
                self.change_instance_game_use_case(),
                self.minecraft_install_use_case(),
                Arc::new(ProviderContentDownloader::new(
                    self.params.request_client.clone(),
                    self.plugins().registry.clone(),
                    self.plugin_settings_storage(),
                    self.fetch_semaphore(),
                    self.progress_service(),
                    self.content_limits(),
                    self.sandbox_limits(),
                )),
                self.storage().content_file_service.clone(),
                self.storage().pack_storage.clone(),
                self.storage().delivered_file_storage.clone(),
                self.storage().pack_copy_service.clone(),
                self.location_info(),
                self.progress_service(),
                self.remove_instance_use_case(),
                self.storage().content_metadata_cache.clone(),
                self.content_limits(),
            )
            .with_cancellations(self.install_cancellations.clone()),
        )
    }
    fn check_content_compatibility_use_case(
        &self,
    ) -> Arc<dyn CheckContentCompatibilityUseCasePort> {
        Arc::new(CheckContentCompatibilityUseCase::new(
            self.content_provider_registry().clone(),
            self.storage().instance_storage.clone(),
        ))
    }
    fn get_content_version_use_case(&self) -> Arc<dyn GetContentVersionUseCasePort> {
        Arc::new(GetContentVersionUseCase::new(
            self.content_provider_registry().clone(),
        ))
    }
    fn list_content_versions_use_case(&self) -> Arc<dyn ListContentVersionsUseCasePort> {
        Arc::new(ListContentVersionsUseCase::new(
            self.content_provider_registry().clone(),
        ))
    }
    fn list_providers_use_case(&self) -> Arc<dyn ListProvidersUseCasePort> {
        Arc::new(ListProvidersUseCase::new(
            self.content_provider_registry().clone(),
        ))
    }
}

impl InstanceServicesPort for AetherContainer {
    fn instance_install_service(&self) -> Arc<dyn InstanceInstallService> {
        self.instance_install_service()
    }
    fn instance_launch_service(&self) -> Arc<dyn InstanceLaunchService> {
        self.launch_instance_use_case()
    }
    fn instance_watcher_service(&self) -> Arc<dyn InstanceWatcherService> {
        self.instance_watcher_service().clone()
    }
    fn instance_file_service(&self) -> Arc<dyn InstanceFileService> {
        self.storage().instance_file_service.clone()
    }
    fn content_file_service(&self) -> Arc<dyn ContentFileService> {
        self.storage().content_file_service.clone()
    }
}

impl ProcessFeature for AetherContainer {
    fn kill_process_use_case(&self) -> Arc<dyn KillProcessUseCasePort> {
        Arc::new(KillProcessUseCase::new(
            self.storage().process_storage.clone(),
        ))
    }
    fn list_process_metadata_use_case(&self) -> Arc<dyn ListProcessMetadataUseCasePort> {
        Arc::new(ListProcessMetadataUseCase::new(
            self.storage().process_storage.clone(),
        ))
    }
    fn process_start_service(&self) -> Arc<dyn ProcessStartService> {
        self.process_start_service()
    }
    fn track_process_service(&self) -> Arc<dyn TrackProcessService> {
        self.track_process_service()
    }
    fn manage_process_service(&self) -> Arc<dyn ManageProcessService> {
        self.manage_process_service()
    }
    fn running_game_service(&self) -> Arc<dyn RunningGameService> {
        self.running_game_service()
    }
    fn restart_service(&self) -> Arc<dyn RestartService> {
        Arc::new(PrepareRestartUseCase::new(
            self.launch_gate.clone(),
            self.running_game_service(),
        ))
    }
    fn adopt_game_processes_use_case(&self) -> Arc<dyn AdoptGameProcessesUseCasePort> {
        Arc::new(AdoptGameProcessesUseCase::new(
            self.storage().process_storage.clone(),
            self.storage().process_record_storage.clone(),
            self.params.process_probe.clone(),
            self.manage_process_service(),
            self.event_emitter(),
            self.storage().instance_storage.clone(),
            self.list_game_log_sources_use_case(),
            self.game_log_tail(),
            self.skipped_hook_notices(),
        ))
    }
    fn take_skipped_hook_notices_use_case(&self) -> Arc<dyn TakeSkippedHookNoticesUseCasePort> {
        self.skipped_hook_notices()
    }
}

impl GameLogFeature for AetherContainer {
    fn list_game_log_sources_use_case(&self) -> Arc<dyn ListGameLogSourcesUseCasePort> {
        Arc::new(ListGameLogSourcesUseCase::new(self.game_log_store()))
    }
    fn read_game_log_use_case(&self) -> Arc<dyn ReadGameLogUseCasePort> {
        Arc::new(ReadGameLogUseCase::new(self.game_log_store()))
    }
}

impl AetherContainer {
    fn game_log_tail(&self) -> Arc<dyn GameLogTailService> {
        Arc::new(FsGameLogTail::new(
            self.location_info().clone(),
            self.event_emitter(),
        ))
    }

    fn game_log_store(&self) -> Arc<dyn GameLogStore> {
        Arc::new(FsGameLogStore::new(self.location_info().clone()))
    }
}

impl PluginsFeature for AetherContainer {
    fn check_for_plugin_updates_use_case(&self) -> Arc<dyn CheckForPluginUpdatesUseCasePort> {
        Arc::new(CheckForPluginUpdatesUseCase::new(
            self.plugins().source_storage.clone(),
            self.plugins().provider_factory.clone(),
        ))
    }
    fn edit_plugin_settings_use_case(&self) -> Arc<dyn EditPluginSettingsUseCasePort> {
        Arc::new(EditPluginSettingsUseCase::new(
            self.plugins().registry.clone(),
            self.plugin_settings_storage(),
            self.location_info(),
            self.writable_folders(),
        ))
    }
    fn enable_plugin_use_case(&self) -> Arc<dyn EnablePluginUseCasePort> {
        Arc::new(EnablePluginUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().loader_registry.clone(),
            self.plugin_settings_storage(),
            self.storage().settings_storage.clone(),
            self.plugins().storage.clone(),
            self.plugin_consents(),
        ))
    }
    fn force_enable_plugin_use_case(&self) -> Arc<dyn ForceEnablePluginUseCasePort> {
        Arc::new(ForceEnablePluginUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().loader_registry.clone(),
            self.plugin_settings_storage(),
            self.storage().settings_storage.clone(),
            self.plugins().storage.clone(),
            self.plugin_consents(),
        ))
    }
    fn reload_plugin_use_case(&self) -> Arc<dyn ReloadPluginUseCasePort> {
        Arc::new(ReloadPluginUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().loader_registry.clone(),
            self.plugin_settings_storage(),
            self.storage().settings_storage.clone(),
            self.plugins().storage.clone(),
            self.plugin_consents(),
        ))
    }
    fn get_plugin_api_version_use_case(&self) -> Arc<dyn GetPluginApiVersionUseCasePort> {
        Arc::new(GetPluginApiVersionUseCase::default())
    }
    fn get_plugin_dto_use_case(&self) -> Arc<dyn GetPluginDtoUseCasePort> {
        Arc::new(GetPluginDtoUseCase::new(
            self.plugins().registry.clone(),
            self.plugin_settings_storage(),
            self.plugin_installs(),
        ))
    }
    fn get_plugin_readme_use_case(&self) -> Arc<dyn GetPluginReadmeUseCasePort> {
        Arc::new(GetPluginReadmeUseCase::new(self.plugins().storage.clone()))
    }
    fn get_plugin_settings_use_case(&self) -> Arc<dyn GetPluginSettingsUseCasePort> {
        Arc::new(GetPluginSettingsUseCase::new(
            self.plugins().settings_on_disk.clone(),
            self.plugin_consents(),
            self.writable_folders(),
        ))
    }
    fn grant_plugin_folder_access_use_case(&self) -> Arc<dyn GrantPluginFolderAccessUseCasePort> {
        Arc::new(GrantPluginFolderAccessUseCase::new(
            self.plugins().registry.clone(),
            self.plugin_settings_storage(),
            self.reload_plugin_use_case(),
            self.location_info(),
            self.writable_folders(),
        ))
    }
    fn grant_plugin_host_access_use_case(&self) -> Arc<dyn GrantPluginHostAccessUseCasePort> {
        Arc::new(GrantPluginHostAccessUseCase::new(
            self.plugins().registry.clone(),
            self.plugin_settings_storage(),
        ))
    }
    fn grant_plugin_local_host_access_use_case(
        &self,
    ) -> Arc<dyn GrantPluginLocalHostAccessUseCasePort> {
        Arc::new(GrantPluginLocalHostAccessUseCase::new(
            self.plugins().registry.clone(),
            self.plugin_settings_storage(),
        ))
    }
    fn import_plugin_use_case(&self) -> Arc<dyn ImportPluginUseCasePort> {
        Arc::new(ImportPluginUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().settings_on_disk.clone(),
            self.plugins().extractor.clone(),
            self.plugins().storage.clone(),
            self.plugins().source_storage.clone(),
            self.plugin_verification_storage(),
            self.sync_plugins_service(),
            self.storage().settings_storage.clone(),
            self.location_info(),
            self.plugin_consents(),
            self.plugin_installs(),
        ))
    }
    fn preview_plugin_import_use_case(&self) -> Arc<dyn PreviewPluginImportUseCasePort> {
        Arc::new(PreviewPluginImportUseCase::new(
            self.plugins().extractor.clone(),
            self.replacement_reader(),
            self.location_info(),
        ))
    }
    fn list_plugins_dto_use_case(&self) -> Arc<dyn ListPluginsDtoUseCasePort> {
        Arc::new(ListPluginsDtoUseCase::new(
            self.plugins().registry.clone(),
            self.plugin_settings_storage(),
            self.plugin_installs(),
        ))
    }
    fn list_skipped_plugin_dirs_use_case(&self) -> Arc<dyn ListSkippedPluginDirsUseCasePort> {
        Arc::new(ListSkippedPluginDirsUseCase::new(
            self.plugins().storage.clone(),
        ))
    }
    fn remove_plugin_use_case(&self) -> Arc<dyn RemovePluginUseCasePort> {
        Arc::new(RemovePluginUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().storage.clone(),
            self.disable_plugin_service(),
            self.sync_plugins_service(),
        ))
    }
    fn install_plugin_from_provider_use_case(
        &self,
    ) -> Arc<dyn InstallPluginFromProviderUseCasePort> {
        Arc::new(InstallPluginFromProviderUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().extractor.clone(),
            self.plugins().storage.clone(),
            self.plugins().source_storage.clone(),
            self.plugins().verification_storage.clone(),
            self.plugins().settings_on_disk.clone(),
            self.plugins().provider_factory.clone(),
            self.sync_plugins_service(),
            self.release_archive_cache(),
            self.storage().settings_storage.clone(),
            self.plugin_consents(),
            self.plugin_installs(),
        ))
    }
    fn preview_plugin_release_use_case(&self) -> Arc<dyn PreviewPluginReleaseUseCasePort> {
        Arc::new(PreviewPluginReleaseUseCase::new(
            self.plugins().extractor.clone(),
            self.plugins().provider_factory.clone(),
            self.release_archive_cache(),
            self.replacement_reader(),
            self.plugin_installs(),
        ))
    }
    fn list_plugin_releases_use_case(&self) -> Arc<dyn ListPluginReleasesUseCasePort> {
        Arc::new(ListPluginReleasesUseCase::new(
            self.plugins().provider_factory.clone(),
            self.release_archive_cache(),
        ))
    }
    fn update_plugin_use_case(&self) -> Arc<dyn UpdatePluginUseCasePort> {
        Arc::new(UpdatePluginUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().extractor.clone(),
            self.plugins().storage.clone(),
            self.plugins().source_storage.clone(),
            self.plugins().verification_storage.clone(),
            self.plugins().settings_on_disk.clone(),
            self.plugins().provider_factory.clone(),
            self.sync_plugins_service(),
            self.release_archive_cache(),
            self.plugin_consents(),
            self.plugin_installs(),
            self.storage().settings_storage.clone(),
        ))
    }
    fn preview_plugin_permissions_use_case(&self) -> Arc<dyn PreviewPluginPermissionsUseCasePort> {
        Arc::new(PreviewPluginPermissionsUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().storage.clone(),
            self.plugins().settings_on_disk.clone(),
            self.plugin_consents(),
        ))
    }
    fn confirm_plugin_permissions_use_case(&self) -> Arc<dyn ConfirmPluginPermissionsUseCasePort> {
        Arc::new(ConfirmPluginPermissionsUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().storage.clone(),
            self.plugins().settings_on_disk.clone(),
            self.plugin_consents(),
        ))
    }
    fn decline_new_plugin_access_use_case(&self) -> Arc<dyn DeclineNewPluginAccessUseCasePort> {
        Arc::new(DeclineNewPluginAccessUseCase::new(
            self.plugins().registry.clone(),
            self.plugins().storage.clone(),
            self.plugins().settings_on_disk.clone(),
            self.plugins().settings_editor.clone(),
            self.plugin_consents(),
        ))
    }
    fn preview_plugin_update_use_case(&self) -> Arc<dyn PreviewPluginUpdateUseCasePort> {
        Arc::new(PreviewPluginUpdateUseCase::new(
            self.plugins().extractor.clone(),
            self.plugins().storage.clone(),
            self.plugins().source_storage.clone(),
            self.plugins().provider_factory.clone(),
            self.release_archive_cache(),
            self.replacement_reader(),
            self.plugin_installs(),
        ))
    }
    fn plugin_registry(&self) -> Arc<PluginRegistry> {
        self.plugins().registry.clone()
    }
    fn plugin_loader_registry(&self) -> Arc<PluginLoaderRegistry> {
        self.plugins().loader_registry.clone()
    }
    fn plugin_provider_factory(&self) -> Arc<PluginProviderFactory> {
        self.plugins().provider_factory.clone()
    }
    fn release_archive_cache(&self) -> Arc<ReleaseArchiveCache> {
        self.cache.release_archive_cache.clone()
    }
    fn plugin_source_storage(&self) -> Arc<dyn PluginSourceStorage> {
        self.plugins().source_storage.clone()
    }
    fn plugin_verification_storage(&self) -> Arc<dyn PluginVerificationStorage> {
        self.plugins().verification_storage.clone()
    }
    fn plugin_loader(&self) -> Option<Arc<dyn PluginLoader>> {
        self.plugins()
            .loader_registry
            .get(&LoadConfigType::Extism)
            .ok()
            .cloned()
    }
    fn plugin_storage(&self) -> Arc<dyn PluginStorage> {
        self.plugins().storage.clone()
    }
    fn plugin_settings_storage(&self) -> Arc<dyn PluginSettingsStorage> {
        Arc::new(ConsentedPluginSettings::new(
            self.plugins().settings_on_disk.clone(),
            self.plugin_consents(),
        ))
    }
    fn plugin_extractor(&self) -> Arc<dyn PluginExtractor> {
        self.plugins().extractor.clone()
    }
    fn command_approver(&self) -> Arc<dyn CommandApprover> {
        self.plugins().command_approver.clone()
    }
    fn sync_plugins_service(&self) -> Arc<dyn PluginSyncService> {
        self.sync_plugins_service()
    }
    fn disable_plugin_service(&self) -> Arc<dyn PluginDisableService> {
        self.disable_plugin_service()
    }
}

impl EventsFeature for AetherContainer {
    fn list_progress_bars_use_case(&self) -> Arc<dyn ListProgressBarsUseCasePort> {
        Arc::new(ListProgressBarsUseCase::new(
            self.progress_bar_storage().clone(),
        ))
    }
    fn cancel_progress_use_case(&self) -> Arc<dyn CancelProgressUseCasePort> {
        Arc::new(CancelProgressUseCase::new(self.progress_service().clone()))
    }
    fn event_emitter(&self) -> Arc<dyn EventEmitter<Event>> {
        self.event_emitter().clone()
    }
    fn progress_service(&self) -> Arc<dyn ProgressService> {
        self.progress_service().clone()
    }
}
