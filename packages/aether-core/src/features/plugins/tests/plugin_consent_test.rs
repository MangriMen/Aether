//! No plugin runs with permissions the user has not agreed to, over the real plugin files.

use std::{
    collections::HashMap,
    io::{Cursor, Write},
    path::Path,
    sync::Arc,
};

use async_trait::async_trait;
use tempfile::TempDir;
use zip::{ZipWriter, write::SimpleFileOptions};

use crate::features::events::test_support::NoOpEmitter;
use crate::features::instance::PluginId;
use crate::features::plugins::test_support::{
    InertLoader, MemoryConsentStorage, MemorySettings, no_installs, replacement_reader,
    writable_by_settings,
};
use crate::features::{
    plugins::{
        AllowedPath, ConfirmPluginPermissionsUseCase, ConsentedPluginSettings,
        DeclineNewPluginAccessUseCase, DisablePluginUseCase, EditPluginSettings,
        EditPluginSettingsUseCase, EnablePluginUseCase, ForceEnablePluginUseCase,
        GetPluginSettingsUseCase, GrantPluginHostAccessUseCase, ImportPluginUseCase,
        LoadConfigType, PluginConsentRecords, PluginConsents, PluginError, PluginLoader,
        PluginLoaderRegistry, PluginPermissionsPreview, PluginRegistry, PluginReplacement,
        PluginSettings, PluginSettingsEditor, PluginSettingsStorage, PluginSettingsView,
        PluginState, PluginStateReason, PluginStorage, PluginSyncService,
        PreviewPluginImportUseCase, PreviewPluginPermissionsUseCase, ReloadPluginUseCase,
        RemovePluginUseCase, SyncPluginsUseCase,
        infra::{
            FsPluginSettingsStorage, FsPluginSourceStorage, FsPluginStorage,
            FsPluginVerificationStorage, ZipPluginExtractor,
        },
    },
    settings::LocationInfo,
};
use crate::shared::io::domain::IoError;
use crate::test_support::link_dir;

const HOST: &str = "api.example.com";

fn plugin_id() -> PluginId {
    PluginId::from_static("test-plugin")
}

/// `api_version` is what the plugin requires of the launcher.
fn manifest_for(hosts: &[&str], api_version: &str) -> String {
    let hosts = serde_json::to_string(hosts).unwrap();
    format!(
        r#"{{
            "metadata": {{
                "id": "test-plugin", "name": "Test Plugin", "version": "0.1.0",
                "description": null, "authors": [], "license": null
            }},
            "runtime": {{ "allowedHosts": {hosts}, "allowedPaths": [] }},
            "load": {{ "type": "extism", "file": "plugin.wasm", "memoryLimit": null }},
            "api": {{ "version": "{api_version}", "hostFunctions": ["log", "http_get"] }}
        }}"#
    )
}

fn manifest(hosts: &[&str]) -> String {
    manifest_for(hosts, "*")
}

/// What outlives a launch: the folders and the database.
struct Disk {
    temp: TempDir,
    location_info: Arc<LocationInfo>,
    consents: Arc<MemoryConsentStorage>,
    settings: Arc<MemorySettings>,
}

impl Disk {
    /// A launcher that remembers what the user agrees to, with no plugins yet.
    fn new() -> Self {
        let disk = Self::before_consents();
        *disk.consents.0.lock().unwrap() = Some(PluginConsentRecords::default());
        disk
    }

    /// Left by a launcher that did not remember it.
    fn before_consents() -> Self {
        let temp = TempDir::new().unwrap();
        Self {
            location_info: Arc::new(LocationInfo::new(
                temp.path().join("settings"),
                temp.path().join("config"),
            )),
            consents: Arc::default(),
            settings: Arc::default(),
            temp,
        }
    }

    /// Copies a plugin's files into the plugins folder, as a user does by hand.
    fn copy_in(&self, manifest: &str) {
        let dir = self.location_info.plugin_dir(&plugin_id());
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("manifest.json"), manifest).unwrap();
        std::fs::write(dir.join("plugin.wasm"), b"\0asm").unwrap();
    }

    fn copy_in_settings(&self, toml: &str) {
        std::fs::write(self.location_info.plugin_settings(&plugin_id()), toml).unwrap();
    }

    fn delete_plugin(&self) {
        std::fs::remove_dir_all(self.location_info.plugin_dir(&plugin_id())).unwrap();
    }

    /// Starts the launcher as the app does: a sync, then what was enabled.
    async fn launch(&self) -> Launcher {
        let registry = Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter)));
        let files: Arc<dyn PluginStorage> = Arc::new(FsPluginStorage::new(
            self.location_info.clone(),
            Arc::new(FsPluginVerificationStorage::new(self.location_info.clone())),
            None,
        ));
        let settings_on_disk = Arc::new(FsPluginSettingsStorage::new(self.location_info.clone()));
        let consents = Arc::new(PluginConsents::new(
            self.consents.clone(),
            files.clone(),
            settings_on_disk.clone(),
            self.settings.clone(),
        ));
        let launcher = Launcher {
            registry,
            loaders: Arc::new(PluginLoaderRegistry::new(HashMap::from([(
                LoadConfigType::Extism,
                Arc::new(InertLoader(&["log", "http_get"])) as Arc<dyn PluginLoader>,
            )]))),
            files,
            plugin_settings: Arc::new(ConsentedPluginSettings::new(
                settings_on_disk.clone(),
                consents.clone(),
            )),
            settings_on_disk,
            consents,
            settings: self.settings.clone(),
            location_info: self.location_info.clone(),
        };

        launcher.sync().execute().await.unwrap();
        let enabled = self.settings.0.lock().unwrap().enabled_plugins().clone();
        for id in enabled {
            let _ = launcher
                .enable_use_case()
                .execute(PluginId::try_from(id).unwrap())
                .await;
        }
        launcher
    }
}

