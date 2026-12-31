use aether_core::features::plugins::{
    PluginImportPreview, PluginInstallOutcome, PluginInstallPreview, PluginPermissionsPreview,
    PluginReplacement, ReplacedPlugin, ReplacedSourceStatus,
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
/// `repository_id`, `archive_sha256` and `replaces.token` back.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginInstallPreviewDto {
    #[serde(flatten)]
    pub release: ProviderPluginPreviewDto,
    /// What the provider calls the place the release comes from.
    pub identifier: String,
    /// The provider's own id of the repository, which stays whatever it is called.
    pub repository_id: String,
    /// What the user entered, if the provider answers for it with `identifier`: the plugin was
    /// renamed or given to someone else.
    pub redirected_from: Option<String>,
    pub replaces: Option<PluginReplacementDto>,
    /// Where the replaced plugin came from, against where the release comes from; absent when
    /// nothing is replaced.
    pub replaced_source: Option<ReplacedSourceStatusDto>,
    /// A cache left by a removed plugin of the same id goes to this one.
    pub has_leftover_cache: bool,
}

impl From<PluginInstallPreview> for PluginInstallPreviewDto {
    fn from(value: PluginInstallPreview) -> Self {
        Self {
            release: value.release.into(),
            identifier: value.identifier,
            repository_id: value.repository_id,
            redirected_from: value.redirected_from,
            replaces: value.replaces.map(Into::into),
            replaced_source: value.replaced_source.map(Into::into),
            has_leftover_cache: value.has_leftover_cache,
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(
    tag = "type",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum ReplacedSourceStatusDto {
    /// The launcher last installed the plugin from there.
    Confirmed,
    /// The launcher last installed the plugin from a repository of that name, and does not
    /// remember which one it was.
    NameOnly,
    /// Only the plugin's folder says it is from there.
    Unconfirmed,
    /// The launcher last installed the plugin from another place, or from this one when it was
    /// called otherwise.
    Changed { installed_from: String },
    /// The launcher last installed the plugin from another repository, which had this name.
    OtherRepository,
    /// The plugin's folder names another place.
    RecordedElsewhere { identifier: String },
    /// The plugin's folder says it is from a file.
    File,
    /// Nothing readable says.
    Unknown,
}

impl From<ReplacedSourceStatus> for ReplacedSourceStatusDto {
    fn from(value: ReplacedSourceStatus) -> Self {
        match value {
            ReplacedSourceStatus::Confirmed => Self::Confirmed,
            ReplacedSourceStatus::NameOnly => Self::NameOnly,
            ReplacedSourceStatus::Unconfirmed => Self::Unconfirmed,
            ReplacedSourceStatus::Changed { installed_from } => Self::Changed { installed_from },
            ReplacedSourceStatus::OtherRepository => Self::OtherRepository,
            ReplacedSourceStatus::RecordedElsewhere { identifier } => {
                Self::RecordedElsewhere { identifier }
            }
            ReplacedSourceStatus::File => Self::File,
            ReplacedSourceStatus::Unknown => Self::Unknown,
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
    /// With only the access the user agreed to.
    pub settings: Option<PluginSettingsDto>,
    /// The settings file gives more than that: the new build does not start until the user is
    /// asked about it.
    pub has_unagreed_access: bool,
    pub enabled: bool,
}

impl From<PluginReplacement> for PluginReplacementDto {
    fn from(value: PluginReplacement) -> Self {
        Self {
            token: value.token,
            installed: value.installed.map(Into::into),
            source: value.source.map(Into::into),
            settings: value.settings.map(Into::into),
            has_unagreed_access: value.has_unagreed_access,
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
