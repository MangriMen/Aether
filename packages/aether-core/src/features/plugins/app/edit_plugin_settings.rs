use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;
use tracing::warn;

use crate::{
    features::{
        instance::PluginId,
        plugins::{
            AllowedPath, AllowedPathInput, AllowedPathRejection, CommandIdentity, PluginError,
            PluginRegistry, PluginSettings, PluginSettingsStorage, core_folders,
            partition_mountable, validate_allowed_host_entry, writable_folders,
        },
        settings::LocationInfo,
    },
    shared::io::domain::IoError,
};

use super::{WritableFolders, ports::EditPluginSettingsUseCasePort};

#[derive(Debug, Default)]
pub struct EditPluginSettings {
    pub allowed_hosts: Option<Vec<String>>,
    pub allowed_paths: Option<Vec<AllowedPathInput>>,
    /// The saved folders that were not read, to keep: any other is deleted from the settings.
    /// An entry here only keeps one that is already saved, it never adds one.
    pub ignored_paths: Option<Vec<AllowedPathInput>>,
    /// Commands whose "always" the user takes back. Only ever removes: an approval is given by
    /// answering the question a plugin's command raises, so a form cannot add one, and a stale
    /// list cannot delete an approval given since it was read.
    pub revoke_command_approvals: Vec<CommandIdentity>,
    /// Local hosts the user takes back, as [`LocalHost`] writes them. Only ever removes, for
    /// the reasons command approvals do: a local host is granted behind its own confirmation.
    ///
    /// [`LocalHost`]: crate::features::plugins::LocalHost
    pub revoke_local_hosts: Vec<String>,
}

/// Saves the user's changes to a plugin's settings, running or not. Hosts take effect on the
/// plugin's next request; folders only once it restarts, which is left to the user (the plugin
/// shows as needing a restart until then).
pub(crate) struct EditPluginSettingsUseCase {
    plugin_registry: Arc<PluginRegistry>,
    plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
    location_info: Arc<LocationInfo>,
    writable_folders: Arc<WritableFolders>,
}

impl EditPluginSettingsUseCase {
    pub(crate) fn new(
        plugin_registry: Arc<PluginRegistry>,
        plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
        location_info: Arc<LocationInfo>,
        writable_folders: Arc<WritableFolders>,
    ) -> Self {
        Self {
            plugin_registry,
            plugin_settings_storage,
            location_info,
            writable_folders,
        }
    }

    pub(crate) async fn execute(
        &self,
        plugin_id: PluginId,
        edit_settings: EditPluginSettings,
    ) -> Result<PluginSettings, PluginError> {
        let _settings_lock = self.plugin_registry.lock_settings(&plugin_id).await;
        let current = settings_to_edit(self.plugin_settings_storage.as_ref(), &plugin_id)
            .await?
            .unwrap_or_default();
        let core_folders = core_folders(&self.location_info, &plugin_id);
        let writable = self.writable_folders.all(&plugin_id).await?;
        let saved = current.allowed_paths.clone();
        let merged =
            apply_edit_changes(&plugin_id, &core_folders, &writable, current, edit_settings)?;

        // A folder behind a suspect link stays saved, and the edit may take away the very folder
        // that makes the link suspect, before any load has remembered it.
        let (mountable, refused) = partition_mountable(&saved, &core_folders, &writable);
        if refused.iter().any(|(path, reason)| {
            *reason == AllowedPathRejection::HostLinkReplaceable
                && merged.allowed_paths.contains(path)
        }) {
            self.writable_folders.remember(&mountable).await?;
        }

        self.plugin_settings_storage
            .upsert(&plugin_id, &merged)
            .await?;

        Ok(merged)
    }
}