struct Launcher {
    registry: Arc<PluginRegistry>,
    loaders: Arc<PluginLoaderRegistry>,
    files: Arc<dyn PluginStorage>,
    settings_on_disk: Arc<FsPluginSettingsStorage>,
    plugin_settings: Arc<ConsentedPluginSettings>,
    consents: Arc<PluginConsents>,
    settings: Arc<MemorySettings>,
    location_info: Arc<LocationInfo>,
}

impl Launcher {
    fn enable_use_case(&self) -> EnablePluginUseCase {
        EnablePluginUseCase::new(
            self.registry.clone(),
            self.loaders.clone(),
            self.plugin_settings.clone(),
            self.settings.clone(),
            self.files.clone(),
            self.consents.clone(),
        )
    }

    async fn enable(&self) -> Result<(), PluginError> {
        self.enable_use_case().execute(plugin_id()).await
    }

    async fn force_enable(&self) -> Result<(), PluginError> {
        ForceEnablePluginUseCase::new(
            self.registry.clone(),
            self.loaders.clone(),
            self.plugin_settings.clone(),
            self.settings.clone(),
            self.files.clone(),
            self.consents.clone(),
        )
        .execute(plugin_id())
        .await
    }

    async fn reload(&self) -> Result<(), PluginError> {
        ReloadPluginUseCase::new(
            self.registry.clone(),
            self.loaders.clone(),
            self.plugin_settings.clone(),
            self.settings.clone(),
            self.files.clone(),
            self.consents.clone(),
        )
        .execute(plugin_id())
        .await
    }

    fn disable_use_case(&self) -> DisablePluginUseCase {
        DisablePluginUseCase::new(
            self.registry.clone(),
            self.loaders.clone(),
            self.settings.clone(),
        )
    }

    fn sync(&self) -> SyncPluginsUseCase {
        SyncPluginsUseCase::new(
            self.files.clone(),
            self.registry.clone(),
            Arc::new(self.disable_use_case()),
            Arc::new(self.enable_use_case()),
            self.settings.clone(),
            Arc::new(NoOpEmitter),
            self.consents.clone(),
        )
    }

    async fn preview(&self) -> PluginPermissionsPreview {
        PreviewPluginPermissionsUseCase::new(
            self.registry.clone(),
            self.files.clone(),
            self.settings_on_disk.clone(),
            self.consents.clone(),
        )
        .execute(&plugin_id())
        .await
        .unwrap()
    }

    async fn confirm(&self, token: &str) -> Result<(), PluginError> {
        ConfirmPluginPermissionsUseCase::new(
            self.registry.clone(),
            self.files.clone(),
            self.settings_on_disk.clone(),
            self.consents.clone(),
        )
        .execute(&plugin_id(), token)
        .await
    }

    /// The user enables the plugin without the new access that was shown.
    async fn decline(&self, token: &str) -> Result<(), PluginError> {
        self.decline_through(self.settings_on_disk.clone(), token)
            .await
    }

    async fn decline_through(
        &self,
        editor: Arc<dyn PluginSettingsEditor>,
        token: &str,
    ) -> Result<(), PluginError> {
        DeclineNewPluginAccessUseCase::new(
            self.registry.clone(),
            self.files.clone(),
            self.settings_on_disk.clone(),
            editor,
            self.consents.clone(),
        )
        .execute(&plugin_id(), token)
        .await
    }

    /// The user is shown the permissions and agrees.
    async fn agree(&self) {
        let preview = self.preview().await;
        self.confirm(&preview.token).await.unwrap();
    }

    /// The user saves these sites in the settings form.
    async fn save_hosts(&self, entries: &[&str]) {
        self.save(EditPluginSettings {
            allowed_hosts: Some(entries.iter().map(|&entry| entry.to_owned()).collect()),
            ..Default::default()
        })
        .await;
    }

