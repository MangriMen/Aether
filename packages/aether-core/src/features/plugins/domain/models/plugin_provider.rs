use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Serialize};

use super::{PluginCapabilities, PluginManifestPreview, PluginSettings, PluginUpdateDiff};

/// Identifies the source type for a plugin provider.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PluginSourceType {
    GitHub,
    Local,
}

impl FromStr for PluginSourceType {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "github" | "git_hub" => Ok(Self::GitHub),
            "local" => Ok(Self::Local),
            _ => Err(()),
        }
    }
}

impl fmt::Display for PluginSourceType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::GitHub => write!(f, "github"),
            Self::Local => write!(f, "local"),
        }
    }
}

/// The releases a provider lists; their contents come from the archive.
///
/// Whose they are is what the provider answered, not what it was asked: it may answer for a former
/// name of the plugin.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderPluginPreview {
    /// In the form the provider normalizes an identifier to.
    pub identifier: String,
    /// Owner / namespace within the source (e.g., GitHub owner).
    pub owner: String,
    /// Repository / project name within the source.
    pub repo: String,
    /// Available releases/versions.
    pub releases: Vec<ProviderReleaseInfo>,
}

/// The releases of a plugin that can be installed, each with an archive, and the one a preview
/// starts from. Nothing of what is inside an archive: that is read per release.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginReleaseListing {
    pub owner: String,
    pub repo: String,
    pub releases: Vec<ProviderReleaseInfo>,
    /// The first stable release, else the first.
    pub default_tag: String,
}

/// A release as shown before install, read from its archive rather than from publisher metadata.
#[derive(Debug, Clone)]
pub struct PluginReleasePreview {
    pub tag: String,
    pub manifest: PluginManifestPreview,
    pub capabilities: Option<PluginCapabilities>,
    /// Lowercase hex SHA-256 of the archive that was read. The install or update is given it
    /// back and refuses an archive that hashes differently.
    pub archive_sha256: String,
}

/// A release of an installed plugin as shown before the update to it.
#[derive(Debug, Clone)]
pub struct PluginUpdatePreview {
    pub release: PluginReleasePreview,
    pub source: PluginUpdateSource,
    /// The version installed now, which `diff` is taken against.
    pub installed_version: String,
    pub diff: PluginUpdateDiff,
    /// The access the user gave the installed version, which the release inherits.
    pub settings: Option<PluginSettings>,
    /// See [`PluginReplacement::has_unagreed_access`].
    ///
    /// [`PluginReplacement::has_unagreed_access`]: super::PluginReplacement::has_unagreed_access
    pub has_unagreed_access: bool,
    /// Stands for the installed state shown here. The update is given it back and refuses a
    /// plugin that is no longer in that state.
    pub token: String,
}

/// Where an update comes from. The plugin's folder says so, and so anyone who can write there.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PluginUpdateSource {
    pub source_type: PluginSourceType,
    /// What the provider calls the plugin now, such as `owner/repo`, whatever the folder calls it.
    pub identifier: String,
    /// The provider's own id of the repository, which stays whatever it is called.
    pub repository_id: String,
    pub status: UpdateSourceStatus,
}

/// What the launcher itself knows of an update's source.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UpdateSourceStatus {
    /// The launcher installed the plugin from there.
    Confirmed,
    /// The launcher installed the plugin from a repository of that name, and did not remember
    /// then which one it was: another may have taken the name since.
    NameOnly,
    /// The launcher does not remember where the installed files came from.
    Unconfirmed,
    /// Nor that, and the plugin's folder names another place, `from`: the provider answers for
    /// it with this one, as the plugin was renamed or given to someone else.
    Redirected { from: String },
    /// The launcher installed the plugin from another place. It may be a former name of this one
    /// when the launcher does not remember which repository had it.
    Changed { installed_from: String },
    /// The launcher installed the plugin from this very repository, called `installed_from` then.
    /// Whose it is now is not known.
    Renamed { installed_from: String },
    /// The launcher installed the plugin from another repository, which had the name of this one.
    OtherRepository,
}

/// The update a user agreed to, every part of it as [`PluginUpdatePreview`] showed it. Nothing
/// else is installed, and nothing at all if any part no longer holds.
#[derive(Debug, Clone)]
pub struct ConfirmedPluginUpdate {
    pub source_type: PluginSourceType,
    pub identifier: String,
    pub repository_id: String,
    pub tag: String,
    /// Hex, in any case.
    pub archive_sha256: String,
    pub token: String,
}

/// Information about a single release from a provider.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderReleaseInfo {
    pub tag_name: String,
    pub version: String,
    pub is_prerelease: bool,
    pub published_at: String,
    pub html_url: String,
    pub download_url: String,
}

/// Result of checking for updates from a provider.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderUpdateInfo {
    pub current_version: String,
    pub current_tag: String,
    pub latest_version: Option<String>,
    pub latest_tag: Option<String>,
    pub has_update: bool,
    pub all_releases: Vec<ProviderReleaseInfo>,
}

/// A registered provider as the user is offered it.
#[derive(Debug, Clone, PartialEq)]
pub struct PluginProviderInfo {
    pub source_type: PluginSourceType,
    /// The provider's own name, shown as it is.
    pub name: String,
}