/// The saved settings, or none when the file no longer parses: the settings screen is how the
/// user repairs them, so it must open and save over a broken file rather than fail on it.
/// Loading the plugin still reads them strictly and refuses a broken file.
pub(super) async fn settings_to_edit(
    storage: &dyn PluginSettingsStorage,
    plugin_id: &PluginId,
) -> Result<Option<PluginSettings>, PluginError> {
    match storage.get(plugin_id).await {
        Err(PluginError::Storage(IoError::DeserializationError(reason))) => {
            warn!(
                "Settings of plugin '{plugin_id}' are unreadable, editing from defaults: {reason}"
            );
            Ok(None)
        }
        result => result,
    }
}

/// The host entries to save, trimmed. A bad entry the edit adds refuses the whole edit; one already
/// saved (it predates the check) is dropped with a warning, as a saved folder is: the settings
/// screen sends every saved entry back with each edit, so refusing it would block every
/// unrelated change.
fn checked_hosts(
    plugin_id: &PluginId,
    saved: &[String],
    entries: Vec<String>,
) -> Result<Vec<String>, PluginError> {
    let mut kept = Vec::with_capacity(entries.len());
    for entry in entries {
        match validate_allowed_host_entry(&entry) {
            Ok(checked) => kept.push(checked),
            Err(reason) if saved.contains(&entry) => {
                warn!(
                    "Plugin '{plugin_id}': dropping saved host '{entry}' from its settings: {reason}"
                );
            }
            Err(reason) => {
                return Err(PluginError::InvalidAllowedHostEntry {
                    plugin_id: plugin_id.to_owned(),
                    entry,
                    reason,
                });
            }
        }
    }
    Ok(kept)
}

/// Refuses the whole edit over one bad folder, so that nothing the user did not ask for is
/// saved. A host path that is not an existing folder is bad too: the user would believe the
/// plugin got a folder it cannot open.
///
/// Only a folder the edit adds is held to that. One already saved that fails a check (it
/// predates the check, or the folder was removed or became a file) is dropped with a warning:
/// the settings screen sends every saved folder back with each edit, so refusing it would
/// block every unrelated change. One behind a link that may be a plugin's stays saved, for the
/// user to see and decide on: the loader does not mount it as long as the link is there.
///
/// `writable` are the folders where a link may be a plugin's. Those this edit gives or takes away
/// count as well: what the plugin has put there by now stays.
fn apply_edit_changes(
    plugin_id: &PluginId,
    core_folders: &[PathBuf],
    writable: &[PathBuf],
    mut settings: PluginSettings,
    edit_settings: EditPluginSettings,
) -> Result<PluginSettings, PluginError> {
    if let Some(allowed_hosts) = edit_settings.allowed_hosts {
        settings.allowed_hosts = checked_hosts(plugin_id, &settings.allowed_hosts, allowed_hosts)?;
    }

    if let Some(allowed_paths) = edit_settings.allowed_paths {
        let saved = &settings.allowed_paths;
        let edited = allowed_paths
            .into_iter()
            .map(|input| {
                let host = input.host.clone();
                input
                    .parse()
                    .map_err(|reason| PluginError::InvalidAllowedPath {
                        plugin_id: plugin_id.to_owned(),
                        path: host,
                        reason,
                    })
            })
            .collect::<Result<Vec<AllowedPath>, _>>()?;
        let own = writable_folders(saved.iter().chain(&edited), core_folders);
        let writable = [own.as_slice(), writable].concat();
        let mut kept = Vec::with_capacity(edited.len());

        for path in edited {
            let checked = path
                .validate_against(core_folders)
                .and_then(|()| path.validate_links(&writable))
                .and_then(|()| {
                    if Path::new(&path.host).is_dir() {
                        Ok(())
                    } else {
                        Err(AllowedPathRejection::HostNotAFolder)
                    }
                });

            match checked {
                Ok(()) => {}
                Err(AllowedPathRejection::HostLinkReplaceable) if saved.contains(&path) => {}
                Err(reason) if saved.contains(&path) => {
                    warn!(
                        "Plugin '{plugin_id}': dropping saved folder '{}' -> '{}' from its \
                         settings: {reason}",
                        path.host, path.plugin
                    );
                    continue;
                }
                Err(reason) => {
                    return Err(PluginError::InvalidAllowedPath {
                        plugin_id: plugin_id.to_owned(),
                        path: path.host.clone(),
                        reason,
                    });
                }
            }

            kept.push(path);
        }

        settings.allowed_paths = kept;
    }

    if let Some(keep) = edit_settings.ignored_paths {
        settings.ignored_paths.retain(|ignored| {
            keep.iter()
                .any(|kept| kept.host == ignored.path.host && kept.plugin == ignored.path.plugin)
        });
    }

    settings.command_approvals.retain(|approval| {
        !edit_settings
            .revoke_command_approvals
            .contains(&approval.identity)
    });

    settings.local_hosts.retain(|local| {
        !edit_settings
            .revoke_local_hosts
            .contains(&local.to_string())
    });

    Ok(settings)
}

