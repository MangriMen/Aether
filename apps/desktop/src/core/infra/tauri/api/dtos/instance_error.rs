use aether_core::features::{
    instance::{
        InstanceError, InstanceField, InstanceGroupNameRejection, InstanceValidationErrorReason,
        PaginationField, PaginationRejection, StorageError,
    },
    minecraft::{GameVersionRejection, LoaderVersionIdRejection},
};
use aether_core::shared::safe_path::PathRejection;
use serde::Serialize;
use specta::Type;
use uuid::Uuid;

use super::{
    CauseDto, ContentDownloadReasonDto, ContentProviderReasonDto, FrontendError, PluginErrorDto,
};
use crate::features::instance::infra::{BrokenInstanceReasonDto, ContentTypeDto};

#[derive(Clone, Debug, Serialize, Type)]
#[serde(
    tag = "code",
    content = "payload",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum InstanceErrorDto {
    Storage {
        cause: CauseDto,
    },
    NotFound {
        instance_id: String,
    },
    GroupNotFound,
    GroupNameTaken {
        name: String,
    },
    InvalidGroupName {
        reason: GroupNameReasonDto,
    },
    InvalidRecord {
        instance_id: String,
        reason: BrokenInstanceReasonDto,
    },
    ContentProviderNotFound {
        plugin_id: String,
        capability_id: String,
    },
    CapabilityOperationError,
    InstanceStillInstalling {
        instance_id: String,
    },
    PackNotDelivered {
        instance_id: String,
    },
    InstanceAlreadyRunning {
        instance_id: String,
        process_id: Uuid,
    },
    PrelaunchCommandError {
        code: i32,
    },
    PrelaunchCommandTimeout {
        // Formatted before it crosses the boundary: no `u64` in bindings.
        seconds: String,
    },
    ValidationError {
        field: InstanceFieldDto,
        reason: InstanceValidationErrorReasonDto,
    },
    ImporterNotFound {
        importer_id: String,
    },
    ImportFailed {
        plugin_id: String,
        capability_id: String,
        cause: CauseDto,
    },
    PluginNotRunning {
        plugin_id: String,
    },
    CachesBeingCleared,
    ContentAlreadyInstalling {
        content_id: String,
    },
    IconTooLarge {
        // As for `FileTooLarge`, formatted before it crosses the boundary: no `u64` in bindings.
        limit: String,
    },
    IconNotSupported,
    Cancelled,
    PackInfoNotFound,
    UpdaterNotFound {
        modpack_id: String,
    },
    NotBroken {
        instance_id: String,
    },
    UnmanagedInstance {
        instance_id: String,
    },
    ContentDuplication {
        content_path: String,
    },
    ContentFilename {
        path: String,
    },
    PackFileNotFound {
        instance_id: String,
        content_path: String,
    },
    NotAContentFile {
        instance_id: String,
        content_path: String,
    },
    ContentStateChangeFailed {
        // The paths that did not change; the others did.
        paths: Vec<String>,
        // Why the first of them did not.
        cause: CauseDto,
    },
    InvalidRelativePath {
        path: String,
        reason: PathRejectionDto,
    },
    InvalidContentId {
        kind: String,
        value: String,
    },
    InvalidGameVersion {
        value: String,
        reason: GameVersionReasonDto,
    },
    InvalidPagination {
        field: PaginationFieldDto,
        // Formatted before it crosses the boundary: no `i64` in bindings.
        value: String,
        reason: PaginationReasonDto,
    },
    InvalidLoaderVersion {
        value: String,
        reason: LoaderVersionReasonDto,
    },
    PathEscapesInstance {
        path: String,
        instance_id: String,
    },
    PluginReadNotAllowed {
        path: String,
    },
    FileTooLarge {
        // Specta refuses to export `u64` to TypeScript, and these two only ever end up in an
        // error message, so they cross the boundary already formatted.
        path: String,
        size: String,
        limit: String,
    },
    ContentDownloadError {
        reason: ContentDownloadReasonDto,
    },
    ContentProviderError {
        reason: ContentProviderReasonDto,
    },
    ContentForGameVersionNotFound {
        game_version: String,
    },
    UnsupportedContentType {
        content_type: ContentTypeDto,
    },
    UnsupportedOperation {
        provider_id: String,
        operation: String,
    },
    PlatformProviderNotFound {
        platform: String,
    },
    PlatformProviderNotChosen {
        platform: String,
    },
    GameChangeNotAllowed {
        instance_id: String,
        provider_id: String,
        content_id: String,
    },
}

