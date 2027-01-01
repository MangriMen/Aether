//! What the user agreed a plugin may do, kept apart from the plugin's own folder.

use super::plugin_update_diff::RequestedPermissions;
use super::{Plugin, PluginCapabilities, PluginSettings, PluginUpdateDiff};

/// The permissions of a plugin the user has seen and agreed to: what its build asks for, and the
/// access its settings hold. A plugin runs only while what is on disk stays within them.
#[derive(Debug, Clone)]
pub struct PluginConsent {
    pub host_functions: Vec<String>,
    pub allowed_hosts: Vec<String>,
    pub capabilities: Option<PluginCapabilities>,
    /// The hosts, folders and commands given to the plugin.
    pub access: PluginSettings,
}

impl PluginConsent {
    /// Agreement to everything `plugin` asks for and `access` gives it.
    pub fn to_all_of(plugin: &Plugin, access: PluginSettings) -> Self {
        let requested = RequestedPermissions::of(&plugin.manifest, plugin.capabilities.as_ref());

        Self {
            host_functions: requested.host_functions.to_vec(),
            allowed_hosts: requested.allowed_hosts.to_vec(),
            capabilities: plugin.capabilities.clone(),
            access,
        }
    }

    /// What `plugin` asks for against what was agreed to.
    pub fn diff(&self, plugin: &Plugin) -> PluginUpdateDiff {
        PluginUpdateDiff::between_requested(
            RequestedPermissions {
                host_functions: &self.host_functions,
                allowed_hosts: &self.allowed_hosts,
                capabilities: self.capabilities.as_ref(),
            },
            RequestedPermissions::of(&plugin.manifest, plugin.capabilities.as_ref()),
        )
    }

    /// Whether neither the build nor the access its settings hold goes beyond what was agreed to.
    ///
    /// Of a capability only what it is counts: its kind, its id and the platform it serves. Its
    /// texts and handlers give the plugin nothing, and a launcher that learns to read one more
    /// handler must not take a plugin that has not changed for one that asks for more.
    pub fn covers(&self, plugin: &Plugin, access: &PluginSettings) -> bool {
        let diff = self.diff(plugin);

        diff.added_host_functions.is_empty()
            && diff.added_allowed_hosts.is_empty()
            && diff.added_capabilities.is_empty()
            && self.covers_platforms(plugin.capabilities.as_ref())
            && access.is_within(&self.access)
    }