#[async_trait]
impl EditPluginSettingsUseCasePort for EditPluginSettingsUseCase {
    async fn execute(
        &self,
        plugin_id: PluginId,
        edit_settings: EditPluginSettings,
    ) -> Result<PluginSettings, PluginError> {
        self.execute(plugin_id, edit_settings).await
    }
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use crate::features::events::test_support::NoOpEmitter;
    use crate::features::plugins::{
        AllowedHostEntryRejection, CommandApproval, IgnoredAllowedPath,
        test_support::writable_by_settings,
    };
    use crate::test_support::link_dir;

    use super::*;

    /// Under a directory of its own, so that the core folders are told apart from the test
    /// folders, each made in a temporary directory of its own too.
    struct Launcher {
        _root: TempDir,
        location_info: LocationInfo,
    }

    impl Launcher {
        fn new() -> Self {
            let root = TempDir::new().unwrap();
            let location_info =
                LocationInfo::new(root.path().join("settings"), root.path().join("config"));
            Self {
                _root: root,
                location_info,
            }
        }

        fn edit(&self, paths: Vec<AllowedPathInput>) -> Result<PluginSettings, PluginError> {
            apply_edit_changes(
                &PluginId::from_static("packwiz"),
                &core_folders(&self.location_info, &PluginId::from_static("packwiz")),
                &[],
                PluginSettings::default(),
                EditPluginSettings {
                    allowed_paths: Some(paths),
                    ..EditPluginSettings::default()
                },
            )
        }
    }

    fn edit(paths: Vec<AllowedPathInput>) -> Result<PluginSettings, PluginError> {
        Launcher::new().edit(paths)
    }

    fn rejection(result: &Result<PluginSettings, PluginError>) -> Option<AllowedPathRejection> {
        match result {
            Err(PluginError::InvalidAllowedPath { reason, .. }) => Some(*reason),
            _ => None,
        }
    }

    fn folder(dir: &Path, plugin: &str) -> AllowedPathInput {
        AllowedPathInput {
            host: dir.to_string_lossy().into_owned(),
            plugin: plugin.into(),
            read_only: true,
        }
    }

    #[test]
    fn should_store_the_plugin_side_under_its_wasi_name_when_the_folder_is_accepted() {
        let dir = tempfile::tempdir().unwrap();
        let host = dir.path().to_string_lossy().into_owned();

        let settings = edit(vec![folder(dir.path(), &host)]).unwrap();

        assert_eq!(
            settings.allowed_paths[0].plugin.as_str(),
            crate::features::plugins::to_wasi_path(&host)
        );
        assert!(settings.allowed_paths[0].read_only);
    }

    #[test]
    fn should_refuse_a_folder_when_it_lies_over_a_core_mount() {
        let dir = tempfile::tempdir().unwrap();

        for plugin in ["/instances", "/cache/x", "/"] {
            let result = edit(vec![folder(dir.path(), plugin)]);

            assert!(
                matches!(
                    result,
                    Err(PluginError::InvalidAllowedPath {
                        reason: AllowedPathRejection::PluginReserved
                            | AllowedPathRejection::PluginIsRoot,
                        ..
                    })
                ),
                "{plugin}: {result:?}"
            );
        }
    }

