use std::path::PathBuf;
use std::sync::Arc;

use uuid::Uuid;

use super::{
    BrokenInstanceReason, ContentPath, InstanceGroupNameRejection, InstanceId, InvalidContentId,
    InvalidInstanceGroupName, InvalidPagination, ManualDownload, PaginationField,
    PaginationRejection,
};
use crate::features::{
    auth::AuthApplicationError,
    instance::{ContentType, PlatformId, ProviderId},
    minecraft::{
        GameVersionRejection, InvalidGameVersion, InvalidLoaderVersionId, LoaderVersionIdRejection,
        MinecraftApplicationError,
    },
    plugins::{CommandApprovalRefusal, PluginError},
    process::ProcessError,
    settings::SettingsError,
};
use crate::shared::cache::AssetError;
use crate::shared::capability::InvalidId;
use crate::shared::error::DatabaseError;
pub use crate::shared::error::{BoxedSource, SharedSource, shared_source};
use crate::shared::io::IoError;
use crate::shared::safe_path::PathRejection;
use crate::shared::serializable_command::HookSpawnError;
use crate::shared::web_url::InvalidUrl;

/// What the storage of instances failed on.
#[derive(Clone, Debug, thiserror::Error)]
pub enum StorageError {
    #[error(transparent)]
    Io(Arc<std::io::Error>),

    #[error(transparent)]
    SharedIo(#[from] IoError),

    #[error(transparent)]
    Database(#[from] DatabaseError),

    /// A failure with no category; its error is kept as the source.
    #[error("{0}")]
    Other(#[source] SharedSource),
}

impl From<std::io::Error> for StorageError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(Arc::new(err))
    }
}

impl From<crate::shared::hash::InvalidFileHash> for StorageError {
    fn from(err: crate::shared::hash::InvalidFileHash) -> Self {
        Self::other(err)
    }
}

impl StorageError {
    pub fn other(err: impl Into<BoxedSource>) -> Self {
        Self::Other(shared_source(err))
    }
}

/// A content file whose state (enabled or disabled) could not be changed, and why.
#[derive(Clone, Debug)]
pub struct ContentFileFailure {
    pub content_path: ContentPath,
    pub cause: StorageError,
}

fn describe_failures(failures: &[ContentFileFailure]) -> String {
    failures
        .iter()
        .map(|failure| format!("{}: {}", failure.content_path, failure.cause))
        .collect::<Vec<_>>()
        .join("; ")
}

/// Why a content provider's answer, or the request made to it, is refused. The reasons are the
/// same for every provider: what a provider calls a project, a pack index or a file list is
/// named here as content, a pack and its files.
#[derive(Clone, Debug, thiserror::Error)]
pub enum ContentProviderRejection {
    #[error("{provider_id} answered with a plan for another target than the one asked for")]
    WrongTarget { provider_id: ProviderId },

    /// The new instance is recorded as the pack of that provider, but its files are owned by
    /// the answering one: updates would look for them under the wrong one.
    #[error("{provider_id} answered with a pack of another provider ({pack_provider_id})")]
    ForeignPack {
        provider_id: ProviderId,
        pack_provider_id: ProviderId,
    },

    /// A plan, or the index of a pack, lists more files than the launcher installs at once.
    #[error("{count} files are listed, more than {max}")]
    TooManyFiles { count: usize, max: usize },

    #[error("The overrides of the plan hold more than {max} files")]
    TooManyOverrides { max: usize },