    /// A platform makes a provider answer for the content of that platform, so another one is new.
    fn covers_platforms(&self, capabilities: Option<&PluginCapabilities>) -> bool {
        let agreed = self
            .capabilities
            .as_ref()
            .map_or(&[][..], |agreed| agreed.content_providers.as_slice());

        capabilities
            .map_or(&[][..], |asked| asked.content_providers.as_slice())
            .iter()
            .filter(|asked| asked.platform.is_some())
            .all(|asked| {
                agreed
                    .iter()
                    .any(|had| had.base.id == asked.base.id && had.platform == asked.platform)
            })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::instance::{
        CapabilityId, CapabilityMetadata, ContentProviderCapabilityMetadata, PlatformId,
    };
    use crate::features::plugins::{
        AllowedPathInput, CommandApproval, CommandIdentity, LocalHost,
        PluginContentProviderCapability, PluginState, ProviderHandlers,
    };

    fn plugin(hosts: &[&str], functions: &[&str]) -> Plugin {
        let json = serde_json::json!({
            "metadata": {
                "id": "test-plugin",
                "name": "Test",
                "version": "1.0.0",
                "description": null,
                "authors": [],
                "license": null
            },
            "runtime": { "allowedHosts": hosts, "allowedPaths": [] },
            "load": { "type": "extism", "file": "plugin.wasm", "memoryLimit": null },
            "api": { "version": "^0.5.0", "hostFunctions": functions }
        });
        let dto: aether_core_plugin_api::v0::PluginManifestDto =
            serde_json::from_value(json).unwrap();

        Plugin {
            manifest: dto.try_into().unwrap(),
            capabilities: None,
            hash: "hash".to_owned(),
            verified: false,
            state: PluginState::NotLoaded,
        }
    }

    fn provider(platform: Option<&'static str>) -> PluginContentProviderCapability {
        PluginContentProviderCapability {
            metadata: ContentProviderCapabilityMetadata {
                base: CapabilityMetadata {
                    id: CapabilityId::from_static("provider"),
                    name: "Provider".to_owned(),
                    description: None,
                    icon: None,
                },
                platform: platform.map(PlatformId::from_static),
            },
            handlers: ProviderHandlers {
                search: "search".to_owned(),
                get_content: "get_content".to_owned(),
                list_version: None,
                check_compatibility: None,
                resolve_file: Some("resolve_file".to_owned()),
                resolve_install_plan: None,
                resolve_pack_metadata: None,
                get_contents_metadata: None,
                get_versions_metadata: None,
                get_authors: None,
                get_version: None,
                get_search_capabilities: None,
            },
        }
    }

    fn with_provider(provider: PluginContentProviderCapability) -> Plugin {
        Plugin {
            capabilities: Some(PluginCapabilities {
                content_providers: vec![provider],
                ..Default::default()
            }),
            ..plugin(&[], &[])
        }
    }

    fn folder(host: &str, read_only: bool) -> PluginSettings {
        PluginSettings {
            allowed_paths: vec![
                AllowedPathInput {
                    host: host.to_owned(),
                    plugin: "/mnt/packs".to_owned(),
                    read_only,
                }
                .parse()
                .unwrap(),
            ],
            ..Default::default()
        }
    }

    fn command(plugin_sha256: &str) -> PluginSettings {
        PluginSettings {
            command_approvals: vec![CommandApproval {
                identity: CommandIdentity {
                    jar_sha256: "jar".to_owned(),
                    jvm_options: vec![],
                    command_sha256: "command".to_owned(),
                    files_sha256: "files".to_owned(),
                },
                plugin_sha256: plugin_sha256.to_owned(),
                jar: "/cache/tool.jar".to_owned(),
                current_dir: "C:/pack".to_owned(),
                approved_at: chrono::Utc::now(),
            }],
            ..Default::default()
        }
    }

    fn agreed(plugin: &Plugin, access: PluginSettings) -> PluginConsent {
        PluginConsent::to_all_of(plugin, access)
    }

    #[test]
    fn should_cover_a_build_when_it_asks_for_the_same_or_less() {
        let consent = agreed(
            &plugin(&["a.com", "b.com"], &["log", "http_get"]),
            folder("C:/a", false),
        );

        assert!(consent.covers(&plugin(&["a.com"], &["log"]), &PluginSettings::default()));
        assert!(consent.covers(
            &plugin(&["b.com", "a.com"], &["http_get", "log"]),
            &folder("C:/a", false)
        ));
    }

    #[test]
    fn should_not_cover_a_build_when_it_asks_for_more() {
        let consent = agreed(&plugin(&["a.com"], &["log"]), PluginSettings::default());
        let none = PluginSettings::default();

        assert!(!consent.covers(&plugin(&["a.com", "b.com"], &["log"]), &none));
        assert!(!consent.covers(&plugin(&["a.com"], &["log", "http_get"]), &none));
        assert!(!consent.covers(&with_provider(provider(None)), &none));
    }

    #[test]
    fn should_not_cover_a_provider_when_it_serves_another_platform() {
        let none = PluginSettings::default();
        let consent = agreed(&with_provider(provider(Some("modrinth"))), none.clone());

        assert!(consent.covers(&with_provider(provider(Some("modrinth"))), &none));
        assert!(consent.covers(&with_provider(provider(None)), &none));
        assert!(!consent.covers(&with_provider(provider(Some("curseforge"))), &none));
    }

    #[test]
    fn should_cover_a_capability_when_only_its_texts_and_handlers_changed() {
        let none = PluginSettings::default();
        let consent = agreed(&with_provider(provider(None)), none.clone());
        let mut other = provider(None);
        other.metadata.base.name = "Renamed".to_owned();
        other.handlers.get_version = Some("get_version".to_owned());

        assert!(consent.covers(&with_provider(other), &none));
    }

    #[test]
    fn should_not_cover_access_when_the_settings_hold_more_than_was_agreed_to() {
        let build = plugin(&[], &[]);
        let consent = agreed(&build, folder("C:/a", true));
        let hosts = PluginSettings {
            allowed_hosts: vec!["*".to_owned()],
            ..Default::default()
        };
        let local = PluginSettings {
            local_hosts: vec![LocalHost::parse("localhost:80").unwrap()],
            ..Default::default()
        };

        for access in [
            hosts,
            local,
            command("plugin"),
            folder("C:/b", true),
            folder("C:/a", false),
        ] {
            assert!(!consent.covers(&build, &access), "{access:?}");
        }
    }

    #[test]
    fn should_cover_a_folder_when_it_may_now_only_be_read() {
        let build = plugin(&[], &[]);

        assert!(agreed(&build, folder("C:/a", false)).covers(&build, &folder("C:/a", true)));
    }

    #[test]
    fn should_keep_the_own_folder_when_another_is_mounted_in_the_same_place() {
        let own = folder("C:/a", true);

        let both = own
            .clone()
            .with_access_of(folder("C:/b", false))
            .with_access_of(command("one"));

        assert_eq!(both.allowed_paths, own.allowed_paths);
        assert_eq!(both.command_approvals.len(), 1);
    }

    #[test]
    fn should_keep_every_folder_of_the_other_when_its_place_is_free() {
        let mut other = folder("C:/a", true);
        other
            .allowed_paths
            .extend(folder("C:/b", false).allowed_paths);

        let both = PluginSettings::default().with_access_of(other.clone());

        assert_eq!(both.allowed_paths, other.allowed_paths);
    }

    #[test]
    fn should_tell_command_approvals_apart_by_the_build_they_trust() {
        let build = plugin(&[], &[]);
        let consent = agreed(&build, command("one"));

        assert!(consent.covers(&build, &command("one")));
        assert!(!consent.covers(&build, &command("other")));
    }
}
