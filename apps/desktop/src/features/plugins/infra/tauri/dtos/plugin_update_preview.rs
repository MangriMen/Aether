use aether_core::features::plugins::{
    AllowedHostChange, CapabilityChange, CapabilityKind, ConfirmedPluginUpdate, HostFunctionChange,
    PluginUpdateDiff, PluginUpdatePreview, PluginUpdateSource, UpdateSourceStatus,
};
use serde::{Deserialize, Serialize};
use specta::Type;

use super::{
    HostFunctionRiskDto, PluginSettingsDto, PluginSourceTypeDto, ProviderPluginPreviewDto,
};

/// A release of an installed plugin as shown before the update to it. The update is given the
/// parts [`ConfirmedPluginUpdateDto`] lists back, so it installs what is shown here or nothing.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginUpdatePreviewDto {
    pub release: ProviderPluginPreviewDto,
    pub source: PluginUpdateSourceDto,
    /// The version installed now, which `diff` is taken against.
    pub installed_version: String,
    pub diff: PluginUpdateDiffDto,
    /// The access the user gave the installed version, which the release inherits.
    pub settings: Option<PluginSettingsDto>,
    /// The settings file gives more than that: the new build does not start until the user is
    /// asked about it.
    pub has_unagreed_access: bool,
    pub token: String,
}

impl From<PluginUpdatePreview> for PluginUpdatePreviewDto {
    fn from(value: PluginUpdatePreview) -> Self {
        Self {
            release: value.release.into(),
            source: value.source.into(),
            installed_version: value.installed_version,
            diff: value.diff.into(),
            settings: value.settings.map(Into::into),
            has_unagreed_access: value.has_unagreed_access,
            token: value.token,
        }
    }
}

/// Where the update comes from. `identifier` is what the provider calls the plugin now, whatever
/// the plugin's folder says.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginUpdateSourceDto {
    pub source_type: PluginSourceTypeDto,
    pub identifier: String,
    /// The provider's own id of the repository, which stays whatever it is called.
    pub repository_id: String,
    pub status: UpdateSourceStatusDto,
}