    #[test]
    fn should_refuse_a_folder_when_its_plugin_path_is_not_plain_names() {
        let dir = tempfile::tempdir().unwrap();

        for plugin in ["/packs/./sub", "/packs/../cache", "/packs/a\0b"] {
            assert_eq!(
                rejection(&edit(vec![folder(dir.path(), plugin)])),
                Some(AllowedPathRejection::PluginNotNormalized),
                "{plugin}"
            );
        }
    }

    /// Names Windows reserves or trims are ordinary folder names elsewhere; the folder is
    /// mounted under its own path, so its name is no reason to refuse it.
    #[cfg(unix)]
    #[test]
    fn should_keep_a_folder_when_its_name_is_special_only_to_windows() {
        let launcher = Launcher::new();
        let dir = tempfile::tempdir().unwrap();
        let folders: Vec<_> = ["aux", "aux.packs", "com1.d", "My Pack ", "pack."]
            .into_iter()
            .map(|name| {
                let folder = dir.path().join(name);
                std::fs::create_dir(&folder).unwrap();
                AllowedPath::read_only_folder(&folder).unwrap()
            })
            .collect();

        let settings = launcher
            .edit(folders.iter().cloned().map(Into::into).collect())
            .unwrap();

        assert_eq!(settings.allowed_paths, folders);
    }

    #[test]
    fn should_save_an_unrelated_edit_when_a_saved_folder_fails_a_check() {
        let launcher = Launcher::new();
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("pack.toml");
        std::fs::write(&file, b"").unwrap();
        let added_dir = tempfile::tempdir().unwrap();

        // Saved before the checks existed, or changed on disk since: a relative host, a folder
        // that is now a file.
        let stale = vec![
            AllowedPath {
                host: "packs".to_owned(),
                plugin: "/packs".into(),
                read_only: true,
            },
            folder(&file, "/file").parse().unwrap(),
        ];
        let added = AllowedPath::read_only_folder(added_dir.path()).unwrap();
        let mut sent: Vec<AllowedPathInput> = stale.iter().cloned().map(Into::into).collect();
        sent.push(added.clone().into());

        let settings = apply_edit_changes(
            &PluginId::from_static("packwiz"),
            &core_folders(&launcher.location_info, &PluginId::from_static("packwiz")),
            &[],
            PluginSettings {
                allowed_paths: stale,
                ..PluginSettings::default()
            },
            EditPluginSettings {
                allowed_hosts: Some(vec!["example.com".into()]),
                allowed_paths: Some(sent),
                ..EditPluginSettings::default()
            },
        )
        .expect("a stale saved folder must not block the edit");

        assert_eq!(settings.allowed_paths, [added]);
        assert_eq!(settings.allowed_hosts, ["example.com"]);
    }

    #[test]
    fn should_refuse_a_new_folder_when_it_fails_a_check_even_beside_saved_ones() {
        let launcher = Launcher::new();
        let saved_dir = tempfile::tempdir().unwrap();
        let saved = AllowedPath::read_only_folder(saved_dir.path()).unwrap();

        let result = apply_edit_changes(
            &PluginId::from_static("packwiz"),
            &core_folders(&launcher.location_info, &PluginId::from_static("packwiz")),
            &[],
            PluginSettings {
                allowed_paths: vec![saved.clone()],
                ..PluginSettings::default()
            },
            EditPluginSettings {
                allowed_paths: Some(vec![saved.into(), folder(saved_dir.path(), "/a/../b")]),
                ..EditPluginSettings::default()
            },
        );

        assert_eq!(
            rejection(&result),
            Some(AllowedPathRejection::PluginNotNormalized)
        );
    }

