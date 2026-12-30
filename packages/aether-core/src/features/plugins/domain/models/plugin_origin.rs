use super::{PluginSource, PluginSourceType};

/// A release the launcher put in place itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PluginInstall {
    /// The [`hash`] of the plugin as it was installed.
    ///
    /// [`hash`]: super::Plugin::hash
    pub build: String,
    pub source_type: PluginSourceType,
    /// As the provider names the plugin, such as `owner/repo`.
    pub identifier: String,
}

impl PluginInstall {
    /// Whether `source` names the place this release came from.
    pub(crate) fn is_from(&self, source: &PluginSource) -> bool {
        matches!(
            source,
            PluginSource::Remote { source_type, identifier, .. }
                if *source_type == self.source_type && *identifier == self.identifier
        )
    }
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
