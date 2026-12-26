use aether_core::features::plugins::{
    PluginImportOutcome, PluginImportPreview, PluginReplacement, ReplacedPlugin,
};
use serde::Serialize;
use specta::Type;

use super::{
    PluginCapabilitiesDto, PluginManifestPreviewDto, PluginSettingsDto, PluginSourceDto,
    PluginUpdateDiffDto,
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
pub enum PluginImportOutcomeDto {
    Installed,
    /// The files are in place, but the plugin is taken up only after a restart.
    RestartRequired,
}

impl From<PluginImportOutcome> for PluginImportOutcomeDto {
    fn from(value: PluginImportOutcome) -> Self {
        match value {
            PluginImportOutcome::Installed => Self::Installed,
            PluginImportOutcome::RestartRequired => Self::RestartRequired,
        }
    }
}