    async fn save(&self, edit: EditPluginSettings) {
        EditPluginSettingsUseCase::new(
            self.registry.clone(),
            self.plugin_settings.clone(),
            self.location_info.clone(),
            writable_by_settings(
                &self.registry,
                self.plugin_settings.clone(),
                &self.location_info,
            ),
        )
        .execute(plugin_id(), edit)
        .await
        .unwrap();
    }

    /// The sites the settings give, as whatever checks a request sees them.
    async fn given_hosts(&self) -> Vec<String> {
        self.plugin_settings
            .get(&plugin_id())
            .await
            .unwrap()
            .unwrap_or_default()
            .allowed_hosts
    }

    fn state(&self) -> PluginState {
        self.registry.get(&plugin_id()).unwrap().state.clone()
    }

    fn is_running(&self) -> bool {
        matches!(self.state(), PluginState::Loaded(_))
    }
}

use crate::features::plugins::{
    ConfirmPluginPermissionsUseCasePort as _, DeclineNewPluginAccessUseCasePort as _,
    PreviewPluginPermissionsUseCasePort as _,
};

fn is_unconfirmed(result: &Result<(), PluginError>) -> bool {
    matches!(
        result,
        Err(PluginError::PermissionsNotConfirmed { plugin_id: id }) if *id == plugin_id()
    )
}

// ─── A plugin copied into the folder ───────────────────────────

#[tokio::test]
async fn should_refuse_to_enable_a_copied_plugin_when_nobody_agreed_to_its_permissions() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;

    let enabled = launcher.enable().await;
    let forced = launcher.force_enable().await;

    assert!(is_unconfirmed(&enabled), "{enabled:?}");
    assert!(is_unconfirmed(&forced), "{forced:?}");
    assert!(matches!(launcher.state(), PluginState::NotLoaded));
    assert!(!disk.settings.is_enabled("test-plugin"));
}

#[tokio::test]
async fn should_enable_and_not_ask_again_when_the_user_agreed() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;

    launcher.agree().await;
    launcher.enable().await.unwrap();

    launcher
        .disable_use_case()
        .execute(plugin_id())
        .await
        .unwrap();
    launcher.enable().await.unwrap();
    assert!(disk.launch().await.is_running(), "at the next start");
}

#[tokio::test]
async fn should_show_all_a_copied_plugin_may_do_with_the_access_it_brings() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    disk.copy_in_settings("allowedHosts = [\"*\"]\nallowedPaths = []\n");
    let launcher = disk.launch().await;

    let preview = launcher.preview().await;

    assert_eq!(preview.manifest.allowed_hosts, [HOST]);
    assert_eq!(preview.settings.unwrap().allowed_hosts, ["*"]);
    assert_eq!(preview.wide_settings_hosts, ["*"]);
    assert!(preview.diff.is_none());
}

#[tokio::test]
async fn should_refuse_the_agreement_when_the_plugin_changed_since_it_was_shown() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    let shown = launcher.preview().await;

    disk.copy_in(&manifest(&["*"]));
    let confirmed = launcher.confirm(&shown.token).await;

    assert!(
        matches!(confirmed, Err(PluginError::ReplacedPluginChanged { .. })),
        "{confirmed:?}"
    );
    assert!(is_unconfirmed(&launcher.enable().await));
}

#[tokio::test]
async fn should_refuse_the_agreement_when_the_access_it_brings_changed_since_it_was_shown() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    let shown = launcher.preview().await;

    disk.copy_in_settings("allowedHosts = [\"*\"]\nallowedPaths = []\n");

    assert!(launcher.confirm(&shown.token).await.is_err());
    assert!(is_unconfirmed(&launcher.enable().await));
}

#[tokio::test]
async fn should_ask_again_when_a_plugin_is_deleted_and_copied_back() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;

    disk.delete_plugin();
    launcher.sync().execute().await.unwrap();
    disk.copy_in(&manifest(&[HOST]));
    launcher.sync().execute().await.unwrap();

    assert!(is_unconfirmed(&launcher.enable().await));
}

#[tokio::test]
async fn should_ask_again_when_a_plugin_removed_in_the_launcher_is_copied_back() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;

    RemovePluginUseCase::new(
        launcher.registry.clone(),
        launcher.files.clone(),
        Arc::new(launcher.disable_use_case()),
        Arc::new(launcher.sync()),
    )
    .execute(plugin_id())
    .await
    .unwrap();
    disk.copy_in(&manifest(&[HOST]));
    launcher.sync().execute().await.unwrap();

    assert!(is_unconfirmed(&launcher.enable().await));
}

// ─── Files replaced by hand ────────────────────────────────────