    #[test]
    fn should_refuse_a_folder_when_it_is_the_plugins_cache_instances_or_plugins_folder() {
        let launcher = Launcher::new();
        let location_info = &launcher.location_info;
        let cache = location_info.plugin_cache_dir(&PluginId::from_static("packwiz"));
        let instances = location_info.instances_dir();
        let own_dir = location_info.plugin_dir(&PluginId::from_static("packwiz"));
        let plugins = location_info.plugins_dir();
        for dir in [&cache, &instances, &own_dir] {
            std::fs::create_dir_all(dir).unwrap();
        }

        for host in [&cache, &instances, &own_dir, &plugins] {
            let result = launcher.edit(vec![folder(host, "/mine")]);

            assert!(
                matches!(
                    result,
                    Err(PluginError::InvalidAllowedPath {
                        reason: AllowedPathRejection::HostOverlapsCore,
                        ..
                    })
                ),
                "{}: {result:?}",
                host.display()
            );
        }
    }

    #[test]
    fn should_refuse_a_relative_host_path_when_it_exists_too() {
        let result = edit(vec![AllowedPathInput {
            host: ".".to_owned(),
            plugin: "/here".into(),
            read_only: true,
        }]);

        assert!(matches!(
            result,
            Err(PluginError::InvalidAllowedPath {
                reason: AllowedPathRejection::HostNotAbsolute,
                ..
            })
        ));
    }

    #[test]
    fn should_refuse_a_host_when_it_is_a_file() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("pack.toml");
        std::fs::write(&file, b"").unwrap();

        let result = edit(vec![folder(dir.path(), "/kept"), folder(&file, "/file")]);

