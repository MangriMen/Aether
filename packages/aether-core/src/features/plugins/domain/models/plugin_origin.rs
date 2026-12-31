use super::PluginSourceType;

/// A release the launcher put in place itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PluginInstall {
    /// Tells the files as they were installed from any others, the README included.
    pub files: String,
    pub source_type: PluginSourceType,
    /// As the provider names the plugin, such as `owner/repo`.
    pub identifier: String,
    /// The provider's own id of the repository that had that name then. `None` for an install by
    /// a launcher that did not remember it.
    pub repository_id: Option<String>,
}

/// Where a plugin came from, as far as the launcher can answer for it. What the plugin's folder
/// says of itself is no proof: whoever copies the folder in writes that too.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PluginOrigin {
    /// The launcher installed these very files from a release of `identifier`.
    Release { identifier: String },
    /// The folder says it was installed from a release, and the launcher does not remember it:
    /// it was before the launcher began to, or the files were added or changed by hand.
    Unconfirmed,
    /// From an archive on this computer, or copied into the folder.
    Local,
}
