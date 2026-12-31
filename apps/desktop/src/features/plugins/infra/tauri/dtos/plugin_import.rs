use aether_core::features::plugins::{
    PluginImportPreview, PluginInstallOutcome, PluginInstallPreview, PluginPermissionsPreview,
    PluginReplacement, ReplacedPlugin,
};
use serde::Serialize;
use specta::Type;

use super::{
    PluginCapabilitiesDto, PluginManifestPreviewDto, PluginSettingsDto, PluginSourceDto,
    PluginUpdateDiffDto, ProviderPluginPreviewDto,
};

/// A local plugin archive as shown before it is imported. The import is given `archive_sha256`
/// and `replaces.token` back, so it installs what is shown here over what is shown here, or
/// nothing.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginImportPreviewDto {
    pub manifest: PluginManifestPreviewDto,
    pub capabilities: Option<PluginCapabilitiesDto>,
    pub archive_sha256: String,
    pub replaces: Option<PluginReplacementDto>,
    /// A cache left by a removed plugin of the same id goes to this one.
    pub has_leftover_cache: bool,
}

impl From<PluginImportPreview> for PluginImportPreviewDto {
    fn from(value: PluginImportPreview) -> Self {
        Self {
            manifest: value.manifest.into(),
            capabilities: value.capabilities.map(Into::into),
            archive_sha256: value.archive_sha256,
            replaces: value.replaces.map(Into::into),
            has_leftover_cache: value.has_leftover_cache,
        }
    }
}

/// A provider's release as shown before it is installed. The install is given `identifier`,
/// `archive_sha256` and `replaces.token` back.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginInstallPreviewDto {
    #[serde(flatten)]
    pub release: ProviderPluginPreviewDto,
    /// What the provider calls the place the release comes from.
    pub identifier: String,
    /// What the user entered, if the provider answers for it with `identifier`: the plugin was
    /// renamed or given to someone else.
    pub redirected_from: Option<String>,
    /// The replaced plugin is not recorded as coming from this source: it came from another one
    /// or a file, or nothing readable says.
    pub changes_source: bool,
    pub replaces: Option<PluginReplacementDto>,
    /// A cache left by a removed plugin of the same id goes to this one.
    pub has_leftover_cache: bool,
}

impl From<PluginInstallPreview> for PluginInstallPreviewDto {
    fn from(value: PluginInstallPreview) -> Self {
        Self {
            release: value.release.into(),
            identifier: value.identifier,
            redirected_from: value.redirected_from,
            changes_source: value.changes_source,
            replaces: value.replaces.map(Into::into),
            has_leftover_cache: value.has_leftover_cache,
        }
    }
}

/// What an installed plugin may do, as shown before it is enabled for the first time. The
/// confirmation is given `token` back, so what is agreed to is what is shown here, or nothing.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginPermissionsPreviewDto {
    pub manifest: PluginManifestPreviewDto,
    pub capabilities: Option<PluginCapabilitiesDto>,
    /// The access its settings give it, agreed to or not.
    pub settings: Option<PluginSettingsDto>,
    /// The entries of `settings.allowed_hosts` that admit far more than one site.
    pub wide_settings_hosts: Vec<String>,
    /// What of the access in `settings` the user has not agreed to; absent when nothing was
    /// agreed to, and so all of it is new.
    pub new_access: Option<PluginSettingsDto>,
    /// `decline_new_plugin_access` would let the plugin be enabled without `new_access`: the
    /// plugin asks for nothing new itself.
    pub can_decline_new_access: bool,
    /// Against what the user agreed to before; absent when nothing was.
    pub diff: Option<PluginUpdateDiffDto>,
    pub token: String,
}

impl From<PluginPermissionsPreview> for PluginPermissionsPreviewDto {
    fn from(value: PluginPermissionsPreview) -> Self {
        Self {
            manifest: value.manifest.into(),
            capabilities: value.capabilities.map(Into::into),
            settings: value.settings.map(Into::into),
            wide_settings_hosts: value.wide_settings_hosts,
            new_access: value.new_access.map(Into::into),
            can_decline_new_access: value.can_decline_new_access,
            diff: value.diff.map(Into::into),
            token: value.token,
        }
    }
}

/// The installed plugin of the same id, and what the new build inherits from it.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginReplacementDto {
    pub token: String,
    /// Absent when the installed plugin cannot be read.
    pub installed: Option<ReplacedPluginDto>,
    pub source: Option<PluginSourceDto>,
    pub settings: Option<PluginSettingsDto>,
    pub enabled: bool,
}

impl From<PluginReplacement> for PluginReplacementDto {
    fn from(value: PluginReplacement) -> Self {
        Self {
            token: value.token,
            installed: value.installed.map(Into::into),
            source: value.source.map(Into::into),
            settings: value.settings.map(Into::into),
            enabled: value.enabled,
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ReplacedPluginDto {
    pub version: String,
    pub diff: PluginUpdateDiffDto,
}

impl From<ReplacedPlugin> for ReplacedPluginDto {
    fn from(value: ReplacedPlugin) -> Self {
        Self {
            version: value.version,
            diff: value.diff.into(),
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum PluginInstallOutcomeDto {
    Installed,
    /// The files are in place, but the plugin is taken up only after a restart.
    RestartRequired,
}

impl From<PluginInstallOutcome> for PluginInstallOutcomeDto {
    fn from(value: PluginInstallOutcome) -> Self {
        match value {
            PluginInstallOutcome::Installed => Self::Installed,
            PluginInstallOutcome::RestartRequired => Self::RestartRequired,
        }
    }
}