        assert_eq!(
            rejection(&result),
            Some(AllowedPathRejection::HostNotAFolder),
            "{result:?}"
        );
    }

    #[test]
    fn should_refuse_a_new_folder_when_it_does_not_exist() {
        let dir = tempfile::tempdir().unwrap();
        let gone = dir.path().join("gone");

        let result = edit(vec![folder(dir.path(), "/kept"), folder(&gone, "/gone")]);

        assert_eq!(
            rejection(&result),
            Some(AllowedPathRejection::HostNotAFolder),
            "{result:?}"
        );
    }

    #[test]
    fn should_drop_a_saved_folder_when_it_is_gone_unless_the_edit_changes_it() {
        let launcher = Launcher::new();
        let dir = tempfile::tempdir().unwrap();
        let saved = folder(&dir.path().join("gone"), "/gone").parse().unwrap();
        let send = |input: AllowedPathInput| {
            apply_edit_changes(
                &PluginId::from_static("packwiz"),
                &core_folders(&launcher.location_info, &PluginId::from_static("packwiz")),
                &[],
                PluginSettings {
                    allowed_paths: vec![saved.clone()],
                    ..PluginSettings::default()
                },
                EditPluginSettings {
                    allowed_paths: Some(vec![input]),
                    ..EditPluginSettings::default()
                },
            )
        };

        let unchanged: AllowedPathInput = saved.clone().into();
        assert!(send(unchanged.clone()).unwrap().allowed_paths.is_empty());

        let toggled = AllowedPathInput {
            read_only: false,
            ..unchanged
        };
        assert_eq!(
            rejection(&send(toggled)),
            Some(AllowedPathRejection::HostNotAFolder)
        );
    }

    /// `outer`, and in it `inner`, a link to a folder beside it.
    fn folder_with_a_link(root: &TempDir) -> (PathBuf, PathBuf) {
        let (outer, elsewhere) = (root.path().join("outer"), root.path().join("elsewhere"));
        std::fs::create_dir_all(&outer).unwrap();
        std::fs::create_dir_all(&elsewhere).unwrap();
        let inner = outer.join("inner");
        link_dir(&elsewhere, &inner);
        (outer, inner)
    }

    #[test]
    fn should_refuse_a_new_folder_when_a_plugin_could_have_made_the_link_to_it() {
        let root = TempDir::new().unwrap();
        let (outer, inner) = folder_with_a_link(&root);
        let writable = AllowedPathInput {
            read_only: false,
            ..folder(&outer, "/outer")
        };

        let result = edit(vec![folder(&inner, "/inner"), writable]);
        assert_eq!(
            rejection(&result),
            Some(AllowedPathRejection::HostLinkReplaceable),
            "{result:?}"
        );

        // Where a plugin may only read, the link is the user's own.
        assert!(
            edit(vec![folder(&inner, "/inner"), folder(&outer, "/outer")]).is_ok(),
            "a link of the user's keeps working"
        );
    }

    /// The user's folder does not vanish from the list over a link in it. It stays suspect: the
    /// link is still there when the plugin loses the folder it is in.
    #[tokio::test]
    async fn should_keep_a_saved_folder_suspect_when_the_writable_one_its_link_is_in_is_taken_away()
    {
        let launcher = Launcher::new();
        let id = PluginId::from_static("packwiz");
        let root = TempDir::new().unwrap();
        let (outer, inner) = folder_with_a_link(&root);
        let linked = folder(&inner, "/inner");
        let writable = AllowedPathInput {
            read_only: false,
            ..folder(&outer, "/outer")
        };
        let storage = Arc::new(BrokenSettingsFile {
            saved: std::sync::Mutex::new(Some(PluginSettings {
                allowed_paths: vec![linked.clone().parse().unwrap(), writable.parse().unwrap()],
                ..PluginSettings::default()
            })),
        });
        let registry = Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter)));
        let location_info = Arc::new(LocationInfo::new(
            root.path().join("settings"),
            root.path().join("config"),
        ));
        // Knows no plugin's settings: only what is remembered tells.
        let writable_folders = writable_by_settings(&registry, storage.clone(), &location_info);

        let settings = EditPluginSettingsUseCase::new(
            registry,
            storage,
            location_info,
            Arc::clone(&writable_folders),
        )
        .execute(
            id.clone(),
            EditPluginSettings {
                allowed_paths: Some(vec![linked.clone()]),
                ..EditPluginSettings::default()
            },
        )
        .await
        .unwrap();

        let linked: AllowedPath = linked.parse().unwrap();
        assert_eq!(settings.allowed_paths, std::slice::from_ref(&linked));
        let (mountable, refused) = partition_mountable(
            &settings.allowed_paths,
            &core_folders(&launcher.location_info, &id),
            &writable_folders.all(&id).await.unwrap(),
        );
        assert_eq!(mountable, Vec::<&AllowedPath>::new());
        assert_eq!(
            refused,
            [(&linked, AllowedPathRejection::HostLinkReplaceable)]
        );
    }

    /// Settings saved over a file that no longer parses, as the file system storage reports it.
    #[derive(Default)]
    struct BrokenSettingsFile {
        saved: std::sync::Mutex<Option<PluginSettings>>,
    }

    #[async_trait]
    impl PluginSettingsStorage for BrokenSettingsFile {
        async fn get(&self, _plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
            match self.saved.lock().unwrap().clone() {
                Some(settings) => Ok(Some(settings)),
                None => Err(PluginError::Storage(IoError::DeserializationError(
                    "expected `=`".into(),
                ))),
            }
        }

        async fn upsert(
            &self,
            _plugin_id: &PluginId,
            settings: &PluginSettings,
        ) -> Result<(), PluginError> {
            *self.saved.lock().unwrap() = Some(settings.clone());
            Ok(())
        }
    }

    #[tokio::test]
    async fn should_save_over_the_settings_when_the_saved_file_does_not_parse() {
        let root = TempDir::new().unwrap();
        let storage = Arc::new(BrokenSettingsFile::default());
        let registry = Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter)));
        let location_info = Arc::new(LocationInfo::new(
            root.path().join("settings"),
            root.path().join("config"),
        ));
        let writable_folders = writable_by_settings(&registry, storage.clone(), &location_info);
        let use_case = EditPluginSettingsUseCase::new(
            registry,
            Arc::clone(&storage) as Arc<dyn PluginSettingsStorage>,
            location_info,
            writable_folders,
        );

        use_case
            .execute(
                PluginId::from_static("packwiz"),
                EditPluginSettings {
                    allowed_hosts: Some(vec!["example.com".into()]),
                    ..EditPluginSettings::default()
                },
            )
            .await
            .unwrap();

        let saved = storage.saved.lock().unwrap().clone().unwrap();
        assert_eq!(saved.allowed_hosts, ["example.com"]);
        assert_eq!(saved.allowed_paths, []);
    }

    fn ignored(host: &str, plugin: &str) -> IgnoredAllowedPath {
        IgnoredAllowedPath {
            path: AllowedPathInput {
                host: host.into(),
                plugin: plugin.into(),
                read_only: true,
            },
            reason: AllowedPathRejection::PluginReserved,
        }
    }

    fn edit_ignored(keep: Option<Vec<AllowedPathInput>>) -> PluginSettings {
        apply_edit_changes(
            &PluginId::from_static("packwiz"),
            &[],
            &[],
            PluginSettings {
                ignored_paths: vec![ignored("/a", "/cache"), ignored("/b", "/instances")],
                ..PluginSettings::default()
            },
            EditPluginSettings {
                ignored_paths: keep,
                ..EditPluginSettings::default()
            },
        )
        .unwrap()
    }

    #[test]
    fn should_delete_the_ignored_folders_that_are_not_kept_when_the_edit_lists_some() {
        let settings = edit_ignored(Some(vec![ignored("/b", "/instances").path]));

        assert_eq!(settings.ignored_paths, [ignored("/b", "/instances")]);
    }

    #[test]
    fn should_keep_every_ignored_folder_when_the_edit_does_not_list_them() {
        assert_eq!(edit_ignored(None).ignored_paths.len(), 2);
    }

    #[test]
    fn should_not_add_an_ignored_folder_when_the_edit_lists_one_that_is_not_saved() {
        let settings = edit_ignored(Some(vec![ignored("/c", "/cache").path]));

        assert!(settings.ignored_paths.is_empty());
    }

    fn edit_hosts(saved: &[&str], hosts: &[&str]) -> Result<Vec<String>, PluginError> {
        let settings = PluginSettings {
            allowed_hosts: saved.iter().map(ToString::to_string).collect(),
            ..PluginSettings::default()
        };
        apply_edit_changes(
            &PluginId::from_static("packwiz"),
            &[],
            &[],
            settings,
            EditPluginSettings {
                allowed_hosts: Some(hosts.iter().map(ToString::to_string).collect()),
                ..EditPluginSettings::default()
            },
        )
        .map(|settings| settings.allowed_hosts)
    }

    #[test]
    fn should_save_hosts_trimmed_when_they_are_names_or_globs() {
        let hosts = edit_hosts(&[], &[" example.com ", "*.example.com", "*"]).unwrap();

        assert_eq!(hosts, ["example.com", "*.example.com", "*"]);
    }

    #[test]
    fn should_refuse_the_edit_when_it_adds_a_host_that_could_never_match() {
        let result = edit_hosts(&["example.com"], &["example.com", "https://host:443/"]);

        assert!(matches!(
            result,
            Err(PluginError::InvalidAllowedHostEntry {
                reason: AllowedHostEntryRejection::NotAHostName,
                ..
            })
        ));
    }

    #[test]
    fn should_drop_a_saved_host_that_is_invalid_instead_of_refusing_the_edit() {
        let hosts =
            edit_hosts(&["https://old/", ""], &["https://old/", "", "example.com"]).unwrap();

        assert_eq!(hosts, ["example.com"]);
    }

    #[tokio::test]
    async fn should_show_no_settings_when_the_saved_file_does_not_parse() {
        let storage = BrokenSettingsFile::default();

        let settings = settings_to_edit(&storage, &PluginId::from_static("packwiz"))
            .await
            .unwrap();

        assert!(settings.is_none());
    }

    fn approval(jar_sha256: &str, jvm_options: &[&str], plugin_sha256: &str) -> CommandApproval {
        CommandApproval {
            identity: CommandIdentity {
                jar_sha256: jar_sha256.into(),
                jvm_options: jvm_options.iter().map(ToString::to_string).collect(),
            },
            plugin_sha256: plugin_sha256.into(),
            jar: "/cache/a.jar".into(),
            approved_at: chrono::Utc::now(),
        }
    }

    fn revoke(saved: Vec<CommandApproval>, revoked: Vec<CommandIdentity>) -> Vec<CommandApproval> {
        apply_edit_changes(
            &PluginId::from_static("packwiz"),
            &[],
            &[],
            PluginSettings {
                command_approvals: saved,
                ..PluginSettings::default()
            },
            EditPluginSettings {
                revoke_command_approvals: revoked,
                ..EditPluginSettings::default()
            },
        )
        .unwrap()
        .command_approvals
    }

    #[test]
    fn should_take_back_only_the_listed_local_hosts_when_an_edit_revokes_them() {
        let local = |entry: &str| crate::features::plugins::LocalHost::parse(entry).unwrap();
        let edit = |revoked: &[&str], allowed_hosts| {
            apply_edit_changes(
                &PluginId::from_static("packwiz"),
                &[],
                &[],
                PluginSettings {
                    local_hosts: vec![local("192.168.1.10:8080"), local("localhost:25565")],
                    ..PluginSettings::default()
                },
                EditPluginSettings {
                    allowed_hosts,
                    revoke_local_hosts: revoked.iter().map(ToString::to_string).collect(),
                    ..EditPluginSettings::default()
                },
            )
            .unwrap()
            .local_hosts
        };

        assert_eq!(
            edit(&["192.168.1.10:8080", "nas.lan"], None),
            [local("localhost:25565")]
        );
        // The form's own fields never touch them: only a revoke does.
        assert_eq!(
            edit(&[], Some(vec!["example.com".to_owned()])),
            [local("192.168.1.10:8080"), local("localhost:25565")]
        );
    }

    #[test]
    fn should_take_back_only_the_listed_approvals_when_an_edit_revokes() {
        let kept = approval("bbb", &[], "w1");
        let left = revoke(
            vec![approval("aaa", &[], "w1"), kept.clone()],
            vec![approval("aaa", &[], "w1").identity],
        );

        assert_eq!(left, [kept]);
    }

    #[test]
    fn should_take_back_the_approval_of_every_plugin_build_when_its_identity_is_revoked() {
        let left = revoke(
            vec![approval("aaa", &[], "w1"), approval("aaa", &[], "w2")],
            vec![approval("aaa", &[], "w1").identity],
        );

        assert!(left.is_empty());
    }

    #[test]
    fn should_keep_an_approval_with_other_jvm_options_when_another_one_is_revoked() {
        let kept = approval("aaa", &["-Xmx2G"], "w1");
        let left = revoke(
            vec![approval("aaa", &[], "w1"), kept.clone()],
            vec![approval("aaa", &[], "w1").identity],
        );

        assert_eq!(left, [kept]);
    }

    #[test]
    fn should_keep_every_approval_when_an_edit_revokes_nothing() {
        let saved = vec![approval("aaa", &[], "w1")];

        assert_eq!(revoke(saved.clone(), vec![]), saved);
    }

    #[test]
    fn should_not_add_an_approval_when_the_edit_revokes_one_that_is_not_saved() {
        let left = revoke(vec![], vec![approval("zzz", &[], "w1").identity]);

        assert!(left.is_empty());
    }
}
