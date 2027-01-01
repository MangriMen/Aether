mod app;
mod domain;
pub mod infra;

#[cfg(test)]
mod tests;

#[cfg(test)]
pub(crate) mod test_support;

#[cfg(test)]
pub(crate) use app::RepositoryArchive;
#[cfg(test)]
pub(crate) use domain::classify_host_function;
pub use domain::{
    AllowedHostChange, AllowedHostEntryRejection, AllowedHostRejection, AllowedPath,
    AllowedPathInput, AllowedPathRejection, ApiConfig, CapabilityChange, CapabilityKind,
    CommandApproval, CommandApprovalAnswer, CommandApprovalRefusal, CommandApprovalRequest,
    CommandGrant, CommandIdentity, CommandJar, CommandLine, ConfirmedPluginUpdate,
    HostFunctionChange, HostFunctionRisk, IgnoredAllowedPath, InvalidLocalHost, JarLaunch,
    LoadConfig, LoadConfigType, LocalHost, ManifestError, ManifestFormatError, OnceOnlyReason,
    PathMapping, PendingCommandApproval, PluginCallError, PluginCapabilities, PluginCommandError,
    PluginConsent, PluginContentProviderCapability, PluginDownloadError, PluginError,
    PluginHttpError, PluginImportPreview, PluginImporterCapability, PluginInstall,
    PluginInstallOutcome, PluginInstallPreview, PluginLoadFailure, PluginManifest,
    PluginManifestPreview, PluginMetadata, PluginOrigin, PluginPermissionsPreview,
    PluginProviderError, PluginProviderInfo, PluginReleaseListing, PluginReleasePreview,
    PluginReplacement, PluginSettings, PluginSettingsView, PluginSource, PluginSourceType,
    PluginUpdateDiff, PluginUpdatePreview, PluginUpdateSource, PluginUpdaterCapability,
    ProviderFailure, ProviderHandlers, ProviderPluginPreview, ProviderReleaseInfo,
    ProviderUpdateInfo, ReplacedPlugin, ReplacedSourceStatus, RuntimeConfig, SkippedPluginDir,
    SkippedPluginDirReason, UpdateSourceStatus, host_function_risks, is_wide_allowed_host,
    manifest_names_other_jars, parse_jar_launch,
};
pub(crate) use domain::{
    ArchiveMetadata, ArgumentName, AsCapabilityMetadata, Compatibility, CoreMount, DeliveredPlugin,
    ExtractedPlugin, FolderMounts, GrantableHost, PLUGIN_API_VERSION, PLUGIN_CACHE_MOUNT, Plugin,
    PluginCheckCompatibilityParams, PluginContent, PluginHandle, PluginHosts, PluginInstance,
    PluginInternalEvent, PluginPath, PluginState, PluginStateReason, PluginVerification,
    UserAction, core_folders, effective_allowed_hosts, is_blocked_ip, is_filesystem_root,
    is_host_allowed, leads_out_of_bounds, names_in_argument, partition_mountable, path_name,
    to_wasi_path, validate_allowed_host_entry, wide_allowed_hosts, writable_folders,
};

pub use app::{
    ApiConfigDto, CapabilityMetadataDto, CommandApprover, ContentProviderCapabilityMetadataDto,
    DownloadedArchive, EditPluginSettings, FolderAccess, HostAccess, ImporterCapabilityMetadataDto,
    LoadConfigDto, PathMappingDto, PendingCommandApprovals, PluginCapabilitiesDto,
    PluginConsentRecords, PluginConsentStorage, PluginContentProviderCapabilityDto, PluginDto,
    PluginDtoState, PluginExtractor, PluginImporterCapabilityDto, PluginInstallRecords,
    PluginInstallStorage, PluginLoader, PluginLoaderRegistry, PluginManifestDto, PluginMetadataDto,
    PluginProvider, PluginProviderFactory, PluginRegistry, PluginSettingsEditor,
    PluginSettingsStorage, PluginSourceStorage, PluginStateReasonDto, PluginStorage,
    PluginUpdaterCapabilityDto, PluginVerificationStorage, PluginsFeature, ProviderHandlersDto,
    RuntimeConfigDto, UpdaterCapabilityMetadataDto, WritableFolderStorage, clean_plugin_archives,
    download_to_temp_file, record_plugin_verification,
};
pub(crate) use app::{
    CheckForPluginUpdatesUseCase, CheckForPluginUpdatesUseCasePort,
    ConfirmPluginPermissionsUseCase, ConfirmPluginPermissionsUseCasePort, ConsentedPluginSettings,
    DeclineNewPluginAccessUseCase, DeclineNewPluginAccessUseCasePort, DisablePluginUseCase,
    EditPluginSettingsUseCase, EditPluginSettingsUseCasePort, EnablePluginUseCase,
    EnablePluginUseCasePort, ForceEnablePluginUseCase, ForceEnablePluginUseCasePort,
    GetPluginApiVersionUseCase, GetPluginApiVersionUseCasePort, GetPluginDtoUseCase,
    GetPluginDtoUseCasePort, GetPluginReadmeUseCase, GetPluginReadmeUseCasePort,
    GetPluginSettingsUseCase, GetPluginSettingsUseCasePort, GrantPluginFolderAccessUseCase,
    GrantPluginFolderAccessUseCasePort, GrantPluginHostAccessUseCase,
    GrantPluginHostAccessUseCasePort, GrantPluginLocalHostAccessUseCase,
    GrantPluginLocalHostAccessUseCasePort, ImportPluginUseCase, ImportPluginUseCasePort,
    InstallPluginFromProviderUseCase, InstallPluginFromProviderUseCasePort,
    ListPluginReleasesUseCase, ListPluginReleasesUseCasePort, ListPluginsDtoUseCase,
    ListPluginsDtoUseCasePort, ListSkippedPluginDirsUseCase, ListSkippedPluginDirsUseCasePort,
    PluginConsents, PluginDisableService, PluginInstalls, PluginSyncService,
    PreviewPluginImportUseCase, PreviewPluginImportUseCasePort, PreviewPluginPermissionsUseCase,
    PreviewPluginPermissionsUseCasePort, PreviewPluginReleaseUseCase,
    PreviewPluginReleaseUseCasePort, PreviewPluginUpdateUseCase, PreviewPluginUpdateUseCasePort,
    ReleaseArchiveCache, ReloadPluginUseCase, ReloadPluginUseCasePort, RemovePluginUseCase,
    RemovePluginUseCasePort, ReplacementReader, SyncPluginsUseCase, UpdatePluginUseCase,
    UpdatePluginUseCasePort, WritableFolders, clean_import_snapshots, lending_instance_lock,
    lent_instance_lock,
};