impl From<PluginUpdateSource> for PluginUpdateSourceDto {
    fn from(value: PluginUpdateSource) -> Self {
        Self {
            source_type: value.source_type.into(),
            identifier: value.identifier,
            repository_id: value.repository_id,
            status: value.status.into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(
    tag = "type",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum UpdateSourceStatusDto {
    /// The launcher installed the plugin from there.
    Confirmed,
    /// The launcher installed the plugin from a repository of that name, and does not remember
    /// which one it was.
    NameOnly,
    /// The launcher does not remember where the installed files came from.
    Unconfirmed,
    /// Nor that, and the plugin's folder names another place, `from`, which the provider answers
    /// for with this one.
    Redirected { from: String },
    /// The launcher installed the plugin from another place. It may be a former name of this one
    /// when the launcher does not remember which repository had it.
    Changed { installed_from: String },
    /// The launcher installed the plugin from this very repository, called `installed_from` then.
    Renamed { installed_from: String },
    /// The launcher installed the plugin from another repository, which had the name of this one.
    OtherRepository,
}

impl From<UpdateSourceStatus> for UpdateSourceStatusDto {
    fn from(value: UpdateSourceStatus) -> Self {
        match value {
            UpdateSourceStatus::Confirmed => Self::Confirmed,
            UpdateSourceStatus::NameOnly => Self::NameOnly,
            UpdateSourceStatus::Unconfirmed => Self::Unconfirmed,
            UpdateSourceStatus::Redirected { from } => Self::Redirected { from },
            UpdateSourceStatus::Changed { installed_from } => Self::Changed { installed_from },
            UpdateSourceStatus::Renamed { installed_from } => Self::Renamed { installed_from },
            UpdateSourceStatus::OtherRepository => Self::OtherRepository,
        }
    }
}

/// The update the user agreed to, each part as the preview showed it. All of it is required: an
/// update nobody was shown the source of cannot be asked for.
#[derive(Debug, Clone, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ConfirmedPluginUpdateDto {
    pub source_type: PluginSourceTypeDto,
    pub identifier: String,
    pub repository_id: String,
    pub tag: String,
    pub archive_sha256: String,
    pub token: String,
}

impl From<ConfirmedPluginUpdateDto> for ConfirmedPluginUpdate {
    fn from(value: ConfirmedPluginUpdateDto) -> Self {
        Self {
            source_type: value.source_type.into(),
            identifier: value.identifier,
            repository_id: value.repository_id,
            tag: value.tag,
            archive_sha256: value.archive_sha256,
            token: value.token,
        }
    }
}

/// What the release asks for that the installed version does not ("added"), and what it gives up
/// ("removed"). Computed and classified by the core: the frontend only shows it.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PluginUpdateDiffDto {
    pub added_host_functions: Vec<HostFunctionChangeDto>,
    pub removed_host_functions: Vec<HostFunctionChangeDto>,
    /// Risks the release carries that the installed version does not.
    pub added_risks: Vec<HostFunctionRiskDto>,
    pub added_allowed_hosts: Vec<AllowedHostChangeDto>,
    pub removed_allowed_hosts: Vec<String>,
    pub added_capabilities: Vec<CapabilityChangeDto>,
    pub removed_capabilities: Vec<CapabilityChangeDto>,
    /// Capabilities both have under the same kind and id but declare differently, such as a
    /// content provider that now serves another platform.
    pub changed_capabilities: Vec<CapabilityChangeDto>,
    /// The release may do something the user is warned about that the installed version may not.
    pub adds_risk: bool,
    /// Both versions ask for the same.
    pub is_empty: bool,
}

impl From<PluginUpdateDiff> for PluginUpdateDiffDto {
    fn from(value: PluginUpdateDiff) -> Self {
        let adds_risk = value.adds_risk();
        let is_empty = value.is_empty();
        Self {
            added_host_functions: value
                .added_host_functions
                .into_iter()
                .map(Into::into)
                .collect(),
            removed_host_functions: value
                .removed_host_functions
                .into_iter()
                .map(Into::into)
                .collect(),
            added_risks: value.added_risks.into_iter().map(Into::into).collect(),
            added_allowed_hosts: value
                .added_allowed_hosts
                .into_iter()
                .map(Into::into)
                .collect(),
            removed_allowed_hosts: value.removed_allowed_hosts,
            added_capabilities: value
                .added_capabilities
                .into_iter()
                .map(Into::into)
                .collect(),
            removed_capabilities: value
                .removed_capabilities
                .into_iter()
                .map(Into::into)
                .collect(),
            changed_capabilities: value
                .changed_capabilities
                .into_iter()
                .map(Into::into)
                .collect(),
            adds_risk,
            is_empty,
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct HostFunctionChangeDto {
    pub name: String,
    pub risk: Option<HostFunctionRiskDto>,
}

impl From<HostFunctionChange> for HostFunctionChangeDto {
    fn from(value: HostFunctionChange) -> Self {
        Self {
            name: value.name,
            risk: value.risk.map(Into::into),
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct AllowedHostChangeDto {
    pub entry: String,
    /// The entry admits far more than one site.
    pub wide: bool,
}

impl From<AllowedHostChange> for AllowedHostChangeDto {
    fn from(value: AllowedHostChange) -> Self {
        Self {
            entry: value.entry,
            wide: value.wide,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum CapabilityKindDto {
    Importer,
    Updater,
    ContentProvider,
}

impl From<CapabilityKind> for CapabilityKindDto {
    fn from(value: CapabilityKind) -> Self {
        match value {
            CapabilityKind::Importer => Self::Importer,
            CapabilityKind::Updater => Self::Updater,
            CapabilityKind::ContentProvider => Self::ContentProvider,
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct CapabilityChangeDto {
    pub kind: CapabilityKindDto,
    pub id: String,
    pub name: String,
}

impl From<CapabilityChange> for CapabilityChangeDto {
    fn from(value: CapabilityChange) -> Self {
        Self {
            kind: value.kind.into(),
            id: value.id,
            name: value.name,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn should_refuse_an_update_when_any_part_of_what_was_shown_is_missing() {
        let shown = serde_json::json!({
            "sourceType": "github",
            "identifier": "owner/repo",
            "repositoryId": "1",
            "tag": "v2",
            "archiveSha256": "abc123",
            "token": "token",
        });
        assert!(serde_json::from_value::<ConfirmedPluginUpdateDto>(shown.clone()).is_ok());

        for part in shown.as_object().unwrap().keys() {
            let mut without = shown.clone();
            without.as_object_mut().unwrap().remove(part);

            assert!(
                serde_json::from_value::<ConfirmedPluginUpdateDto>(without).is_err(),
                "{part}"
            );
        }
    }
}
