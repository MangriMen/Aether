use super::{
    PluginCapabilities, PluginManifestPreview, PluginReleasePreview, PluginSettings, PluginSource,
    PluginUpdateDiff,
};

/// A provider's release as shown before it is installed.
#[derive(Debug, Clone)]
pub struct PluginInstallPreview {
    pub release: PluginReleasePreview,
    /// What the provider calls the place the release comes from. The install is given it back,
    /// refuses a release from elsewhere, and records it.
    pub identifier: String,
    /// What the user entered, as the provider normalizes it, if the provider answers for it
    /// with `identifier`: the plugin was renamed or given to someone else.
    pub redirected_from: Option<String>,
    /// The replaced plugin is not recorded as coming from this source: it came from another one
    /// or a file, or nothing readable says.
    pub changes_source: bool,
    /// The installed plugin of the same id, which the install replaces.
    pub replaces: Option<PluginReplacement>,
    /// Nothing is replaced, yet a cache left by a removed plugin of the same id goes to this one.
    pub has_leftover_cache: bool,
}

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

/// What an install over an installed plugin replaces, and what the new build inherits.
#[derive(Debug, Clone)]
pub struct PluginReplacement {
    /// Stands for the installed state shown here. The install is given it back and refuses a
    /// plugin that is no longer in that state.
    pub token: String,
    /// `None` when the installed plugin cannot be read.
    pub installed: Option<ReplacedPlugin>,
    /// Where the installed plugin came from, when that is recorded and readable.
    pub source: Option<PluginSource>,
    /// Kept for the new build, with the plugin's cache.
    pub settings: Option<PluginSettings>,
    /// The new build starts as soon as it is installed.
    pub enabled: bool,
}

#[derive(Debug, Clone)]
pub struct ReplacedPlugin {
    pub version: String,
    pub diff: PluginUpdateDiff,
}

/// What a plugin already in the plugins folder may do, as shown before the user agrees to it.
#[derive(Debug, Clone)]
pub struct PluginPermissionsPreview {
    pub manifest: PluginManifestPreview,
    pub capabilities: Option<PluginCapabilities>,
    /// The access its settings file gives it.
    pub settings: Option<PluginSettings>,
    /// The hosts of `settings` that admit far more than one site.
    pub wide_settings_hosts: Vec<String>,
    /// What of the access in `settings` the user has not agreed to; `None` when nothing was
    /// agreed to, and so all of it is new.
    pub new_access: Option<PluginSettings>,
    /// Without `new_access` the plugin may run: it asks for nothing new itself.
    pub can_decline_new_access: bool,
    /// Against what the user agreed to before; `None` when nothing was agreed to.
    pub diff: Option<PluginUpdateDiff>,
    /// Stands for the files shown here. The agreement is given it back and is refused for a
    /// plugin whose files are no longer these.
    pub token: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PluginInstallOutcome {
    Installed,
    /// The files are in place, but the running launcher has not taken them up.
    RestartRequired,
}