impl From<&InstanceError> for FrontendError {
    /// An error of another domain, wrapped by the instance one, is reported as its own: the
    /// frontend translates it by what failed, not by who was asking.
    fn from(value: &InstanceError) -> Self {
        match InstanceErrorDto::own(value) {
            Ok(dto) => Self::Instance(dto),
            Err(lifted) => *lifted,
        }
    }
}

impl From<&StorageError> for CauseDto {
    fn from(value: &StorageError) -> Self {
        match value {
            StorageError::Io(err) => err.into(),
            StorageError::SharedIo(err) => err.into(),
            StorageError::Database(err) => err.into(),
            StorageError::Other(source) => Self::of_source(source.as_ref()),
        }
    }
}

impl InstanceErrorDto {
    /// The DTO of an error the instance feature raises itself; an error of another domain it
    /// wraps comes back as that domain's own `FrontendError`.
    // One flat arm per variant; splitting an exhaustive mapping only hides which ones are covered.
    #[expect(clippy::too_many_lines, reason = "one arm per error variant")]
    fn own(value: &InstanceError) -> Result<Self, Box<FrontendError>> {
        Ok(match value {
            InstanceError::Storage(err) => Self::Storage { cause: err.into() },
            InstanceError::NotFound { instance_id } => Self::NotFound {
                instance_id: instance_id.clone(),
            },
            InstanceError::GroupNotFound => Self::GroupNotFound,
            InstanceError::GroupNameTaken { name } => Self::GroupNameTaken { name: name.clone() },
            InstanceError::InvalidGroupName { reason, .. } => Self::InvalidGroupName {
                reason: (*reason).into(),
            },
            InstanceError::InvalidRecord {
                instance_id,
                reason,
            } => Self::InvalidRecord {
                instance_id: instance_id.clone(),
                reason: reason.clone().into(),
            },
            InstanceError::ContentProviderNotFound {
                plugin_id,
                capability_id,
            } => Self::ContentProviderNotFound {
                plugin_id: plugin_id.clone(),
                capability_id: capability_id.clone(),
            },
            InstanceError::CapabilityOperationError => Self::CapabilityOperationError,
            InstanceError::InstanceStillInstalling { instance_id } => {
                Self::InstanceStillInstalling {
                    instance_id: instance_id.clone(),
                }
            }
            InstanceError::PackNotDelivered { instance_id } => Self::PackNotDelivered {
                instance_id: instance_id.clone(),
            },
            InstanceError::InstanceAlreadyRunning {
                instance_id,
                process_id,
            } => Self::InstanceAlreadyRunning {
                instance_id: instance_id.clone(),
                process_id: *process_id,
            },
            InstanceError::PrelaunchCommandError { code } => {
                Self::PrelaunchCommandError { code: *code }
            }
            InstanceError::PrelaunchCommandTimeout { seconds } => Self::PrelaunchCommandTimeout {
                seconds: seconds.to_string(),
            },
            InstanceError::ValidationError { field, reason } => Self::ValidationError {
                field: (*field).into(),
                reason: reason.clone().into(),
            },
            InstanceError::ImporterNotFound { importer_id } => Self::ImporterNotFound {
                importer_id: importer_id.clone(),
            },
            InstanceError::ImportFailed {
                plugin_id,
                capability_id,
                reason,
            } => Self::ImportFailed {
                plugin_id: plugin_id.clone(),
                capability_id: capability_id.clone(),
                // The importer is a plugin: its text is not ours to categorize.
                cause: CauseDto::unknown(reason),
            },
            InstanceError::PluginNotRunning { plugin_id } => Self::PluginNotRunning {
                plugin_id: plugin_id.clone(),
            },
            InstanceError::CachesBeingCleared => Self::CachesBeingCleared,
            InstanceError::ContentAlreadyInstalling { content_id } => {
                Self::ContentAlreadyInstalling {
                    content_id: content_id.clone(),
                }
            }
            InstanceError::IconTooLarge { limit_bytes } => Self::IconTooLarge {
                limit: limit_bytes.to_string(),
            },
            InstanceError::IconNotSupported => Self::IconNotSupported,
            InstanceError::Cancelled => Self::Cancelled,
            InstanceError::PackInfoNotFound => Self::PackInfoNotFound,
            InstanceError::UpdaterNotFound { modpack_id } => Self::UpdaterNotFound {
                modpack_id: modpack_id.clone(),
            },
            InstanceError::NotBroken { instance_id } => Self::NotBroken {
                instance_id: instance_id.clone(),
            },
            InstanceError::UnmanagedInstance { instance_id } => Self::UnmanagedInstance {
                instance_id: instance_id.clone(),
            },
            InstanceError::InvalidRelativePath { path, reason } => Self::InvalidRelativePath {
                path: path.clone(),
                reason: (*reason).into(),
            },
            InstanceError::InvalidContentId { kind, value } => Self::InvalidContentId {
                kind: kind.clone(),
                value: value.clone(),
            },
            InstanceError::InvalidGameVersion { value, reason } => Self::InvalidGameVersion {
                value: value.clone(),
                reason: (*reason).into(),
            },
            InstanceError::InvalidPagination {
                field,
                value,
                reason,
            } => Self::InvalidPagination {
                field: (*field).into(),
                value: value.to_string(),
                reason: (*reason).into(),
            },
            InstanceError::InvalidLoaderVersion { value, reason } => Self::InvalidLoaderVersion {
                value: value.clone(),
                reason: (*reason).into(),
            },
            InstanceError::PathEscapesInstance { path, instance_id } => Self::PathEscapesInstance {
                path: path.clone(),
                instance_id: instance_id.clone(),
            },
            InstanceError::PluginReadNotAllowed { path } => {
                Self::PluginReadNotAllowed { path: path.clone() }
            }
            InstanceError::FileTooLarge { path, size, limit } => Self::FileTooLarge {
                path: path.clone(),
                size: size.to_string(),
                limit: limit.to_string(),
            },
            InstanceError::ContentDuplication { content_path } => Self::ContentDuplication {
                content_path: content_path.clone(),
            },
            InstanceError::ContentFilename { path } => Self::ContentFilename {
                path: path.to_string_lossy().to_string(),
            },
            InstanceError::PackFileNotFound {
                instance_id,
                content_path,
            } => Self::PackFileNotFound {
                instance_id: instance_id.clone(),
                content_path: content_path.clone(),
            },
            InstanceError::NotAContentFile {
                instance_id,
                content_path,
            } => Self::NotAContentFile {
                instance_id: instance_id.clone(),
                content_path: content_path.clone(),
            },
            InstanceError::ContentStateChangeFailed { failures, .. } => {
                Self::ContentStateChangeFailed {
                    paths: failures
                        .iter()
                        .map(|failure| failure.content_path.to_string())
                        .collect(),
                    cause: failures
                        .first()
                        .map_or_else(|| CauseDto::unknown(String::new()), |f| (&f.cause).into()),
                }
            }
            InstanceError::ContentDownloadError(failure) => Self::ContentDownloadError {
                reason: failure.into(),
            },
            InstanceError::ContentProviderError { reason } => Self::ContentProviderError {
                reason: reason.into(),
            },
            InstanceError::ContentForGameVersionNotFound { game_version } => {
                Self::ContentForGameVersionNotFound {
                    game_version: game_version.clone(),
                }
            }
            InstanceError::UnsupportedContentType { content_type } => {
                Self::UnsupportedContentType {
                    content_type: (*content_type).into(),
                }
            }
            InstanceError::UnsupportedOperation {
                provider_id,
                operation,
            } => Self::UnsupportedOperation {
                provider_id: provider_id.to_string(),
                operation: (*operation).to_owned(),
            },
            InstanceError::PlatformProviderNotFound { platform } => {
                Self::PlatformProviderNotFound {
                    platform: platform.to_string(),
                }
            }
            InstanceError::PlatformProviderNotChosen { platform } => {
                Self::PlatformProviderNotChosen {
                    platform: platform.to_string(),
                }
            }
            InstanceError::GameChangeNotAllowed {
                instance_id,
                provider_id,
                content_id,
            } => Self::GameChangeNotAllowed {
                instance_id: instance_id.clone(),
                provider_id: provider_id.to_string(),
                content_id: content_id.clone(),
            },
            InstanceError::Hook(err) => {
                return Err(Box::new(FrontendError::Hook(err.into())));
            }
            InstanceError::SettingsLoadError(err) => {
                return Err(Box::new(FrontendError::Settings(err.into())));
            }
            InstanceError::MinecraftError(err) => {
                return Err(Box::new(err.into()));
            }
            InstanceError::ProcessError(err) => {
                return Err(Box::new(FrontendError::Process(err.into())));
            }
            InstanceError::CredentialsError(err) => {
                return Err(Box::new(FrontendError::Auth(err.into())));
            }
            // The caller says what was asked for; why it failed is the plugin's to tell.
            InstanceError::UpdateFailed { source, .. }
            | InstanceError::OptionalFilesNotListed { source } => {
                return Err(Box::new(source.as_ref().into()));
            }
            // The same error as a plugin call the host was refused in: one code for the frontend,
            // which offers to allow the host.
            InstanceError::PluginHostNotAllowed {
                plugin_id,
                host,
                details,
            } => {
                return Err(Box::new(FrontendError::Plugin(
                    PluginErrorDto::HostNotAllowed {
                        plugin_id: plugin_id.clone(),
                        host: host.clone(),
                        cause: CauseDto::unknown(details),
                    },
                )));
            }
            // The same error as a plugin call whose local address was refused: one code for
            // the frontend, which offers to allow that address.
            InstanceError::PluginAddressBlocked {
                plugin_id,
                host,
                port,
                details,
            } => {
                return Err(Box::new(FrontendError::Plugin(
                    PluginErrorDto::AddressBlocked {
                        plugin_id: plugin_id.clone(),
                        host: host.clone(),
                        port: *port,
                        cause: CauseDto::unknown(details),
                    },
                )));
            }
            // The same error as of an update: one code for the frontend, which shows the files.
            InstanceError::ManualDownloadsNeeded {
                plugin_id,
                instance_id,
                downloads,
                details,
            } => {
                return Err(Box::new(FrontendError::Plugin(
                    PluginErrorDto::ManualDownloadsNeeded {
                        plugin_id: plugin_id.clone(),
                        instance_id: instance_id.as_ref().map(ToString::to_string),
                        downloads: downloads.iter().map(Into::into).collect(),
                        cause: CauseDto::unknown(details),
                    },
                )));
            }
            // The same error as a plugin call whose command was refused: one code for the
            // frontend, which says why the command did not run.
            InstanceError::PluginCommandNotApproved {
                plugin_id,
                reason,
                details,
            } => {
                return Err(Box::new(FrontendError::Plugin(
                    PluginErrorDto::CommandNotApproved {
                        plugin_id: plugin_id.clone(),
                        reason: (*reason).into(),
                        cause: Some(CauseDto::unknown(details)),
                    },
                )));
            }
        })
    }
}