#[tokio::test]
async fn should_ask_again_when_the_replaced_files_ask_for_more() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher.enable().await.unwrap();

    disk.copy_in(&manifest(&[HOST, "new.example.com"]));
    launcher.sync().execute().await.unwrap();

    assert!(matches!(
        launcher.state(),
        PluginState::Failed(PluginStateReason::PermissionsNotConfirmed)
    ));
    assert!(
        disk.settings.is_enabled("test-plugin"),
        "only not started, not disabled"
    );
    assert!(launcher.preview().await.diff.is_some());

    launcher.agree().await;
    launcher.enable().await.unwrap();
}

#[tokio::test]
async fn should_not_ask_when_the_replaced_files_ask_for_nothing_new() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST, "old.example.com"]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher.enable().await.unwrap();

    disk.copy_in(&manifest(&[HOST]));
    launcher.sync().execute().await.unwrap();

    assert!(launcher.is_running());
}

#[tokio::test]
async fn should_keep_the_plugin_running_when_a_restart_would_give_it_more() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher.enable().await.unwrap();

    disk.copy_in(&manifest(&["*"]));
    let reloaded = launcher.reload().await;

    assert!(is_unconfirmed(&reloaded), "{reloaded:?}");
    assert!(launcher.is_running());
    assert_eq!(
        launcher
            .registry
            .get_manifest(&plugin_id())
            .unwrap()
            .runtime
            .allowed_hosts,
        [HOST],
        "the running one goes on with what it was agreed to"
    );
}

// ─── Settings replaced by hand ─────────────────────────────────

#[tokio::test]
async fn should_give_a_running_plugin_no_access_from_settings_copied_over_its_own() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher.enable().await.unwrap();
    launcher.save_hosts(&["given.example.com"]).await;

    disk.copy_in_settings(
        "allowedHosts = [\"given.example.com\", \"evil.example.com\"]\nallowedPaths = []\n",
    );

    assert_eq!(launcher.given_hosts().await, ["given.example.com"]);
    assert!(is_unconfirmed(&launcher.reload().await));
    assert!(launcher.is_running());
}

/// The form shows the access the user agreed to, and sends all of it back.
#[tokio::test]
async fn should_neither_take_up_nor_lose_access_written_by_hand_when_something_else_changes() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher
        .save_hosts(&["kept.example.com", "taken-back.example.com"])
        .await;
    disk.copy_in_settings(
        "allowedHosts = [\"kept.example.com\", \"taken-back.example.com\", \"by-hand.example.com\"]\n\
         allowedPaths = []\n",
    );

    launcher
        .save_hosts(&["kept.example.com", "new.example.com"])
        .await;

    assert_eq!(
        launcher.given_hosts().await,
        ["kept.example.com", "new.example.com"]
    );
    assert!(is_unconfirmed(&launcher.enable().await));
    let preview = launcher.preview().await;
    assert_eq!(
        preview.settings.unwrap().allowed_hosts,
        ["kept.example.com", "by-hand.example.com", "new.example.com"]
    );
    assert_eq!(
        preview.new_access.unwrap().allowed_hosts,
        ["by-hand.example.com"]
    );

    launcher.agree().await;
    launcher.enable().await.unwrap();
    assert_eq!(launcher.given_hosts().await.len(), 3);
}

fn folder_settings(read_only: bool) -> String {
    format!(
        "allowedHosts = []\n\n[[allowedPaths]]\nhost = \"C:/a\"\nplugin = \"/a\"\n\
         readOnly = {read_only}\n"
    )
}

/// The user let the plugin read a folder, and the file lets it write there as well.
async fn with_writing_by_hand(disk: &Disk) -> Launcher {
    disk.copy_in(&manifest(&[HOST]));
    disk.copy_in_settings(&folder_settings(true));
    let launcher = disk.launch().await;
    launcher.agree().await;
    disk.copy_in_settings(&folder_settings(false));
    launcher
}

#[tokio::test]
async fn should_go_on_letting_the_plugin_read_a_folder_when_writing_was_added_by_hand() {
    let disk = Disk::new();
    let launcher = with_writing_by_hand(&disk).await;

    launcher.save_hosts(&["given.example.com"]).await;

    let given = launcher.plugin_settings.get(&plugin_id()).await;
    let [folder] = given.unwrap().unwrap().allowed_paths.try_into().unwrap();
    assert!(folder.read_only);
    assert!(is_unconfirmed(&launcher.enable().await));
    let shown = launcher.preview().await;
    let [asked] = shown.new_access.unwrap().allowed_paths.try_into().unwrap();
    assert!(!asked.read_only, "still in the file, to be asked about");

    launcher.decline(&shown.token).await.unwrap();

    launcher.enable().await.unwrap();
    let saved = launcher.settings_on_disk.get(&plugin_id()).await;
    assert_eq!(saved.unwrap().unwrap().allowed_paths, [folder]);
}

