use super::{
    PluginCapabilities, PluginManifestPreview, PluginSettings, PluginSource, PluginUpdateDiff,
};

/// A local plugin archive as shown before it is imported.
#[derive(Debug, Clone)]
pub struct PluginImportPreview {
    pub manifest: PluginManifestPreview,
    pub capabilities: Option<PluginCapabilities>,
    /// Lowercase hex SHA-256 of the archive that was read. The import is given it back and
    /// refuses a file that hashes differently.
    pub archive_sha256: String,
    /// The installed plugin of the same id, which the import replaces.
    pub replaces: Option<PluginReplacement>,
    /// Nothing is replaced, yet a cache left by a removed plugin of the same id goes to this one.
    pub has_leftover_cache: bool,
}

/// What an import over an installed plugin replaces, and what the new build inherits.
#[derive(Debug, Clone)]
pub struct PluginReplacement {
    /// Stands for the installed state shown here. The import is given it back and refuses a
    /// plugin that is no longer in that state.
    pub token: String,
    /// `None` when the installed plugin cannot be read.
    pub installed: Option<ReplacedPlugin>,
    /// Where the installed plugin came from, when that is recorded and readable.
    pub source: Option<PluginSource>,
    /// Kept for the new build, with the plugin's cache.
    pub settings: Option<PluginSettings>,
    /// The new build starts as soon as it is imported.
    pub enabled: bool,
}

#[derive(Debug, Clone)]
pub struct ReplacedPlugin {
    pub version: String,
    pub diff: PluginUpdateDiff,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PluginImportOutcome {
    Installed,
    /// The files are in place, but the running launcher has not taken them up.
    RestartRequired,
}