    /// `zip` errors that are not an I/O failure arrive as `InvalidData`.
    #[error("Invalid overrides archive: {0}")]
    InvalidOverridesArchive(#[source] Arc<std::io::Error>),

    #[error("Version {version_id} belongs to content {owner_id}, not {content_id}")]
    VersionOfAnotherContent {
        version_id: String,
        owner_id: String,
        content_id: String,
    },

    #[error("{title} is a {}, not a modpack: it installs into an existing instance", content_type.get_name())]
    NotAModpack {
        title: String,
        content_type: ContentType,
    },

    #[error("Version {version_id} names no valid game version")]
    NoGameVersion { version_id: String },

    #[error("Unknown content type: {content_type}")]
    UnknownContentType { content_type: String },

    /// The request to the provider could not be built from what was asked.
    #[error("Invalid request: {0}")]
    InvalidRequest(#[source] SharedSource),

    /// The request to the provider failed; the client's error is the source.
    #[error("Request failed: {0}")]
    Request(#[source] SharedSource),

    #[error("The response names an invalid {kind} {value:?}")]
    ResponseInvalidId { kind: &'static str, value: String },

    #[error("The response names an invalid URL: {0}")]
    ResponseInvalidUrl(#[source] InvalidUrl),

    #[error("The response has an invalid pagination: {0}")]
    ResponseInvalidPagination(#[source] InvalidPagination),

    #[error("Failed to read the pack file: {0}")]
    PackUnreadable(#[source] Arc<std::io::Error>),

    #[error("The pack file is not a valid archive: {0}")]
    PackInvalidArchive(#[source] Arc<std::io::Error>),

    #[error("The pack has no index ({index})")]
    PackNoIndex { index: &'static str },

    #[error("The index of the pack is larger than {max_bytes} bytes")]
    PackIndexTooLarge { max_bytes: u64 },

    #[error("Malformed pack index: {0}")]
    PackIndexMalformed(#[source] SharedSource),

    #[error("The pack is for \"{game}\", not Minecraft")]
    PackWrongGame { game: String },

    /// A pack file is handed to a plugin as a path it can read: one elsewhere is not passed on.
    #[error("The pack file {} is outside what the provider can read", path.display())]
    PackOutsideProviderReach { path: PathBuf },

    #[error("Invalid file hash from the provider: {0}")]
    InvalidHash(#[source] crate::shared::hash::InvalidFileHash),

    #[error("No download of \"{path}\" is on an allowed host")]
    NoAllowedDownload { path: String },

    /// A plugin answered with data that decoded but cannot be accepted; why is the source.
    #[error("The plugin answered {handler} with data that cannot be accepted: {source}")]
    InvalidAnswer {
        handler: String,
        #[source]
        source: SharedSource,
    },

    /// A provider is a plugin: what it says is not ours to categorize.
    #[error("{0}")]
    Provider(String),
}

impl From<InvalidContentId> for ContentProviderRejection {
    fn from(err: InvalidContentId) -> Self {
        Self::ResponseInvalidId {
            kind: err.kind,
            value: err.value,
        }
    }
}

impl From<InvalidId> for ContentProviderRejection {
    fn from(err: InvalidId) -> Self {
        Self::ResponseInvalidId {
            kind: err.kind,
            value: err.value,
        }
    }
}

impl From<InvalidUrl> for ContentProviderRejection {
    fn from(err: InvalidUrl) -> Self {
        Self::ResponseInvalidUrl(err)
    }
}

impl From<InvalidPagination> for ContentProviderRejection {
    fn from(err: InvalidPagination) -> Self {
        Self::ResponseInvalidPagination(err)
    }
}

impl From<ContentProviderRejection> for InstanceError {
    fn from(reason: ContentProviderRejection) -> Self {
        Self::ContentProviderError { reason }
    }
}

/// Why content could not be downloaded.
#[derive(Clone, Debug, thiserror::Error)]
pub enum ContentDownloadFailure {
    #[error("No files found for version {version_id}")]
    NoFiles { version_id: String },

    #[error("No versions found for modpack {content_id}")]
    NoVersions { content_id: String },

    #[error("File {file_name} is not a modpack")]
    NotAModpackFile { file_name: String },

    /// `url` is as the provider gave it; the query is dropped where it is shown.
    #[error("{url}: {source}")]
    Download {
        url: String,
        #[source]
        source: SharedSource,
    },

    /// The plugin behind a download is not loaded, so there is no telling where it may connect.
    #[error("Plugin \"{plugin_id}\" has no network policy: it is not loaded")]
    NoNetworkPolicy { plugin_id: String },
}

impl ContentDownloadFailure {
    pub fn download(url: impl std::fmt::Display, source: impl Into<BoxedSource>) -> Self {
        Self::Download {
            url: url.to_string(),
            source: shared_source(source),
        }
    }
}

#[derive(Clone, Debug, thiserror::Error)]
pub enum InstanceError {
    #[error("Storage error: {0}")]
    Storage(#[from] StorageError),

    #[error("The icon is larger than {limit_bytes} bytes")]
    IconTooLarge { limit_bytes: u64 },

    #[error("The icon is not a supported image: PNG, JPEG, GIF, WebP or SVG")]
    IconNotSupported,

    #[error("Instance with id \"{instance_id}\" not found")]
    NotFound { instance_id: String },

    #[error("The group of instances was not found")]
    GroupNotFound,

    /// Names that differ only in case are the same name.
    #[error("There is already a group named {name:?}")]
    GroupNameTaken { name: String },

    #[error("Invalid group name {value:?}: {reason}")]
    InvalidGroupName {
        value: String,
        reason: InstanceGroupNameRejection,
    },

    /// The stored record of an instance cannot be read back, or a value of it written.
    #[error("The stored record of instance \"{instance_id}\" is invalid: {reason}")]
    InvalidRecord {
        instance_id: String,
        reason: BrokenInstanceReason,
    },

    #[error(
        "Content provider not found for plugin \"{plugin_id}\" and capability \"{capability_id}\""
    )]
    ContentProviderNotFound {
        plugin_id: String,
        capability_id: String,
    },

    #[error("Capability operation error")]
    CapabilityOperationError,

    #[error("Instance \"{instance_id}\" still in installing state")]
    InstanceStillInstalling { instance_id: String },

    /// See [`PendingPack`](super::PendingPack): the files of the instance are not the pack's yet.
    #[error("The modpack of instance \"{instance_id}\" is not fully installed")]
    PackNotDelivered { instance_id: String },

    #[error("Instance \"{instance_id}\" already running with pid \"{process_id}\"")]
    InstanceAlreadyRunning {
        instance_id: String,
        process_id: Uuid,
    },

    #[error("Prelaunch command error with code: {code}")]
    PrelaunchCommandError { code: i32 },

    /// A hook of the user (pre-launch, or the wrapper the game is started by) could not be run.
    #[error(transparent)]
    Hook(#[from] HookSpawnError),

    #[error("The pre-launch command did not finish in {seconds} seconds")]
    PrelaunchCommandTimeout { seconds: u64 },

    #[error("Instance validation error: \"{field:?}\" is invalid because \"{reason:?}\"")]
    ValidationError {
        field: InstanceField,
        reason: InstanceValidationErrorReason,
    },

    #[error("Not found importer {importer_id}")]
    ImporterNotFound { importer_id: String },

    #[error("Failed to import instance with {plugin_id} {capability_id}: {reason}")]
    ImportFailed {
        plugin_id: String,
        capability_id: String,
        /// Why the plugin's importer failed, as the core saw it.
        reason: String,
    },

    /// An import stopped at files only the user can download. `instance_id` is the instance it has
    /// created for the pack: an update of it goes on once the files are in place. `details` is the
    /// plugin's own text.
    #[error("The pack imported by plugin \"{plugin_id}\" has files to download by hand: {details}")]
    ManualDownloadsNeeded {
        plugin_id: String,
        instance_id: Option<InstanceId>,
        downloads: Vec<ManualDownload>,
        details: String,
    },

    /// The plugin behind a capability was unloaded, or is restarting, when it was called.
    #[error(
        "Plugin \"{plugin_id}\" is not running: it was unloaded or is restarting. Try again once it is loaded"
    )]
    PluginNotRunning { plugin_id: String },

    /// The plugin behind a capability (an importer, a content provider, an updater) failed
    /// because one of its network host functions refused `host`: it is not among the plugin's
    /// allowed hosts, which the user can change. `details` is the plugin's own text.
    #[error("Plugin \"{plugin_id}\" may not connect to {host}: it is not among its allowed hosts")]
    PluginHostNotAllowed {
        plugin_id: String,
        host: String,
        details: String,
    },

    /// The plugin behind a capability failed because one of its network host functions refused
    /// `host` on `port`: it resolves to a non-public address, which the user can let the plugin
    /// reach as a local one. `details` is the plugin's own text.
    #[error(
        "Plugin \"{plugin_id}\" may not connect to {host}:{port}: it resolves to a local address"
    )]
    PluginAddressBlocked {
        plugin_id: String,
        host: String,
        port: u16,
        details: String,
    },

    /// The plugin behind a capability (an importer, a content provider, an updater) failed
    /// because a command it asked `run_command` for was not run: the user denied it (now or
    /// earlier), or nobody answered. `details` is the plugin's own text.
    #[error("The command of plugin \"{plugin_id}\" was not approved: {}", reason.as_wire())]
    PluginCommandNotApproved {
        plugin_id: String,
        reason: CommandApprovalRefusal,
        details: String,
    },

    #[error("The caches are being cleared; try again in a moment")]
    CachesBeingCleared,

    /// The same content is being installed into the same place already.
    #[error("Content \"{content_id}\" is already being installed")]
    ContentAlreadyInstalling { content_id: String },

    /// The user called the install, or the launch, off before it changed anything: the instance is
    /// as it was, and a new one was never created. Not a failure to report.
    #[error("The install or launch was cancelled")]
    Cancelled,

    // Update errors
    #[error("Not found pack info in instance")]
    PackInfoNotFound,

    #[error("Not found updater for modpack {modpack_id}")]
    UpdaterNotFound { modpack_id: String },

    /// The plugin that updates the pack failed at it.
    #[error("Failed to update instance with modpack {modpack_id}: {source}")]
    UpdateFailed {
        modpack_id: String,
        source: Box<PluginError>,
    },

    /// The plugin that delivers a pack could not tell which of its files are optional.
    #[error("Failed to list the optional files of a pack: {source}")]
    OptionalFilesNotListed { source: Box<PluginError> },

    /// A removal of a broken instance for one that is not (any more): it may have been repaired.
    #[error("Instance \"{instance_id}\" is not broken")]
    NotBroken { instance_id: String },

    #[error("Unmanaged instance")]
    UnmanagedInstance { instance_id: String },

    // Content
    #[error("Found duplicate content at {content_path}")]
    ContentDuplication { content_path: String },

    #[error("Can't get content file_name at path: {path}")]
    ContentFilename { path: PathBuf },

    #[error("No content file \"{content_path}\" is recorded for instance \"{instance_id}\"")]
    PackFileNotFound {
        instance_id: String,
        content_path: String,
    },

    #[error("\"{content_path}\" of instance \"{instance_id}\" is a directory, not a content file")]
    NotAContentFile {
        instance_id: String,
        content_path: String,
    },

    /// A toggle of several files went on past the ones that failed: the others did change.
    #[error(
        "Failed to change {} of the content files ({changed} changed): {}",
        failures.len(),
        describe_failures(failures)
    )]
    ContentStateChangeFailed {
        changed: usize,
        failures: Vec<ContentFileFailure>,
    },

    // Instance files
    #[error("Path \"{path}\" is not a valid path inside an instance: {reason}")]
    InvalidRelativePath { path: String, reason: PathRejection },

    #[error("Invalid {kind} {value:?}")]
    InvalidContentId { kind: String, value: String },

    #[error("Invalid Minecraft version {value:?}: {reason}")]
    InvalidGameVersion {
        value: String,
        reason: GameVersionRejection,
    },

    #[error("Invalid {field} {value}: {reason}")]
    InvalidPagination {
        field: PaginationField,
        value: i64,
        reason: PaginationRejection,
    },

    #[error("Invalid loader version {value:?}: {reason}")]
    InvalidLoaderVersion {
        value: String,
        reason: LoaderVersionIdRejection,
    },

    #[error("Path \"{path}\" resolves outside instance \"{instance_id}\"")]
    PathEscapesInstance { path: String, instance_id: String },

    #[error(
        "A plugin may not read \"{path}\" of an instance: only its own files and the files right \
         in the content folders"
    )]
    PluginReadNotAllowed { path: String },

    #[error("File \"{path}\" is {size} bytes, over the {limit} byte limit")]
    FileTooLarge { path: String, size: u64, limit: u64 },

    #[error("Error when downloading content {0}")]
    ContentDownloadError(ContentDownloadFailure),

    #[error("Content provider error {reason}")]
    ContentProviderError { reason: ContentProviderRejection },

    #[error("Not found content for minecraft version \"{game_version}\"")]
    ContentForGameVersionNotFound { game_version: String },

    #[error("Unsupported content type: {content_type:?}")]
    UnsupportedContentType { content_type: ContentType },

    /// A provider was asked for something it does not do — a single-mod provider for a pack
    /// preview, or one without install plans. The caller may treat it as "not offered"
    /// rather than as a failure.
    #[error("Content provider \"{provider_id}\" does not support {operation}")]
    UnsupportedOperation {
        provider_id: ProviderId,
        /// The provider method, as named in the trait (`resolve_pack_metadata`).
        operation: &'static str,
    },

    /// A [`ContentSource::ProviderRef`](super::ContentSource::ProviderRef) names a platform no
    /// available provider serves. There is no fallback to another platform's provider.
    #[error("No content provider serves platform \"{platform}\"")]
    PlatformProviderNotFound { platform: PlatformId },

    /// Several providers serve the platform and the core may not pick one itself: none is
    /// chosen in the settings and none is built in, or the chosen one is not available.
    #[error("Choose a content provider for platform \"{platform}\"")]
    PlatformProviderNotChosen { platform: PlatformId },

    /// A plan for an existing instance names a game to move it to, but is not a plan of the pack
    /// the instance was installed from: only an update of its own pack may change the game
    /// an instance runs.
    #[error(
        "Content \"{content_id}\" of \"{provider_id}\" may not change the game of instance \"{instance_id}\": it is not the pack the instance was installed from"
    )]
    GameChangeNotAllowed {
        instance_id: String,
        provider_id: ProviderId,
        content_id: String,
    },

    // Features errors
    #[error("Settings load error")]
    SettingsLoadError(#[from] SettingsError),

    #[error("Failed to get launch command")]
    MinecraftError(#[from] MinecraftApplicationError),

    #[error("Failed to launch instance")]
    ProcessError(#[from] ProcessError),

    #[error(transparent)]
    CredentialsError(#[from] AuthApplicationError),
}

impl From<InvalidGameVersion> for InstanceError {
    fn from(err: InvalidGameVersion) -> Self {
        InstanceError::InvalidGameVersion {
            value: err.value,
            reason: err.reason,
        }
    }
}

impl From<InvalidInstanceGroupName> for InstanceError {
    fn from(err: InvalidInstanceGroupName) -> Self {
        InstanceError::InvalidGroupName {
            value: err.value,
            reason: err.reason,
        }
    }
}

impl From<InvalidPagination> for InstanceError {
    fn from(err: InvalidPagination) -> Self {
        InstanceError::InvalidPagination {
            field: err.field,
            value: err.value,
            reason: err.reason,
        }
    }
}

impl From<InvalidLoaderVersionId> for InstanceError {
    fn from(err: InvalidLoaderVersionId) -> Self {
        InstanceError::InvalidLoaderVersion {
            value: err.value,
            reason: err.reason,
        }
    }
}

impl InstanceError {
    pub fn storage(err: impl Into<StorageError>) -> Self {
        Self::Storage(err.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    #[test]
    fn should_format_not_found_error_when_displayed() {
        let err = InstanceError::NotFound {
            instance_id: "abc".into(),
        };
        assert_eq!(err.to_string(), "Instance with id \"abc\" not found");
    }

    #[test]
    fn should_format_unsupported_operation_error_when_displayed() {
        let err = InstanceError::UnsupportedOperation {
            provider_id: ProviderId::from_parts("aether", "modrinth").unwrap(),
            operation: "resolve_pack_metadata",
        };
        assert_eq!(
            err.to_string(),
            "Content provider \"aether#modrinth\" does not support resolve_pack_metadata"
        );
    }

    #[test]
    fn should_format_platform_provider_errors_when_displayed() {
        assert_eq!(
            InstanceError::PlatformProviderNotFound {
                platform: PlatformId::from_static("curseforge")
            }
            .to_string(),
            "No content provider serves platform \"curseforge\""
        );
        assert_eq!(
            InstanceError::PlatformProviderNotChosen {
                platform: PlatformId::from_static("curseforge")
            }
            .to_string(),
            "Choose a content provider for platform \"curseforge\""
        );
    }

    #[test]
    fn should_format_game_change_not_allowed_error_when_displayed() {
        let err = InstanceError::GameChangeNotAllowed {
            instance_id: "inst-1".into(),
            provider_id: ProviderId::from_parts("aether", "modrinth").unwrap(),
            content_id: "AANobbMI".into(),
        };
        assert_eq!(
            err.to_string(),
            "Content \"AANobbMI\" of \"aether#modrinth\" may not change the game of instance \"inst-1\": it is not the pack the instance was installed from"
        );
    }

    #[test]
    fn should_format_instance_already_running_error_when_displayed() {
        let pid = Uuid::new_v4();
        let err = InstanceError::InstanceAlreadyRunning {
            instance_id: "inst-1".into(),
            process_id: pid,
        };
        assert_eq!(
            err.to_string(),
            format!("Instance \"inst-1\" already running with pid \"{pid}\"",)
        );
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InstanceField {
    Name,
}

// impl InstanceField {
//     pub fn as_str(&self) -> &'static str {
//         match self {
//             InstanceField::Name => "name",
//         }
//     }
// }

// impl Display for InstanceField {
//     fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
//         write!(f, "{}", self.as_str())
//     }
// }

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum InstanceValidationErrorReason {
    CannotBeEmpty,
}

// impl ValidationErrorReason {
//     pub fn as_str(&self) -> &'static str {
//         match self {
//             ValidationErrorReason::CannotBeEmpty => "cannot_be_empty",
//         }
//     }
// }

// impl Display for ValidationErrorReason {
//     fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
//         write!(f, "{}", self.as_str())
//     }
// }

impl From<AssetError> for InstanceError {
    fn from(value: AssetError) -> Self {
        match value {
            AssetError::TooLarge { limit } => Self::IconTooLarge { limit_bytes: limit },
            AssetError::NotAnImage => Self::IconNotSupported,
            AssetError::ReadSource(err) | AssetError::Write(err) | AssetError::Remove(err) => {
                Self::Storage(StorageError::Io(err))
            }
        }
    }
}

#[cfg(test)]
mod icon_error_tests {
    use super::*;

    #[test]
    fn should_tell_an_icon_the_launcher_refuses_from_a_failure_of_the_store() {
        assert!(matches!(
            InstanceError::from(AssetError::TooLarge { limit: 7 }),
            InstanceError::IconTooLarge { limit_bytes: 7 }
        ));
        assert!(matches!(
            InstanceError::from(AssetError::NotAnImage),
            InstanceError::IconNotSupported
        ));
        assert!(matches!(
            InstanceError::from(AssetError::ReadSource(Arc::new(std::io::Error::from(
                std::io::ErrorKind::NotFound
            )))),
            InstanceError::Storage(StorageError::Io(_))
        ));
    }
}

#[cfg(test)]
mod storage_error_tests {
    use super::*;

    #[test]
    fn should_keep_the_io_error_as_the_source_of_a_storage_failure() {
        let err = InstanceError::storage(std::io::Error::from(std::io::ErrorKind::NotFound));

        assert!(matches!(
            err,
            InstanceError::Storage(StorageError::Io(ref io))
                if io.kind() == std::io::ErrorKind::NotFound
        ));
    }

    #[test]
    fn should_keep_the_rejection_when_a_pagination_value_is_refused() {
        let err = InstanceError::from(crate::features::instance::PageSize::parse(0).unwrap_err());

        assert!(matches!(
            err,
            InstanceError::InvalidPagination {
                field: PaginationField::PageSize,
                value: 0,
                reason: PaginationRejection::TooSmall,
            }
        ));
    }
}