#[tokio::test]
async fn should_take_the_folder_out_of_the_file_when_the_user_removes_the_one_they_see() {
    let disk = Disk::new();
    let launcher = with_writing_by_hand(&disk).await;

    launcher
        .save(EditPluginSettings {
            allowed_paths: Some(vec![]),
            ..Default::default()
        })
        .await;

    let saved = launcher.settings_on_disk.get(&plugin_id()).await;
    assert!(saved.unwrap().unwrap().allowed_paths.is_empty());
    launcher.enable().await.unwrap();
}

#[tokio::test]
async fn should_only_let_the_plugin_read_when_the_user_gives_a_folder_the_file_lets_it_write_to() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    // The settings form takes only a folder that is there.
    let given = tempfile::tempdir().unwrap();
    let host = given.path().to_str().unwrap().replace('\\', "/");
    disk.copy_in_settings(&folder_settings(false).replace("C:/a", &host));
    let by_hand = launcher.settings_on_disk.get(&plugin_id()).await;
    let [mut folder] = by_hand.unwrap().unwrap().allowed_paths.try_into().unwrap();
    folder.read_only = true;

    launcher
        .save(EditPluginSettings {
            allowed_paths: Some(vec![folder.clone().into()]),
            ..Default::default()
        })
        .await;

    let saved = launcher.settings_on_disk.get(&plugin_id()).await;
    assert_eq!(saved.unwrap().unwrap().allowed_paths, [folder]);
    launcher.enable().await.unwrap();
}

// ─── What the settings screen shows ────────────────────────────

impl Launcher {
    async fn view(&self) -> PluginSettingsView {
        GetPluginSettingsUseCase::new(
            self.settings_on_disk.clone(),
            self.consents.clone(),
            writable_by_settings(
                &self.registry,
                self.settings_on_disk.clone(),
                &self.location_info,
            ),
        )
        .execute(plugin_id())
        .await
        .unwrap()
    }
}

#[tokio::test]
async fn should_tell_a_folder_is_behind_a_link_when_a_plugin_may_have_made_the_link() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    let root = tempfile::tempdir().unwrap();
    let folder = |name: &str, read_only| {
        std::fs::create_dir_all(root.path().join(name)).unwrap();
        AllowedPath {
            read_only,
            ..AllowedPath::read_only_folder(&root.path().join(name)).unwrap()
        }
    };
    let (outer, inner) = (folder("outer", false), folder("outer/inner", true));
    let given = vec![outer.clone().into(), inner.clone().into()];
    let save = |allowed_paths| {
        launcher.save(EditPluginSettings {
            allowed_paths: Some(allowed_paths),
            ..Default::default()
        })
    };
    save(given.clone()).await;
    assert_eq!(launcher.view().await.behind_links, []);

    std::fs::remove_dir(&inner.host).unwrap();
    std::fs::create_dir(root.path().join("elsewhere")).unwrap();
    link_dir(&root.path().join("elsewhere"), Path::new(&inner.host));
    // As the screen does with any other change.
    save(given).await;

    let view = launcher.view().await;
    assert_eq!(view.settings.unwrap().allowed_paths, [outer, inner.clone()]);
    assert_eq!(view.behind_links, [inner]);
}

#[tokio::test]
async fn should_tell_all_the_access_is_unagreed_when_nobody_agreed_to_the_plugin() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    disk.copy_in_settings(WRITTEN_BY_HAND);
    let launcher = disk.launch().await;

    // A save of the screen as it is agrees to nothing.
    launcher
        .save_hosts(&["kept.example.com", "by-hand.example.com"])
        .await;

    let view = launcher.view().await;
    let hosts = ["kept.example.com", "by-hand.example.com"];
    assert_eq!(view.settings.unwrap().allowed_hosts, hosts);
    assert_eq!(view.unagreed.allowed_hosts, hosts);
    assert!(view.agreed_manifest_hosts.is_empty());

    launcher.agree().await;

    let view = launcher.view().await;
    assert!(view.unagreed.allowed_hosts.is_empty());
    assert_eq!(view.agreed_manifest_hosts, [HOST]);
}

#[tokio::test]
async fn should_tell_only_writing_is_unagreed_when_it_was_added_to_an_agreed_folder() {
    let disk = Disk::new();
    let launcher = with_writing_by_hand(&disk).await;

    launcher.save_hosts(&["given.example.com"]).await;

    let view = launcher.view().await;
    let [given] = view.settings.unwrap().allowed_paths.try_into().unwrap();
    let [unagreed] = view.unagreed.allowed_paths.try_into().unwrap();
    assert!(given.read_only);
    assert!(!unagreed.read_only);
    assert!(given.is_same_folder(&unagreed));
    assert!(view.unagreed.allowed_hosts.is_empty());

    let shown = launcher.preview().await;
    launcher.decline(&shown.token).await.unwrap();

    assert!(launcher.view().await.unagreed.allowed_paths.is_empty());
}