/// Why a path is not a path inside an instance.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(
    tag = "code",
    content = "payload",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum PathRejectionDto {
    Empty,
    NulByte,
    Backslash,
    Absolute,
    EmptySegment,
    DotSegment,
    Colon,
    TrailingDotOrSpace,
    ReservedName,
    NotPlain,
    EscapesRoot,
    NotUtf8,
    NotSingleSegment,
    NotRegularFile,
    Link,
    LauncherFolder,
    LauncherFolderAlias,
    PluginOwnFolderOnly,
}

impl From<PathRejection> for PathRejectionDto {
    fn from(value: PathRejection) -> Self {
        match value {
            PathRejection::Empty => Self::Empty,
            PathRejection::NulByte => Self::NulByte,
            PathRejection::Backslash => Self::Backslash,
            PathRejection::Absolute => Self::Absolute,
            PathRejection::EmptySegment => Self::EmptySegment,
            PathRejection::DotSegment => Self::DotSegment,
            PathRejection::Colon => Self::Colon,
            PathRejection::TrailingDotOrSpace => Self::TrailingDotOrSpace,
            PathRejection::ReservedName => Self::ReservedName,
            PathRejection::NotPlain => Self::NotPlain,
            PathRejection::EscapesRoot => Self::EscapesRoot,
            PathRejection::NotUtf8 => Self::NotUtf8,
            PathRejection::NotSingleSegment => Self::NotSingleSegment,
            PathRejection::NotRegularFile => Self::NotRegularFile,
            PathRejection::Link => Self::Link,
            PathRejection::LauncherFolder => Self::LauncherFolder,
            PathRejection::LauncherFolderAlias => Self::LauncherFolderAlias,
            PathRejection::PluginOwnFolderOnly => Self::PluginOwnFolderOnly,
        }
    }
}

