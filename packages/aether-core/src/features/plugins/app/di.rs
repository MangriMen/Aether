use std::sync::Arc;

use crate::features::plugins::app::ports::{
    CheckForPluginUpdatesUseCasePort, CommandApprover, ConfirmPluginPermissionsUseCasePort,
    DeclineNewPluginAccessUseCasePort, EditPluginSettingsUseCasePort, EnablePluginUseCasePort,
    ForceEnablePluginUseCasePort, GetPluginApiVersionUseCasePort, GetPluginDtoUseCasePort,
    GetPluginReadmeUseCasePort, GetPluginSettingsUseCasePort, GrantPluginFolderAccessUseCasePort,
    GrantPluginHostAccessUseCasePort, GrantPluginLocalHostAccessUseCasePort,
    ImportPluginUseCasePort, InstallPluginFromProviderUseCasePort, ListPluginReleasesUseCasePort,
    ListPluginsDtoUseCasePort, ListSkippedPluginDirsUseCasePort, PluginDisableService,
    PluginExtractor, PluginLoader, PluginSettingsStorage, PluginSourceStorage, PluginStorage,
    PluginSyncService, PluginVerificationStorage, PreviewPluginImportUseCasePort,
    PreviewPluginPermissionsUseCasePort, PreviewPluginReleaseUseCasePort,
    PreviewPluginUpdateUseCasePort, ReloadPluginUseCasePort, RemovePluginUseCasePort,
    UpdatePluginUseCasePort,
};
use crate::features::plugins::app::services::{PluginLoaderRegistry, PluginRegistry};
use crate::features::plugins::app::{PluginProviderFactory, ReleaseArchiveCache};

/// Extension trait providing access to all plugins feature use cases and services.
///
/// Implemented on the core dependency injection container to expose
/// plugins-specific functionality in a centralized manner.
pub trait PluginsFeature {
    // ── Use cases (via port traits) ──
    fn check_for_plugin_updates_use_case(&self) -> Arc<dyn CheckForPluginUpdatesUseCasePort>;
    fn edit_plugin_settings_use_case(&self) -> Arc<dyn EditPluginSettingsUseCasePort>;
    fn enable_plugin_use_case(&self) -> Arc<dyn EnablePluginUseCasePort>;
    fn force_enable_plugin_use_case(&self) -> Arc<dyn ForceEnablePluginUseCasePort>;
    fn get_plugin_api_version_use_case(&self) -> Arc<dyn GetPluginApiVersionUseCasePort>;
    fn get_plugin_dto_use_case(&self) -> Arc<dyn GetPluginDtoUseCasePort>;
    fn get_plugin_readme_use_case(&self) -> Arc<dyn GetPluginReadmeUseCasePort>;
    fn get_plugin_settings_use_case(&self) -> Arc<dyn GetPluginSettingsUseCasePort>;
    fn grant_plugin_folder_access_use_case(&self) -> Arc<dyn GrantPluginFolderAccessUseCasePort>;
    fn grant_plugin_host_access_use_case(&self) -> Arc<dyn GrantPluginHostAccessUseCasePort>;
    fn grant_plugin_local_host_access_use_case(
        &self,
    ) -> Arc<dyn GrantPluginLocalHostAccessUseCasePort>;
    fn import_plugin_use_case(&self) -> Arc<dyn ImportPluginUseCasePort>;
    fn preview_plugin_import_use_case(&self) -> Arc<dyn PreviewPluginImportUseCasePort>;
    fn install_plugin_from_provider_use_case(
        &self,
    ) -> Arc<dyn InstallPluginFromProviderUseCasePort>;
    fn preview_plugin_release_use_case(&self) -> Arc<dyn PreviewPluginReleaseUseCasePort>;
    fn preview_plugin_update_use_case(&self) -> Arc<dyn PreviewPluginUpdateUseCasePort>;
    fn preview_plugin_permissions_use_case(&self) -> Arc<dyn PreviewPluginPermissionsUseCasePort>;
    fn confirm_plugin_permissions_use_case(&self) -> Arc<dyn ConfirmPluginPermissionsUseCasePort>;
    fn decline_new_plugin_access_use_case(&self) -> Arc<dyn DeclineNewPluginAccessUseCasePort>;
    fn list_plugin_releases_use_case(&self) -> Arc<dyn ListPluginReleasesUseCasePort>;
    fn list_plugins_dto_use_case(&self) -> Arc<dyn ListPluginsDtoUseCasePort>;
    fn list_skipped_plugin_dirs_use_case(&self) -> Arc<dyn ListSkippedPluginDirsUseCasePort>;
    fn reload_plugin_use_case(&self) -> Arc<dyn ReloadPluginUseCasePort>;
    fn remove_plugin_use_case(&self) -> Arc<dyn RemovePluginUseCasePort>;
    fn update_plugin_use_case(&self) -> Arc<dyn UpdatePluginUseCasePort>;

    // ── Use cases (via service trait ports) ──
    fn disable_plugin_service(&self) -> Arc<dyn PluginDisableService>;
    fn sync_plugins_service(&self) -> Arc<dyn PluginSyncService>;

    // ── Services ──
    fn plugin_registry(&self) -> Arc<PluginRegistry>;
    fn plugin_loader_registry(&self) -> Arc<PluginLoaderRegistry>;
    fn plugin_provider_factory(&self) -> Arc<PluginProviderFactory>;
    fn release_archive_cache(&self) -> Arc<ReleaseArchiveCache>;

    // ── Ports ──
    fn plugin_source_storage(&self) -> Arc<dyn PluginSourceStorage>;
    fn plugin_verification_storage(&self) -> Arc<dyn PluginVerificationStorage>;
    fn plugin_loader(&self) -> Option<Arc<dyn PluginLoader>>;
    fn plugin_storage(&self) -> Arc<dyn PluginStorage>;
    /// The settings with only the access the user agreed to.
    fn plugin_settings_storage(&self) -> Arc<dyn PluginSettingsStorage>;
    fn plugin_extractor(&self) -> Arc<dyn PluginExtractor>;
    fn command_approver(&self) -> Arc<dyn CommandApprover>;
}