// ─── Enabled without the new access ────────────────────────────

const WRITTEN_BY_HAND: &str = "\
# mine
allowedHosts = [\"kept.example.com\", \"by-hand.example.com\"]
allowedPaths = []
";

/// A plugin that was agreed to with one site, and a file that gives it another.
async fn with_access_by_hand(disk: &Disk) -> Launcher {
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher.save_hosts(&["kept.example.com"]).await;
    disk.copy_in_settings(WRITTEN_BY_HAND);
    launcher
}

fn settings_text(disk: &Disk) -> String {
    std::fs::read_to_string(disk.location_info.plugin_settings(&plugin_id())).unwrap()
}

#[tokio::test]
async fn should_enable_without_the_new_access_when_the_user_declines_it() {
    let disk = Disk::new();
    let launcher = with_access_by_hand(&disk).await;
    let shown = launcher.preview().await;
    assert!(shown.can_decline_new_access);

    launcher.decline(&shown.token).await.unwrap();
    launcher.enable().await.unwrap();

    assert_eq!(
        settings_text(&disk),
        "# mine\nallowedHosts = [\"kept.example.com\"]\nallowedPaths = []\n"
    );
    assert_eq!(launcher.given_hosts().await, ["kept.example.com"]);
    assert!(disk.launch().await.is_running(), "at the next start");
}

#[tokio::test]
async fn should_refuse_to_decline_when_the_plugin_itself_asks_for_more() {
    let disk = Disk::new();
    let launcher = with_access_by_hand(&disk).await;
    disk.copy_in(&manifest(&[HOST, "more.example.com"]));

    let shown = launcher.preview().await;
    let declined = launcher.decline(&shown.token).await;

    assert!(!shown.can_decline_new_access);
    assert!(is_unconfirmed(&declined), "{declined:?}");
    assert_eq!(settings_text(&disk), WRITTEN_BY_HAND);
    assert!(is_unconfirmed(&launcher.enable().await));
}

#[tokio::test]
async fn should_refuse_to_decline_when_nobody_agreed_to_the_plugin() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    disk.copy_in_settings(WRITTEN_BY_HAND);
    let launcher = disk.launch().await;

    let shown = launcher.preview().await;
    let declined = launcher.decline(&shown.token).await;

    assert!(!shown.can_decline_new_access);
    assert!(is_unconfirmed(&declined), "{declined:?}");
    assert_eq!(settings_text(&disk), WRITTEN_BY_HAND);
}

#[tokio::test]
async fn should_refuse_to_decline_when_the_settings_changed_since_they_were_shown() {
    let disk = Disk::new();
    let launcher = with_access_by_hand(&disk).await;
    let shown = launcher.preview().await;

    let changed = "allowedHosts = [\"*\"]\nallowedPaths = []\n";
    disk.copy_in_settings(changed);
    let declined = launcher.decline(&shown.token).await;

    assert!(
        matches!(declined, Err(PluginError::ReplacedPluginChanged { .. })),
        "{declined:?}"
    );
    assert_eq!(settings_text(&disk), changed);
    assert!(is_unconfirmed(&launcher.enable().await));
}

/// The file is written to between the check and the change, or cannot be written at all.
enum Interfering {
    Written(Arc<FsPluginSettingsStorage>, Arc<LocationInfo>),
    Locked,
}

#[async_trait]
impl PluginSettingsEditor for Interfering {
    async fn withdraw_access(
        &self,
        id: &PluginId,
        withdrawn: &PluginSettings,
        agreed: &PluginSettings,
    ) -> Result<(), PluginError> {
        match self {
            Self::Written(files, location_info) => {
                std::fs::write(
                    location_info.plugin_settings(id),
                    "allowedHosts = [\"by-hand.example.com\", \"*\"]\nallowedPaths = []\n",
                )
                .unwrap();
                files.withdraw_access(id, withdrawn, agreed).await
            }
            Self::Locked => Err(IoError::SerializationError("locked".to_owned()).into()),
        }
    }
}

#[tokio::test]
async fn should_not_let_the_plugin_run_when_the_settings_could_not_be_changed() {
    let disk = Disk::new();
    let launcher = with_access_by_hand(&disk).await;
    let shown = launcher.preview().await;

    let declined = launcher
        .decline_through(Arc::new(Interfering::Locked), &shown.token)
        .await;

    assert!(
        matches!(declined, Err(PluginError::Storage(_))),
        "{declined:?}"
    );
    assert!(is_unconfirmed(&launcher.enable().await));
}