/// Why a text is not the name of a group of instances.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(
    tag = "code",
    content = "payload",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum GroupNameReasonDto {
    Empty,
    TooLong,
}

impl From<InstanceGroupNameRejection> for GroupNameReasonDto {
    fn from(value: InstanceGroupNameRejection) -> Self {
        match value {
            InstanceGroupNameRejection::Empty => Self::Empty,
            InstanceGroupNameRejection::TooLong => Self::TooLong,
        }
    }
}

/// Why a text is not a Minecraft version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(
    tag = "code",
    content = "payload",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum GameVersionReasonDto {
    Empty,
    TooLong,
    SurroundingWhitespace,
    ControlCharacter,
    ForbiddenCharacter { char: String },
    Dots,
    ReservedName,
}

impl From<GameVersionRejection> for GameVersionReasonDto {
    fn from(value: GameVersionRejection) -> Self {
        match value {
            GameVersionRejection::Empty => Self::Empty,
            GameVersionRejection::TooLong => Self::TooLong,
            GameVersionRejection::SurroundingWhitespace => Self::SurroundingWhitespace,
            GameVersionRejection::ControlCharacter => Self::ControlCharacter,
            GameVersionRejection::ForbiddenCharacter(char) => Self::ForbiddenCharacter {
                char: char.to_string(),
            },
            GameVersionRejection::Dots => Self::Dots,
            GameVersionRejection::ReservedName => Self::ReservedName,
        }
    }
}

