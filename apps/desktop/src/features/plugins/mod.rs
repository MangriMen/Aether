pub(crate) mod infra;

// Facade: explicit re-exports (Rule 4.3)
pub(crate) use infra::tauri::commands::get_specta_commands;
pub use infra::tauri::commands::get_specta_events;
pub(crate) use infra::tauri::commands::init;
pub use infra::tauri::dtos::AllowedPathRejectionDto;
pub use infra::tauri::dtos::ApiConfigDto;
pub use infra::tauri::dtos::ConfirmedPluginUpdateDto;
pub use infra::tauri::dtos::EditPluginSettingsDto;
pub use infra::tauri::dtos::FolderAccessDto;
pub use infra::tauri::dtos::HostAccessDto;
pub use infra::tauri::dtos::HostFunctionRiskDto;
pub use infra::tauri::dtos::LoadConfigDto;
pub use infra::tauri::dtos::LoadConfigTypeDto;
pub use infra::tauri::dtos::PathMappingDto;
pub use infra::tauri::dtos::PluginCapabilitiesDto;
pub use infra::tauri::dtos::PluginContentProviderCapabilityDto;
pub use infra::tauri::dtos::PluginEventDto;
pub use infra::tauri::dtos::PluginImporterCapabilityDto;
pub use infra::tauri::dtos::PluginManifestDto;
pub use infra::tauri::dtos::PluginMetadataDto;
pub use infra::tauri::dtos::PluginReleaseListingDto;
pub use infra::tauri::dtos::PluginSettingsDto;
pub use infra::tauri::dtos::PluginSettingsViewDto;
pub use infra::tauri::dtos::PluginSourceDto;
pub use infra::tauri::dtos::PluginUpdateInfoDto;
pub use infra::tauri::dtos::PluginUpdatePreviewDto;
pub use infra::tauri::dtos::PluginUpdaterCapabilityDto;
pub use infra::tauri::dtos::ProviderHandlersDto;
pub use infra::tauri::dtos::RuntimeConfigDto;
pub use infra::tauri::dtos::{AllowedHostEntryRejectionDto, AllowedHostRejectionDto};
pub use infra::tauri::dtos::{CommandAnswerDto, PendingCommandApprovalDto};
pub use infra::tauri::dtos::{PluginDto, SkippedPluginDirDto};
pub use infra::tauri::dtos::{
    PluginImportPreviewDto, PluginInstallOutcomeDto, PluginInstallPreviewDto,
    PluginPermissionsPreviewDto,
};
pub use infra::tauri::dtos::{PluginProviderDto, PluginSourceTypeDto};