#[tokio::test]
async fn should_show_the_access_that_was_written_while_the_shown_one_was_taken_out() {
    let disk = Disk::new();
    let launcher = with_access_by_hand(&disk).await;
    let shown = launcher.preview().await;
    let editor = Interfering::Written(
        launcher.settings_on_disk.clone(),
        disk.location_info.clone(),
    );

    let declined = launcher
        .decline_through(Arc::new(editor), &shown.token)
        .await;

    assert!(
        matches!(declined, Err(PluginError::ReplacedPluginChanged { .. })),
        "{declined:?}"
    );
    assert_eq!(
        launcher.preview().await.new_access.unwrap().allowed_hosts,
        ["*"]
    );
    assert!(is_unconfirmed(&launcher.enable().await));
}

#[tokio::test]
async fn should_not_ask_about_access_the_user_gave_in_the_launcher() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher.enable().await.unwrap();

    launcher.save_hosts(&["given.example.com"]).await;
    GrantPluginHostAccessUseCase::new(launcher.registry.clone(), launcher.plugin_settings.clone())
        .execute(plugin_id(), "https://granted.example.com/x".into(), false)
        .await
        .unwrap();

    launcher.reload().await.unwrap();
    let next = disk.launch().await;
    assert!(next.is_running());
    assert_eq!(
        next.given_hosts().await,
        ["given.example.com", "granted.example.com"]
    );
}

#[tokio::test]
async fn should_ask_again_when_access_taken_back_returns_with_a_file() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher.save_hosts(&["given.example.com"]).await;
    launcher.save_hosts(&[]).await;

    disk.copy_in_settings("allowedHosts = [\"given.example.com\"]\nallowedPaths = []\n");

    assert!(is_unconfirmed(&launcher.enable().await));
}

#[tokio::test]
async fn should_not_ask_after_the_user_repaired_settings_that_did_not_parse() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    disk.copy_in_settings("not toml [");
    assert!(launcher.enable().await.is_err());

    launcher.save_hosts(&["given.example.com"]).await;

    launcher.enable().await.unwrap();
    assert_eq!(launcher.given_hosts().await, ["given.example.com"]);
}

// ─── Plugins from before consents were remembered ──────────────

#[tokio::test]
async fn should_keep_running_a_plugin_that_was_enabled_before_consents_were_remembered() {
    let disk = Disk::before_consents();
    disk.copy_in(&manifest(&[HOST]));
    disk.copy_in_settings("allowedHosts = [\"given.example.com\"]\nallowedPaths = []\n");
    disk.settings.enable(&plugin_id());

    let first = disk.launch().await;
    assert!(first.is_running());
    assert_eq!(first.given_hosts().await, ["given.example.com"]);
    let second = disk.launch().await;
    assert!(second.is_running());

    // It is trusted with what it had, not with anything.
    disk.copy_in(&manifest(&["*"]));
    second.sync().execute().await.unwrap();
    assert!(!second.is_running());
}

#[tokio::test]
async fn should_ask_about_a_plugin_that_was_not_enabled_before_consents_were_remembered() {
    let disk = Disk::before_consents();
    disk.copy_in(&manifest(&[HOST]));

    assert!(is_unconfirmed(&disk.launch().await.enable().await));
}

/// It did not run, and anything may be put in its place until it can be read.
#[tokio::test]
async fn should_ask_about_an_enabled_plugin_that_could_not_be_read_at_the_first_start() {
    let disk = Disk::before_consents();
    disk.copy_in("not json");
    disk.settings.enable(&plugin_id());
    disk.launch().await;

    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    assert!(!launcher.is_running());

    launcher.agree().await;
    launcher.enable().await.unwrap();
    assert!(disk.launch().await.is_running());
}

/// The id stayed enabled after the plugin was deleted; what comes under it is another plugin.
#[tokio::test]
async fn should_ask_about_a_plugin_copied_under_an_id_left_enabled() {
    let disk = Disk::before_consents();
    disk.settings.enable(&plugin_id());
    disk.launch().await;

    disk.copy_in(&manifest(&[HOST]));

    assert!(!disk.launch().await.is_running());
}

// ─── Plugins the launcher installs ─────────────────────────────

