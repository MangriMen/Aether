use super::CommandApprovalRefusal;
use crate::features::instance::ManualDownload;

/// Why a call into a plugin failed. Each sandbox limit has its own variant so the user is told
/// which limit the plugin hit, not that "the call failed".
#[derive(thiserror::Error, Debug, Clone, PartialEq, Eq)]
pub enum PluginCallError {
    #[error("the plugin does not export this function")]
    MissingFunction,

    #[error("the plugin exceeded its time limit")]
    Timeout,

    #[error("the plugin exceeded its instruction limit")]
    OutOfFuel,

    #[error("the plugin exceeded its memory limit")]
    OutOfMemory,

    /// The wasm code trapped. A panic in a Rust plugin aborts into `unreachable`, so this is
    /// how a plugin crash arrives.
    #[error("the plugin crashed: {0}")]
    Trap(String),

    /// The plugin ended the process itself (WASI `proc_exit`) with a non-zero code.
    #[error("the plugin exited with code {0}")]
    NonZeroExit(i32),

    /// The error the plugin itself reported.
    #[error("{0}")]
    Plugin(String),

    /// The plugin reported that a command it asked for was not run, and why. `details` is the
    /// plugin's own text.
    #[error("the command was not approved: {}", reason.as_wire())]
    CommandNotApproved {
        reason: CommandApprovalRefusal,
        details: String,
    },

    /// The plugin reported that a network host function refused `host`: it is not in the
    /// plugin's allowed hosts. `details` is the plugin's own text.
    #[error("the host is not allowed: {host}")]
    HostNotAllowed { host: String, details: String },

    /// The plugin reported that a network host function refused `host` on `port`: it resolves
    /// to a non-public address the user has not granted it. `details` is the plugin's own text.
    #[error("the address of the host is not allowed: {host}:{port}")]
    AddressBlocked {
        host: String,
        port: u16,
        details: String,
    },

    /// The plugin reported that its pack has files only the user can download, at least one.
    /// `details` is the plugin's own text.
    #[error("{details}")]
    ManualDownloadsNeeded {
        downloads: Vec<ManualDownload>,
        details: String,
    },

    /// Any failure the plugin reported, in an update that had begun to change the instance's
    /// files and left what is not to be played.
    #[error(transparent)]
    FilesChanged(Box<Self>),

    /// The call input did not serialize or the plugin's output did not deserialize.
    #[error("the plugin exchanged malformed data: {0}")]
    Codec(String),

    /// The call was made while the plugin was still handling a call that led to it, through its
    /// host functions. Waiting for its turn would wait for itself, so it is refused.
    #[error("the plugin was called again from inside its own call")]
    Reentrant,
}

impl PluginCallError {
    /// The failure itself, without the mark that files were changed before it.
    pub(crate) fn without_files_changed(&self) -> &Self {
        match self {
            Self::FilesChanged(error) => error.without_files_changed(),
            error => error,
        }
    }
}