/// Why a text is not a loader version id.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(
    tag = "code",
    content = "payload",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum LoaderVersionReasonDto {
    Empty,
    TooLong,
    ControlCharacter,
    Whitespace,
}

impl From<LoaderVersionIdRejection> for LoaderVersionReasonDto {
    fn from(value: LoaderVersionIdRejection) -> Self {
        match value {
            LoaderVersionIdRejection::Empty => Self::Empty,
            LoaderVersionIdRejection::TooLong => Self::TooLong,
            LoaderVersionIdRejection::ControlCharacter => Self::ControlCharacter,
            LoaderVersionIdRejection::Whitespace => Self::Whitespace,
        }
    }
}

/// Which pagination value was refused.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PaginationFieldDto {
    Page,
    PageSize,
}

impl From<PaginationField> for PaginationFieldDto {
    fn from(value: PaginationField) -> Self {
        match value {
            PaginationField::Page => Self::Page,
            PaginationField::PageSize => Self::PageSize,
        }
    }
}

/// Why a number is not a page index or a page size.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(
    tag = "code",
    content = "payload",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum PaginationReasonDto {
    TooSmall,
    TooLarge { max: u32 },
}

impl From<PaginationRejection> for PaginationReasonDto {
    fn from(value: PaginationRejection) -> Self {
        match value {
            PaginationRejection::TooSmall => Self::TooSmall,
            PaginationRejection::TooLarge(max) => Self::TooLarge { max },
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum InstanceFieldDto {
    Name,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum InstanceValidationErrorReasonDto {
    CannotBeEmpty,
}

impl From<InstanceField> for InstanceFieldDto {
    fn from(value: InstanceField) -> Self {
        match value {
            InstanceField::Name => Self::Name,
        }
    }
}

impl From<InstanceValidationErrorReason> for InstanceValidationErrorReasonDto {
    fn from(value: InstanceValidationErrorReason) -> Self {
        match value {
            InstanceValidationErrorReason::CannotBeEmpty => Self::CannotBeEmpty,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use aether_core::features::auth::{AuthApplicationError, AuthDomainError};
    use aether_core::features::instance::{
        BrokenInstanceReason, ContentFileFailure, ContentPath, InstanceId, ManualDownload, PluginId,
    };
    use aether_core::features::minecraft::MinecraftApplicationError;
    use aether_core::features::plugins::{CommandApprovalRefusal, PluginCallError, PluginError};
    use aether_core::features::process::ProcessError;
    use aether_core::features::settings::SettingsError;
    use aether_core::shared::error::DatabaseError;
    use aether_core::shared::io::IoError;
    use aether_core::shared::serializable_command::{CommandParseError, HookKind, HookSpawnError};
    use aether_core::shared::web_url::HttpUrl;
    use serde_json::{Value, json};

    fn to_json(err: &InstanceError) -> Value {
        match FrontendError::from(err) {
            FrontendError::Instance(dto) => serde_json::to_value(dto).unwrap(),
            other => panic!("not an instance error: {other:?}"),
        }
    }

    #[test]
    fn should_report_a_host_refused_to_a_capability_as_the_plugin_error_of_a_refused_host() {
        let err = InstanceError::PluginHostNotAllowed {
            plugin_id: "packwiz".to_owned(),
            host: "cdn.example".to_owned(),
            details: "cdn refused".to_owned(),
        };

        assert_eq!(
            serde_json::to_value(FrontendError::from(&err)).unwrap(),
            json!({"type": "plugin", "payload": {"code": "HOST_NOT_ALLOWED", "payload": {
                "pluginId": "packwiz",
                "host": "cdn.example",
                "cause": {"type": "unknown", "details": "cdn refused"},
            }}})
        );
    }

    #[test]
    fn should_report_the_files_to_download_alike_when_an_import_or_an_update_stops_at_them() {
        let downloads = vec![ManualDownload {
            name: "Map".to_owned(),
            url: HttpUrl::parse("https://example.com/map").unwrap(),
            path: ContentPath::parse("mods/map.jar").unwrap(),
        }];
        let import = InstanceError::ManualDownloadsNeeded {
            plugin_id: "packwiz".to_owned(),
            instance_id: Some(InstanceId::try_from("pack").unwrap()),
            downloads: downloads.clone(),
            details: "get them".to_owned(),
        };
        let update = InstanceError::UpdateFailed {
            modpack_id: "packwiz".to_owned(),
            source: Box::new(PluginError::FunctionCallFailed {
                function_name: "update".to_owned(),
                plugin_id: "packwiz".parse().unwrap(),
                error: PluginCallError::ManualDownloadsNeeded {
                    downloads,
                    details: "get them".to_owned(),
                },
            }),
        };

        for (err, instance_id) in [(import, json!("pack")), (update, json!(null))] {
            assert_eq!(
                serde_json::to_value(FrontendError::from(&err)).unwrap(),
                json!({"type": "plugin", "payload": {"code": "MANUAL_DOWNLOADS_NEEDED", "payload": {
                    "pluginId": "packwiz",
                    "instanceId": instance_id,
                    "downloads": [{
                        "name": "Map",
                        "url": "https://example.com/map",
                        "path": "mods/map.jar",
                    }],
                    "cause": {"type": "unknown", "details": "get them"},
                }}})
            );
        }
    }

    #[test]
    fn should_report_an_address_blocked_for_a_capability_as_the_plugin_error_of_one() {
        let err = InstanceError::PluginAddressBlocked {
            plugin_id: "packwiz".to_owned(),
            host: "192.168.1.10".to_owned(),
            port: 8080,
            details: "nas refused".to_owned(),
        };

        assert_eq!(
            serde_json::to_value(FrontendError::from(&err)).unwrap(),
            json!({"type": "plugin", "payload": {"code": "ADDRESS_BLOCKED", "payload": {
                "pluginId": "packwiz",
                "host": "192.168.1.10",
                "port": 8080,
                "cause": {"type": "unknown", "details": "nas refused"},
            }}})
        );
    }

    #[test]
    fn should_report_a_command_refused_to_a_capability_as_the_plugin_error_of_a_refused_command() {
        for (reason, code) in [
            (CommandApprovalRefusal::Denied, "DENIED"),
            (CommandApprovalRefusal::TimedOut, "TIMED_OUT"),
            (CommandApprovalRefusal::Cancelled, "CANCELLED"),
            (CommandApprovalRefusal::JarChanged, "JAR_CHANGED"),
        ] {
            let err = InstanceError::PluginCommandNotApproved {
                plugin_id: "packwiz".to_owned(),
                reason,
                details: "java refused".to_owned(),
            };

            assert_eq!(
                serde_json::to_value(FrontendError::from(&err)).unwrap(),
                json!({"type": "plugin", "payload": {"code": "COMMAND_NOT_APPROVED", "payload": {
                    "pluginId": "packwiz",
                    "reason": {"code": code},
                    "cause": {"type": "unknown", "details": "java refused"},
                }}})
            );
        }
    }

    #[test]
    fn should_report_a_failed_update_as_the_plugin_error_that_tells_why() {
        let err = InstanceError::UpdateFailed {
            modpack_id: "packwiz".to_owned(),
            source: Box::new(PluginError::FunctionCallFailed {
                function_name: "update".to_owned(),
                plugin_id: PluginId::from_static("packwiz"),
                error: PluginCallError::Plugin("move packwiz.json".to_owned()),
            }),
        };

        assert_eq!(
            serde_json::to_value(FrontendError::from(&err)).unwrap(),
            json!({"type": "plugin", "payload": {"code": "FUNCTION_CALL_FAILED", "payload": {
                "functionName": "update",
                "pluginId": "packwiz",
                "reason": {
                    "code": "PLUGIN",
                    "payload": {"cause": {"type": "unknown", "details": "move packwiz.json"}},
                },
            }}})
        );
    }

    #[test]
    fn should_report_a_wrapped_settings_error_as_a_settings_error() {
        let err = InstanceError::SettingsLoadError(SettingsError::NotFound);

        assert!(matches!(
            FrontendError::from(&err),
            FrontendError::Settings(_)
        ));
    }

    #[test]
    fn should_report_a_wrapped_minecraft_error_as_a_minecraft_error() {
        let err = InstanceError::MinecraftError(MinecraftApplicationError::Storage(IoError::from(
            std::io::Error::from(std::io::ErrorKind::NotFound),
        )));

        assert!(matches!(
            FrontendError::from(&err),
            FrontendError::Minecraft(_)
        ));
    }

    #[test]
    fn should_report_a_wrapped_process_error_as_a_process_error() {
        let err = InstanceError::ProcessError(ProcessError::KillError { id: "p".into() });

        assert!(matches!(
            FrontendError::from(&err),
            FrontendError::Process(_)
        ));
    }

    #[test]
    fn should_report_a_wrapped_credentials_error_as_an_auth_error() {
        let err = InstanceError::CredentialsError(AuthApplicationError::Domain(
            AuthDomainError::NoActiveCredentials,
        ));

        assert!(matches!(FrontendError::from(&err), FrontendError::Auth(_)));
    }

    #[test]
    fn should_keep_an_instance_error_as_an_instance_error() {
        let err = InstanceError::NotFound {
            instance_id: "i".into(),
        };

        assert_eq!(
            to_json(&err),
            json!({"code": "NOT_FOUND", "payload": {"instanceId": "i"}})
        );
    }

    #[test]
    fn should_serialize_storage_with_an_io_cause() {
        let err = InstanceError::storage(std::io::Error::from(std::io::ErrorKind::NotFound));

        assert_eq!(
            to_json(&err),
            json!({"code": "STORAGE", "payload": {"cause": {"type": "io", "kind": "not_found"}}})
        );
    }

    #[test]
    fn should_serialize_storage_with_a_database_cause() {
        let err = InstanceError::storage(StorageError::Database(DatabaseError::new("locked")));

        assert_eq!(
            to_json(&err),
            json!({"code": "STORAGE", "payload": {"cause": {"type": "database"}}})
        );
    }

    #[test]
    fn should_categorize_the_source_of_an_uncategorized_storage_failure() {
        let err = InstanceError::storage(StorageError::other(std::io::Error::from(
            std::io::ErrorKind::StorageFull,
        )));

        assert_eq!(
            to_json(&err),
            json!({"code": "STORAGE", "payload": {"cause": {"type": "io", "kind": "storage_full"}}})
        );
    }

    #[test]
    fn should_serialize_an_invalid_record_with_the_reason_it_cannot_be_read() {
        let err = InstanceError::InvalidRecord {
            instance_id: "i".into(),
            reason: BrokenInstanceReason::InvalidColumn {
                column: "launch_args_json".into(),
            },
        };

        assert_eq!(
            to_json(&err),
            json!({"code": "INVALID_RECORD", "payload": {"instanceId": "i", "reason": {"code": "INVALID_COLUMN", "payload": {"column": "launch_args_json"}}}})
        );
    }

    #[test]
    fn should_name_the_files_and_the_cause_when_a_content_state_change_fails_partly() {
        let busy = |path: &str| ContentFileFailure {
            content_path: ContentPath::parse(path).unwrap(),
            cause: StorageError::from(std::io::Error::from(std::io::ErrorKind::PermissionDenied)),
        };
        let err = InstanceError::ContentStateChangeFailed {
            changed: 3,
            failures: vec![busy("mods/a.jar"), busy("mods/b.jar")],
        };

        assert_eq!(
            to_json(&err),
            json!({"code": "CONTENT_STATE_CHANGE_FAILED", "payload": {
                "paths": ["mods/a.jar", "mods/b.jar"],
                "cause": {"type": "io", "kind": "permission_denied"}
            }})
        );
    }

    #[test]
    fn should_serialize_the_content_path_of_a_missing_or_wrong_content_file() {
        assert_eq!(
            to_json(&InstanceError::PackFileNotFound {
                instance_id: "i".into(),
                content_path: "mods/a.jar".into(),
            }),
            json!({"code": "PACK_FILE_NOT_FOUND", "payload": {"instanceId": "i", "contentPath": "mods/a.jar"}})
        );
        assert_eq!(
            to_json(&InstanceError::NotAContentFile {
                instance_id: "i".into(),
                content_path: "mods/a.jar".into(),
            })["code"],
            "NOT_A_CONTENT_FILE"
        );
    }

    #[test]
    fn should_serialize_storage_without_a_category_as_unknown() {
        let err = InstanceError::storage(StorageError::other("odd"));

        assert_eq!(
            to_json(&err),
            json!({"code": "STORAGE", "payload": {"cause": {"type": "unknown", "details": "odd"}}})
        );
    }

    #[test]
    fn should_report_a_hook_error_as_a_hook_error() {
        let err = InstanceError::Hook(HookSpawnError::Invalid {
            hook: HookKind::PreLaunch,
            reason: CommandParseError::Empty,
        });

        assert_eq!(
            serde_json::to_value(FrontendError::from(&err)).unwrap(),
            json!({
                "type": "hook",
                "payload": {
                    "code": "INVALID",
                    "payload": {"hook": "PRE_LAUNCH", "reason": {"code": "EMPTY"}}
                }
            })
        );
    }

    #[test]
    fn should_serialize_an_invalid_relative_path_with_a_reason() {
        let err = InstanceError::InvalidRelativePath {
            path: "a/../b".into(),
            reason: PathRejection::DotSegment,
        };

        assert_eq!(
            to_json(&err),
            json!({"code": "INVALID_RELATIVE_PATH", "payload": {"path": "a/../b", "reason": {"code": "DOT_SEGMENT"}}})
        );
    }

    #[test]
    fn should_serialize_an_invalid_game_version_with_the_forbidden_character() {
        let err = InstanceError::InvalidGameVersion {
            value: "1/2".into(),
            reason: GameVersionRejection::ForbiddenCharacter('/'),
        };

        assert_eq!(
            to_json(&err),
            json!({"code": "INVALID_GAME_VERSION", "payload": {"value": "1/2", "reason": {"code": "FORBIDDEN_CHARACTER", "payload": {"char": "/"}}}})
        );
    }

    #[test]
    fn should_serialize_an_invalid_loader_version_with_a_reason() {
        let err = InstanceError::InvalidLoaderVersion {
            value: "1 2".into(),
            reason: LoaderVersionIdRejection::Whitespace,
        };

        assert_eq!(
            to_json(&err),
            json!({"code": "INVALID_LOADER_VERSION", "payload": {"value": "1 2", "reason": {"code": "WHITESPACE"}}})
        );
    }

    #[test]
    fn should_serialize_an_invalid_pagination_with_the_limit() {
        let err = InstanceError::InvalidPagination {
            field: PaginationField::PageSize,
            value: 5000,
            reason: PaginationRejection::TooLarge(1000),
        };

        assert_eq!(
            to_json(&err),
            json!({"code": "INVALID_PAGINATION", "payload": {"field": "PAGE_SIZE", "value": "5000", "reason": {"code": "TOO_LARGE", "payload": {"max": 1000}}}})
        );
    }

    #[test]
    fn should_serialize_a_failed_import_with_the_text_of_the_plugin_as_unknown() {
        let err = InstanceError::ImportFailed {
            plugin_id: "p".into(),
            capability_id: "c".into(),
            reason: "boom".into(),
        };

        assert_eq!(
            to_json(&err),
            json!({"code": "IMPORT_FAILED", "payload": {"pluginId": "p", "capabilityId": "c", "cause": {"type": "unknown", "details": "boom"}}})
        );
    }
}
