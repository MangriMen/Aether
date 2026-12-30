use crate::{
    features::{
        instance::{CapabilityId, PluginId, ProviderId},
        plugins::{
            AllowedHostEntryRejection, AllowedHostRejection, AllowedPathRejection,
            CommandApprovalRefusal, LoadConfigType, ManifestError, PluginCallError,
            PluginLoadFailure, PluginProviderError,
        },
        settings::SettingsError,
    },
    shared::io::domain::IoError,
};

#[derive(Clone, thiserror::Error, Debug)]
pub enum PluginError {
    // Plugin lifecycle errors
    /// The id as it was asked for: one outside the id scheme names no plugin either.
    #[error("Plugin \"{plugin_id}\" not found")]
    NotFound { plugin_id: String },

    #[error("Plugin \"{plugin_id}\" is already loaded")]
    AlreadyLoaded { plugin_id: PluginId },

    #[error("Plugin \"{plugin_id}\" is currently loading")]
    LoadingInProgress { plugin_id: PluginId },

    #[error("Plugin \"{plugin_id}\" is currently unloading")]
    UnloadingInProgress { plugin_id: PluginId },

    #[error("Plugin \"{plugin_id}\" is already unloaded")]
    AlreadyUnloaded { plugin_id: PluginId },

    #[error(
        "Plugin \"{plugin_id}\" is busy: an import, install or update is in progress. Try again once it finishes"
    )]
    Busy { plugin_id: PluginId },

    /// A call through a handle that was retired: the plugin was unloaded, or is restarting or
    /// has restarted with a new instance.
    #[error(
        "Plugin \"{plugin_id}\" is not running: it was unloaded or is restarting. Try again once it is loaded"
    )]
    Stopped { plugin_id: PluginId },

    #[error(
        "Plugin \"{plugin_id}\" cannot be updated: the new archive is of plugin \"{archive_id}\""
    )]
    IdMismatch {
        plugin_id: PluginId,
        archive_id: PluginId,
    },

    /// The installed plugin an import would replace is not as its preview showed it.
    #[error("Plugin \"{plugin_id}\" has changed since the preview")]
    ReplacedPluginChanged { plugin_id: PluginId },

    /// The plugin may do something the user has not been shown: it was put into the plugins
    /// folder by hand, or its files were changed there.
    #[error("Plugin \"{plugin_id}\" has permissions the user has not agreed to")]
    PermissionsNotConfirmed { plugin_id: PluginId },

    #[error("Failed to load plugin \"{plugin_id}\": {reason}")]
    LoadFailed {
        plugin_id: PluginId,
        reason: PluginLoadFailure,
    },

    // API version compatibility errors
    #[error(
        "Plugin \"{plugin_id}\" requires an incompatible API version: it requires API {required}, host API version is {host}"
    )]
    IncompatibleApiVersion {
        plugin_id: PluginId,
        required: semver::VersionReq,
        host: semver::Version,
    },

    // Plugin execution errors
    #[error("Function \"{function_name}\" call failed in plugin \"{plugin_id}\": {error}")]
    FunctionCallFailed {
        function_name: String,
        plugin_id: PluginId,
        #[source]
        error: PluginCallError,
    },

    // Configuration & loading errors
    #[error("{0}")]
    Manifest(#[from] ManifestError),

    #[error("Loader not found for config type: {config_type:?}")]
    LoaderNotFound { config_type: LoadConfigType },

    #[error("Failed to register capability {capability_type} with id \"{capability_id}\"")]
    CapabilityRegistrationFailed {
        capability_type: &'static str,
        capability_id: CapabilityId,
    },

    #[error(
        "Failed to cancel capability registration {capability_type} with id \"{capability_id}\""
    )]
    CapabilityCancelRegistrationFailed {
        capability_type: &'static str,
        capability_id: CapabilityId,
    },

    // Security & access errors
    #[error("Plugin \"{plugin_id}\" attempted to access restricted path: {path}")]
    AccessViolation { plugin_id: PluginId, path: String },

    /// The plugin named a provider of another plugin as the one its new instance's pack comes
    /// from: that plugin would then update the instance and be told of its launches.
    #[error(
        "Plugin \"{plugin_id}\" cannot bind an instance to provider \"{provider_id}\": only to a provider of its own"
    )]
    ForeignProvider {
        plugin_id: PluginId,
        provider_id: ProviderId,
    },

    #[error("Folder \"{path}\" cannot be given to plugin \"{plugin_id}\": {reason}")]
    InvalidAllowedPath {
        plugin_id: PluginId,
        path: String,
        reason: AllowedPathRejection,
    },

    #[error("The host of \"{url}\" cannot be given to plugin \"{plugin_id}\": {reason}")]
    InvalidAllowedHost {
        plugin_id: PluginId,
        url: String,
        reason: AllowedHostRejection,
    },

    /// The host of `url` cannot be given to the plugin as a local address
    /// (`GrantPluginLocalHostAccessUseCase`).
    #[error(
        "The host of \"{url}\" cannot be given to plugin \"{plugin_id}\" as a local address: {reason}"
    )]
    InvalidLocalHost {
        plugin_id: PluginId,
        url: String,
        reason: AllowedHostRejection,
    },

    #[error("Host entry \"{entry}\" cannot be given to plugin \"{plugin_id}\": {reason}")]
    InvalidAllowedHostEntry {
        plugin_id: PluginId,
        entry: String,
        reason: AllowedHostEntryRejection,
    },

    #[error("The command of plugin \"{plugin_id}\" was not approved: {}", reason.as_wire())]
    CommandNotApproved {
        plugin_id: PluginId,
        reason: CommandApprovalRefusal,
    },

    #[error("No command waits for an answer under id {request_id}")]
    CommandApprovalNotFound { request_id: String },

    #[error("The command waiting under id {request_id} can be approved once only")]
    CommandApprovalOnceOnly { request_id: String },

    // Infrastructure errors
    #[error("Failed to compute hash")]
    HashComputationFailed,

    #[error("Settings update failed: {0}")]
    Settings(#[from] SettingsError),

    #[error("Storage operation failed: {0}")]
    Storage(#[from] IoError),

    #[error(transparent)]
    Provider(#[from] PluginProviderError),
}