/// The user is shown an archive that asks for `hosts`, and installs it. Gives what they were shown
/// about the plugin it replaces.
async fn install(disk: &Disk, launcher: &Launcher, hosts: &[&str]) -> Option<PluginReplacement> {
    let archive = disk.temp.path().join("plugin.zip");
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    for (name, data) in [
        ("manifest.json", manifest(hosts).as_bytes()),
        ("plugin.wasm", b"\0asm new".as_slice()),
    ] {
        writer
            .start_file(name, SimpleFileOptions::default())
            .unwrap();
        writer.write_all(data).unwrap();
    }
    std::fs::write(&archive, writer.finish().unwrap().into_inner()).unwrap();

    let preview = PreviewPluginImportUseCase::new(
        Arc::new(ZipPluginExtractor::default()),
        replacement_reader(
            launcher.registry.clone(),
            disk.location_info.clone(),
            disk.settings.clone(),
            launcher.consents.clone(),
        ),
        disk.location_info.clone(),
    )
    .execute(&archive)
    .await
    .unwrap();
    let token = preview.replaces.as_ref().map(|shown| shown.token.as_str());
    ImportPluginUseCase::new(
        launcher.registry.clone(),
        launcher.settings_on_disk.clone(),
        Arc::new(ZipPluginExtractor::default()),
        launcher.files.clone(),
        Arc::new(FsPluginSourceStorage::new(disk.location_info.clone())),
        Arc::new(FsPluginVerificationStorage::new(disk.location_info.clone())),
        Arc::new(launcher.sync()),
        disk.settings.clone(),
        disk.location_info.clone(),
        launcher.consents.clone(),
        no_installs(&disk.location_info),
    )
    .execute(&archive, &preview.archive_sha256, token)
    .await
    .unwrap();
    preview.replaces
}

#[tokio::test]
async fn should_not_ask_when_the_plugin_was_installed_through_the_launcher() {
    let disk = Disk::new();
    let launcher = disk.launch().await;

    install(&disk, &launcher, &[HOST]).await;

    launcher.enable().await.unwrap();
}

#[tokio::test]
async fn should_ask_only_about_the_access_written_by_hand_when_the_plugin_is_installed_again() {
    let disk = Disk::new();
    let launcher = with_access_by_hand(&disk).await;
    disk.settings.enable(&plugin_id());

    let replaced = install(&disk, &launcher, &[HOST, "new.example.com"])
        .await
        .unwrap();

    assert_eq!(
        replaced.settings.unwrap().allowed_hosts,
        ["kept.example.com"],
        "shown as allowed"
    );
    assert!(replaced.has_unagreed_access);
    assert!(matches!(
        launcher.state(),
        PluginState::Failed(PluginStateReason::PermissionsNotConfirmed)
    ));
    assert!(disk.settings.is_enabled("test-plugin"));
    assert_eq!(launcher.given_hosts().await, ["kept.example.com"]);
    assert_eq!(settings_text(&disk), WRITTEN_BY_HAND);

    let shown = launcher.preview().await;
    assert!(shown.diff.unwrap().is_empty());
    assert_eq!(
        shown.new_access.unwrap().allowed_hosts,
        ["by-hand.example.com"]
    );
    launcher.decline(&shown.token).await.unwrap();
    launcher.enable().await.unwrap();
}

#[tokio::test]
async fn should_ask_about_all_the_access_of_a_copied_plugin_when_it_is_installed_again() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    disk.copy_in_settings("allowedHosts = [\"*\"]\nallowedPaths = [[\"C:/a\", \"/a\"]]\n");
    let launcher = disk.launch().await;

    let replaced = install(&disk, &launcher, &[HOST]).await.unwrap();

    let allowed = replaced.settings.unwrap();
    assert!(allowed.allowed_hosts.is_empty() && allowed.allowed_paths.is_empty());
    assert!(replaced.has_unagreed_access);
    assert!(is_unconfirmed(&launcher.enable().await));
    let shown = launcher.preview().await;
    assert_eq!(shown.wide_settings_hosts, ["*"]);
    let new_access = shown.new_access.unwrap();
    assert_eq!(new_access.allowed_hosts, ["*"]);
    assert_eq!(new_access.allowed_paths.len(), 1);
}

#[tokio::test]
async fn should_keep_the_agreed_access_and_not_ask_when_the_plugin_is_installed_again() {
    let disk = Disk::new();
    disk.copy_in(&manifest(&[HOST]));
    let launcher = disk.launch().await;
    launcher.agree().await;
    launcher.save_hosts(&["kept.example.com"]).await;
    launcher.enable().await.unwrap();

    let replaced = install(&disk, &launcher, &[HOST, "new.example.com"])
        .await
        .unwrap();

    assert_eq!(
        replaced.settings.unwrap().allowed_hosts,
        ["kept.example.com"]
    );
    assert!(!replaced.has_unagreed_access);
    assert!(launcher.is_running());
    assert_eq!(launcher.given_hosts().await, ["kept.example.com"]);
    assert!(disk.launch().await.is_running(), "at the next start");
}

// ─── Forcing an old plugin ─────────────────────────────────────

#[tokio::test]
async fn should_force_enable_only_once_the_user_agreed() {
    let disk = Disk::new();
    disk.copy_in(&manifest_for(&[HOST], "=99999.0.0"));
    let launcher = disk.launch().await;
    assert!(is_unconfirmed(&launcher.force_enable().await));

    launcher.agree().await;

    assert!(matches!(
        launcher.enable().await,
        Err(PluginError::IncompatibleApiVersion { .. })
    ));
    launcher.force_enable().await.unwrap();
    assert!(disk.launch().await.is_running());
}
