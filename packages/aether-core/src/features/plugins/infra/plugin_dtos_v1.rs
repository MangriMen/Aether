use serde::{Deserialize, Serialize};

use crate::features::{
    instance::{
        CapabilityId, CapabilityMetadata, ContentProviderCapabilityMetadata,
        ImporterCapabilityMetadata, PlatformId, UpdaterCapabilityMetadata,
    },
    plugins::{
        AllowedPath, AllowedPathInput, CommandApproval, CommandIdentity, IgnoredAllowedPath,
        LocalHost, ManifestError, PluginCapabilities, PluginContentProviderCapability,
        PluginImporterCapability, PluginSettings, PluginUpdaterCapability, ProviderHandlers,
    },
};

/// DTO for `PluginCapabilities` that can be read/written as JSON file.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginCapabilitiesV1 {
    pub importers: Option<Vec<PluginImporterCapabilityV1>>,
    pub updaters: Option<Vec<PluginUpdaterCapabilityV1>>,
    pub content_providers: Option<Vec<PluginContentProviderCapabilityV1>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginImporterCapabilityV1 {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub field_label: Option<String>,
    #[serde(default)]
    pub supported_extensions: Vec<String>,
    #[serde(default)]
    pub pick_folder: bool,
    pub handler: String,
    pub list_optional_files: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginUpdaterCapabilityV1 {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub handler: String,
    pub list_optional_files: Option<String>,
}

/// A content provider entry of `capabilities.json`.
///
/// What the provider supports is read from `handlers` alone; keys the core does not know are
/// ignored.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginContentProviderCapabilityV1 {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub platform: Option<String>,
    pub handlers: ProviderHandlersV1,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderHandlersV1 {
    pub search: String,
    pub get_content: String,
    pub list_version: Option<String>,
    pub check_compatibility: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolve_file: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolve_install_plan: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolve_pack_metadata: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub get_contents_metadata: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub get_versions_metadata: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub get_authors: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub get_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub get_search_capabilities: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PluginSettingsV1 {
    pub allowed_hosts: Vec<String>,
    /// `host` or `host:port`, as [`LocalHost`] writes it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub local_hosts: Vec<String>,
    pub allowed_paths: Vec<AllowedPathV1>,

    #[serde(default)]
    pub force_enabled_at_api_version: Option<String>,

    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub command_approvals: Vec<CommandApprovalV1>,
}

/// One `[[commandApprovals]]` entry.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CommandApprovalV1 {
    pub jar_sha256: String,
    #[serde(default)]
    pub jvm_options: Vec<String>,
    pub plugin_sha256: String,
    pub jar: String,
    pub approved_at: chrono::DateTime<chrono::Utc>,
    // Not there in an entry of a launcher that remembered the program only. A required field would
    // make the whole file unreadable over one.
    #[serde(default)]
    pub command_sha256: Option<String>,
    #[serde(default)]
    pub files_sha256: Option<String>,
    #[serde(default)]
    pub current_dir: Option<String>,
}

impl CommandApprovalV1 {
    /// `None` for an entry that does not say which run was approved: it gives nothing, and the user
    /// is asked again.
    pub(super) fn into_approval(self) -> Option<CommandApproval> {
        Some(CommandApproval {
            identity: CommandIdentity {
                jar_sha256: self.jar_sha256,
                jvm_options: self.jvm_options,
                command_sha256: self.command_sha256?,
                files_sha256: self.files_sha256?,
            },
            plugin_sha256: self.plugin_sha256,
            jar: self.jar,
            current_dir: self.current_dir?,
            approved_at: self.approved_at,
        })
    }
}

impl From<CommandApproval> for CommandApprovalV1 {
    fn from(approval: CommandApproval) -> Self {
        Self {
            jar_sha256: approval.identity.jar_sha256,
            jvm_options: approval.identity.jvm_options,
            plugin_sha256: approval.plugin_sha256,
            jar: approval.jar,
            approved_at: approval.approved_at,
            command_sha256: Some(approval.identity.command_sha256),
            files_sha256: Some(approval.identity.files_sha256),
            current_dir: Some(approval.current_dir),
        }
    }
}

/// One folder of `PluginSettingsV1::allowed_paths`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(untagged)]
pub enum AllowedPathV1 {
    #[serde(rename_all = "camelCase")]
    Mapping {
        host: String,
        plugin: String,
        #[serde(default = "read_only_by_default")]
        read_only: bool,
    },
    /// `[host, plugin]`, the format without rights. Read as read-only: write access has to be
    /// given explicitly.
    Legacy(String, String),
}

fn read_only_by_default() -> bool {
    true
}

impl From<AllowedPathV1> for AllowedPathInput {
    fn from(v1: AllowedPathV1) -> Self {
        match v1 {
            AllowedPathV1::Mapping {
                host,
                plugin,
                read_only,
            } => Self {
                host,
                plugin,
                read_only,
            },
            AllowedPathV1::Legacy(host, plugin) => Self {
                host,
                plugin,
                read_only: true,
            },
        }
    }
}

impl From<AllowedPathInput> for AllowedPathV1 {
    fn from(input: AllowedPathInput) -> Self {
        Self::Mapping {
            host: input.host,
            plugin: input.plugin,
            read_only: input.read_only,
        }
    }
}

impl From<AllowedPath> for AllowedPathV1 {
    fn from(path: AllowedPath) -> Self {
        AllowedPathInput::from(path).into()
    }
}

// ── Converters V1 → Domain ──

/// A capability id outside the scheme is refused as the manifest field it came from: the
/// ids become parts of `plugin_id#capability_id`.
fn capability_id(field: &str, value: String) -> Result<CapabilityId, ManifestError> {
    CapabilityId::try_from(value).map_err(|e| ManifestError::InvalidId {
        field: field.to_owned(),
        value: e.value,
    })
}

/// A platform outside the id scheme is refused as the manifest field it came from: it becomes
/// part of `ProviderRef`.
fn platform_id(field: &str, value: String) -> Result<PlatformId, ManifestError> {
    PlatformId::try_from(value).map_err(|e| ManifestError::InvalidId {
        field: field.to_owned(),
        value: e.value,
    })
}

impl TryFrom<PluginCapabilitiesV1> for PluginCapabilities {
    type Error = ManifestError;

    fn try_from(v1: PluginCapabilitiesV1) -> Result<Self, Self::Error> {
        Ok(Self {
            importers: v1
                .importers
                .unwrap_or_default()
                .into_iter()
                .map(|i| {
                    Ok(PluginImporterCapability {
                        metadata: ImporterCapabilityMetadata {
                            base: CapabilityMetadata {
                                id: capability_id("importers[].id", i.id)?,
                                name: i.name,
                                description: i.description,
                                icon: i.icon,
                            },
                            field_label: i.field_label,
                            supported_extensions: i.supported_extensions,
                            pick_folder: i.pick_folder,
                        },
                        handler: i.handler,
                        list_optional_files: i.list_optional_files,
                    })
                })
                .collect::<Result<_, ManifestError>>()?,
            updaters: v1
                .updaters
                .unwrap_or_default()
                .into_iter()
                .map(|u| {
                    Ok(PluginUpdaterCapability {
                        metadata: UpdaterCapabilityMetadata {
                            base: CapabilityMetadata {
                                id: capability_id("updaters[].id", u.id)?,
                                name: u.name,
                                description: u.description,
                                icon: u.icon,
                            },
                        },
                        handler: u.handler,
                        list_optional_files: u.list_optional_files,
                    })
                })
                .collect::<Result<_, ManifestError>>()?,
            content_providers: v1
                .content_providers
                .unwrap_or_default()
                .into_iter()
                .map(|cp| {
                    Ok(PluginContentProviderCapability {
                        metadata: ContentProviderCapabilityMetadata {
                            base: CapabilityMetadata {
                                id: capability_id("contentProviders[].id", cp.id)?,
                                name: cp.name,
                                description: cp.description,
                                icon: cp.icon,
                            },
                            platform: cp
                                .platform
                                .map(|p| platform_id("contentProviders[].platform", p))
                                .transpose()?,
                        },
                        handlers: ProviderHandlers {
                            search: cp.handlers.search,
                            get_content: cp.handlers.get_content,
                            list_version: cp.handlers.list_version,
                            check_compatibility: cp.handlers.check_compatibility,
                            resolve_file: cp.handlers.resolve_file,
                            resolve_install_plan: cp.handlers.resolve_install_plan,
                            resolve_pack_metadata: cp.handlers.resolve_pack_metadata,
                            get_contents_metadata: cp.handlers.get_contents_metadata,
                            get_versions_metadata: cp.handlers.get_versions_metadata,
                            get_authors: cp.handlers.get_authors,
                            get_version: cp.handlers.get_version,
                            get_search_capabilities: cp.handlers.get_search_capabilities,
                        },
                    })
                })
                .collect::<Result<_, ManifestError>>()?,
        })
    }
}

impl From<PluginSettingsV1> for PluginSettings {
    fn from(v1: PluginSettingsV1) -> Self {
        let mut allowed_paths = Vec::with_capacity(v1.allowed_paths.len());
        let mut ignored_paths = Vec::new();

        // One folder that is not valid must not make the whole file unreadable.
        for path in v1.allowed_paths {
            let input = AllowedPathInput::from(path);

            match input.clone().parse() {
                Ok(path) => allowed_paths.push(path),
                Err(reason) => {
                    // Debug, not warn: the file is read on every get and list.
                    tracing::debug!(
                        "Ignoring folder '{}' -> '{}' in the plugin settings: {reason}.",
                        input.host,
                        input.plugin
                    );
                    ignored_paths.push(IgnoredAllowedPath {
                        path: input,
                        reason,
                    });
                }
            }
        }

        // A local host this launcher did not write is not granted: it might admit more than
        // the user confirmed. Dropped, so the next save does not keep it either.
        let local_hosts = v1
            .local_hosts
            .iter()
            .filter_map(|entry| match LocalHost::parse(entry) {
                Ok(local) => Some(local),
                Err(reason) => {
                    tracing::warn!(
                        "Ignoring local host '{entry}' in the plugin settings: {reason}"
                    );
                    None
                }
            })
            .collect();

        // The consents are read through this conversion too, so an approval without its run is
        // dropped from both. Left in the settings alone, it would count as access nobody agreed
        // to, and the plugin would not start.
        let command_approvals = v1
            .command_approvals
            .into_iter()
            .filter_map(|entry| {
                let jar = entry.jar.clone();
                let approval = entry.into_approval();
                if approval.is_none() {
                    // Debug, not warn: the file is read on every get and list.
                    tracing::debug!(
                        "Ignoring the approval of '{jar}' in the plugin settings: it does not say \
                         for which run."
                    );
                }
                approval
            })
            .collect();

        Self {
            allowed_hosts: v1.allowed_hosts,
            local_hosts,
            allowed_paths,
            ignored_paths,
            force_enabled_at_api_version: v1.force_enabled_at_api_version,
            command_approvals,
        }
    }
}

// ── Converters Domain → V1 ──

impl From<PluginCapabilities> for PluginCapabilitiesV1 {
    fn from(v: PluginCapabilities) -> Self {
        Self {
            importers: Some(
                v.importers
                    .into_iter()
                    .map(|i| PluginImporterCapabilityV1 {
                        id: i.metadata.base.id.to_string(),
                        name: i.metadata.base.name.clone(),
                        description: i.metadata.base.description.clone(),
                        icon: i.metadata.base.icon.clone(),
                        field_label: i.metadata.field_label.clone(),
                        supported_extensions: i.metadata.supported_extensions.clone(),
                        pick_folder: i.metadata.pick_folder,
                        handler: i.handler,
                        list_optional_files: i.list_optional_files,
                    })
                    .collect(),
            ),
            updaters: Some(
                v.updaters
                    .into_iter()
                    .map(|u| PluginUpdaterCapabilityV1 {
                        id: u.metadata.base.id.to_string(),
                        name: u.metadata.base.name.clone(),
                        description: u.metadata.base.description.clone(),
                        icon: u.metadata.base.icon.clone(),
                        handler: u.handler,
                        list_optional_files: u.list_optional_files,
                    })
                    .collect(),
            ),
            content_providers: Some(
                v.content_providers
                    .into_iter()
                    .map(|cp| PluginContentProviderCapabilityV1 {
                        id: cp.metadata.base.id.to_string(),
                        name: cp.metadata.base.name.clone(),
                        description: cp.metadata.base.description.clone(),
                        icon: cp.metadata.base.icon.clone(),
                        platform: cp.metadata.platform.clone().map(Into::into),
                        handlers: ProviderHandlersV1 {
                            search: cp.handlers.search,
                            get_content: cp.handlers.get_content,
                            list_version: cp.handlers.list_version,
                            check_compatibility: cp.handlers.check_compatibility,
                            resolve_file: cp.handlers.resolve_file,
                            resolve_install_plan: cp.handlers.resolve_install_plan,
                            resolve_pack_metadata: cp.handlers.resolve_pack_metadata,
                            get_contents_metadata: cp.handlers.get_contents_metadata,
                            get_versions_metadata: cp.handlers.get_versions_metadata,
                            get_authors: cp.handlers.get_authors,
                            get_version: cp.handlers.get_version,
                            get_search_capabilities: cp.handlers.get_search_capabilities,
                        },
                    })
                    .collect(),
            ),
        }
    }
}

impl From<PluginSettings> for PluginSettingsV1 {
    fn from(v: PluginSettings) -> Self {
        Self {
            allowed_hosts: v.allowed_hosts,
            local_hosts: v.local_hosts.iter().map(ToString::to_string).collect(),
            // Ignored entries are written back as they were read: a hand-edited folder is not
            // lost by an unrelated save.
            allowed_paths: v
                .allowed_paths
                .into_iter()
                .map(Into::into)
                .chain(
                    v.ignored_paths
                        .into_iter()
                        .map(|ignored| ignored.path.into()),
                )
                .collect(),
            force_enabled_at_api_version: v.force_enabled_at_api_version,
            command_approvals: v.command_approvals.into_iter().map(Into::into).collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::plugins::AllowedPathRejection;

    fn rejected_field(json: &str) -> Option<String> {
        let v1: PluginCapabilitiesV1 = serde_json::from_str(json).unwrap();
        match PluginCapabilities::try_from(v1) {
            Err(ManifestError::InvalidId { field, .. }) => Some(field),
            _ => None,
        }
    }

    #[test]
    fn should_reject_a_provider_when_the_platform_is_invalid() {
        for platform in ["", "Mod Rinth", "MODRINTH"] {
            let json = format!(
                r#"{{ "contentProviders": [{{ "id": "provider", "name": "T", "platform": "{platform}",
                    "handlers": {{ "search": "search", "getContent": "get_content" }} }}] }}"#
            );

            assert_eq!(
                rejected_field(&json).as_deref(),
                Some("contentProviders[].platform")
            );
        }
    }

    #[test]
    fn should_reject_capabilities_when_an_id_is_invalid() {
        for id in ["", "a#b", "x:y", "Packwiz"] {
            let importers = format!(
                r#"{{ "importers": [{{ "id": "{id}", "name": "T", "handler": "import" }}] }}"#
            );
            let updaters = format!(
                r#"{{ "updaters": [{{ "id": "{id}", "name": "T", "handler": "update" }}] }}"#
            );
            let providers = format!(
                r#"{{ "contentProviders": [{{ "id": "{id}", "name": "T",
                    "handlers": {{ "search": "search", "getContent": "get_content" }} }}] }}"#
            );

            assert_eq!(
                rejected_field(&importers).as_deref(),
                Some("importers[].id")
            );
            assert_eq!(rejected_field(&updaters).as_deref(), Some("updaters[].id"));
            assert_eq!(
                rejected_field(&providers).as_deref(),
                Some("contentProviders[].id")
            );
        }
    }

    #[test]
    fn should_read_a_folder_as_read_only_when_it_was_saved_before_rights_existed() {
        let v1: PluginSettingsV1 = toml::from_str(
            r#"
            allowedHosts = []
            allowedPaths = [["D:\\", "/mnt/d"]]
            "#,
        )
        .unwrap();

        assert_eq!(
            PluginSettings::from(v1).allowed_paths,
            [AllowedPath {
                host: r"D:\".to_owned(),
                plugin: "/mnt/d".into(),
                read_only: true,
            }]
        );
    }

    #[test]
    fn should_keep_the_rights_of_each_folder_when_settings_are_saved() {
        let settings = PluginSettings {
            allowed_paths: vec![
                AllowedPath {
                    host: r"D:\packs".to_owned(),
                    plugin: "/mnt/d/packs".into(),
                    read_only: true,
                },
                AllowedPath {
                    host: r"D:\out".to_owned(),
                    plugin: "/mnt/d/out".into(),
                    read_only: false,
                },
            ],
            force_enabled_at_api_version: Some("0.2.0".to_owned()),
            ..PluginSettings::default()
        };

        let written = toml::to_string(&PluginSettingsV1::from(settings.clone())).unwrap();
        let read: PluginSettingsV1 = toml::from_str(&written).unwrap();

        assert_eq!(
            PluginSettings::from(read).allowed_paths,
            settings.allowed_paths
        );
    }

    #[test]
    fn should_drop_an_approval_when_it_has_no_command_hash() {
        let whole = r#"
            jarSha256 = "ab"
            pluginSha256 = "cd"
            jar = "/cache/a.jar"
            approvedAt = "2026-01-01T00:00:00Z"
            commandSha256 = "01"
            filesSha256 = "02"
            currentDir = "C:/pack"
        "#;
        let read = |entry: &str| {
            let text = format!(
                "allowedHosts = [\"example.com\"]\nallowedPaths = []\n[[commandApprovals]]\n{entry}"
            );
            PluginSettings::from(toml::from_str::<PluginSettingsV1>(&text).unwrap())
        };

        assert_eq!(read(whole).command_approvals.len(), 1);
        for key in ["commandSha256", "filesSha256", "currentDir"] {
            let settings = read(&whole.replace(key, "unknownKey"));

            assert!(settings.command_approvals.is_empty(), "without {key}");
            assert_eq!(settings.allowed_hosts, ["example.com"]);
        }
    }

    #[test]
    fn should_ignore_only_the_folders_that_are_not_valid_when_the_settings_are_read() {
        let v1: PluginSettingsV1 = toml::from_str(
            r#"
            allowedHosts = ["example.com"]
            allowedPaths = [
                { host = "/home/u/packs", plugin = "/mnt/packs" },
                { host = "/home/u/a", plugin = "/packs/../cache" },
                { host = "/home/u/b", plugin = "/cache/x", readOnly = false },
                ["/home/u/c", "relative"],
                ["/home/u/d", "/mnt/d"],
            ]
            "#,
        )
        .unwrap();

        let settings = PluginSettings::from(v1);

        assert_eq!(settings.allowed_hosts, ["example.com"]);
        let kept: Vec<_> = settings
            .allowed_paths
            .iter()
            .map(|path| path.host.as_str())
            .collect();
        assert_eq!(kept, ["/home/u/packs", "/home/u/d"]);
        let ignored: Vec<_> = settings
            .ignored_paths
            .iter()
            .map(|ignored| (ignored.path.host.as_str(), ignored.reason))
            .collect();
        assert_eq!(
            ignored,
            [
                ("/home/u/a", AllowedPathRejection::PluginNotNormalized),
                ("/home/u/b", AllowedPathRejection::PluginReserved),
                ("/home/u/c", AllowedPathRejection::PluginNotAbsolute),
            ]
        );
    }

    #[test]
    fn should_write_an_ignored_folder_back_as_it_was_when_settings_are_saved() {
        let settings = PluginSettings {
            ignored_paths: vec![IgnoredAllowedPath {
                path: AllowedPathInput {
                    host: "/home/u/a".to_owned(),
                    plugin: "/cache".to_owned(),
                    read_only: false,
                },
                reason: AllowedPathRejection::PluginReserved,
            }],
            ..PluginSettings::default()
        };

        let v1 = PluginSettingsV1::from(settings);

        assert_eq!(
            v1.allowed_paths,
            [AllowedPathV1::Mapping {
                host: "/home/u/a".to_owned(),
                plugin: "/cache".to_owned(),
                read_only: false,
            }]
        );
    }
}
