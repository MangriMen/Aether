use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;

use crate::features::events::test_support::NoOpEmitter;
use crate::features::instance::PluginId;
use crate::features::plugins::test_support::{RegistryStorage, SlowPluginSettings};
use crate::features::{
    plugins::{
        ApiConfig, EnablePluginUseCase, ForceEnablePluginUseCase, GrantPluginHostAccessUseCase,
        LoadConfig, LoadConfigType, ManifestError, PLUGIN_API_VERSION, PathMapping, Plugin,
        PluginError, PluginHandle, PluginInstance, PluginInternalEvent, PluginLoader,
        PluginLoaderRegistry, PluginManifest, PluginMetadata, PluginRegistry, PluginSettings,
        PluginSettingsStorage, PluginState, PluginStateReason, RuntimeConfig,
    },
    settings::{Settings, SettingsError, SettingsStorage},
};
use crate::shared::update_action::UpdateAction;

// ─── Inline mocks ──────────────────────────────────────────────

#[derive(Default)]
struct MockPluginSettingsStorage {
    settings: Mutex<HashMap<String, PluginSettings>>,
}

#[async_trait]
impl PluginSettingsStorage for MockPluginSettingsStorage {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        Ok(self
            .settings
            .lock()
            .unwrap()
            .get(plugin_id.as_str())
            .cloned())
    }

    async fn upsert(
        &self,
        plugin_id: &PluginId,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        self.settings
            .lock()
            .unwrap()
            .insert(plugin_id.to_string(), settings.clone());
        Ok(())
    }
}

struct MockSettingsStorage {
    settings: Mutex<Settings>,
}

impl Default for MockSettingsStorage {
    fn default() -> Self {
        Self {
            settings: Mutex::new(Settings::default()),
        }
    }
}

#[async_trait]
impl SettingsStorage for MockSettingsStorage {
    async fn get(&self) -> Result<Settings, SettingsError> {
        Ok(self.settings.lock().unwrap().clone())
    }

    async fn upsert(&self, settings: Settings) -> Result<Settings, SettingsError> {
        *self.settings.lock().unwrap() = settings.clone();
        Ok(settings)
    }

    async fn update_mut(
        &self,
        f: Box<dyn for<'a> FnOnce(&'a mut Settings) -> UpdateAction<()> + Send>,
    ) -> Result<Settings, SettingsError> {
        let mut guard = self.settings.lock().unwrap();
        f(&mut guard);
        Ok(guard.clone())
    }
}

struct MockPluginInstance;

impl PluginInstance for MockPluginInstance {
    fn get_id(&self) -> PluginId {
        PluginId::from_static("mock")
    }
    fn supports(&self, _name: &str) -> bool {
        false
    }
    fn call_bytes<'b>(&'b mut self, _name: &str, _args: &[u8]) -> Result<&'b [u8], PluginError> {
        Ok(&[])
    }
    fn handle_event(&mut self, _event: &PluginInternalEvent) -> Result<(), PluginError> {
        Ok(())
    }
}

struct AlwaysSucceedsLoader;

#[async_trait]
impl PluginLoader for AlwaysSucceedsLoader {
    async fn load(
        &self,
        _plugin: &PluginManifest,
        _settings: Option<&PluginSettings>,
    ) -> Result<PluginHandle, PluginError> {
        Ok(PluginHandle::new(MockPluginInstance))
    }

    async fn unload(&self, _instance: PluginHandle) -> Result<(), PluginError> {
        Ok(())
    }

    fn host_functions(&self) -> Vec<&'static str> {
        vec!["log", "get_java", "http_get"]
    }
}

// ─── Fixtures ──────────────────────────────────────────────────

fn manifest_with(
    allowed_paths: Vec<PathMapping>,
    api_version: semver::VersionReq,
) -> PluginManifest {
    PluginManifest {
        metadata: PluginMetadata {
            id: PluginId::from_static("test-plugin"),
            name: "Test Plugin".into(),
            version: semver::Version::new(0, 1, 0),
            description: None,
            authors: vec![],
            license: None,
        },
        runtime: RuntimeConfig {
            allowed_hosts: vec![],
            allowed_paths,
        },
        load: LoadConfig::Extism {
            file: "plugin.wasm".try_into().unwrap(),
            memory_limit: None,
        },
        api: ApiConfig {
            version: api_version,
            host_functions: Some(vec![]),
        },
    }
}

fn manifest_declaring(host_functions: &[&str]) -> PluginManifest {
    let mut manifest = manifest_with(vec![], semver::VersionReq::STAR);
    manifest.api.host_functions =
        Some(host_functions.iter().map(|&name| name.to_owned()).collect());
    manifest
}

fn absolute_path_mapping() -> PathMapping {
    let host_path = if cfg!(windows) {
        r"C:\absolute\path".to_owned()
    } else {
        "/absolute/path".to_owned()
    };
    PathMapping(host_path, "virtual".into())
}

struct Harness {
    plugin_registry: Arc<PluginRegistry>,
    plugin_loader_registry: Arc<PluginLoaderRegistry>,
    plugin_settings_storage: Arc<MockPluginSettingsStorage>,
    settings_storage: Arc<MockSettingsStorage>,
}

impl Harness {
    fn new(manifest: PluginManifest) -> Self {
        let plugin_registry = Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter)));
        plugin_registry.insert(
            manifest.metadata.id.clone(),
            Plugin {
                manifest,
                capabilities: None,
                hash: "hash".into(),
                verified: false,
                state: PluginState::NotLoaded,
            },
        );

        let mut loaders = HashMap::new();
        loaders.insert(
            LoadConfigType::Extism,
            Arc::new(AlwaysSucceedsLoader) as Arc<dyn PluginLoader>,
        );

        Self {
            plugin_registry,
            plugin_loader_registry: Arc::new(PluginLoaderRegistry::new(loaders)),
            plugin_settings_storage: Arc::new(MockPluginSettingsStorage::default()),
            settings_storage: Arc::new(MockSettingsStorage::default()),
        }
    }

    fn enable_use_case(&self) -> EnablePluginUseCase {
        EnablePluginUseCase::new(
            self.plugin_registry.clone(),
            self.plugin_loader_registry.clone(),
            self.plugin_settings_storage.clone(),
            self.settings_storage.clone(),
            RegistryStorage::mirroring(self.plugin_registry.clone()),
        )
    }

    fn force_enable_use_case(&self) -> ForceEnablePluginUseCase {
        ForceEnablePluginUseCase::new(
            self.plugin_registry.clone(),
            self.plugin_loader_registry.clone(),
            self.plugin_settings_storage.clone(),
            self.settings_storage.clone(),
            RegistryStorage::mirroring(self.plugin_registry.clone()),
        )
    }
}

// ─── Tests ─────────────────────────────────────────────────────

#[tokio::test]
async fn should_reject_enable_when_allowed_paths_are_absolute() {
    let manifest = manifest_with(vec![absolute_path_mapping()], semver::VersionReq::STAR);
    let harness = Harness::new(manifest);

    let result = harness
        .enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Manifest(ManifestError::InvalidPathMapping))
    ));
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    assert!(matches!(state, PluginState::Incompatible(_)));
}

#[tokio::test]
async fn should_reject_force_enable_when_allowed_paths_are_absolute_despite_an_old_api() {
    // API version requirement is unsatisfiable, proving that the manifest's
    // absolute allowed_paths violation is what actually blocks force-enable —
    // not the (bypassed) API version check.
    let manifest = manifest_with(
        vec![absolute_path_mapping()],
        semver::VersionReq::parse("=99999.0.0").unwrap(),
    );
    let harness = Harness::new(manifest);

    let result = harness
        .force_enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Manifest(ManifestError::InvalidPathMapping))
    ));
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    assert!(matches!(state, PluginState::Incompatible(_)));
}

#[tokio::test]
async fn should_mark_the_plugin_incompatible_with_both_versions_when_the_api_version_does_not_match()
 {
    let required = semver::VersionReq::parse("=99999.0.0").unwrap();
    let harness = Harness::new(manifest_with(vec![], required.clone()));

    let result = harness
        .enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(
        matches!(result, Err(PluginError::IncompatibleApiVersion { .. })),
        "{result:?}"
    );
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    let PluginState::Incompatible(reason) = state else {
        panic!("the plugin should be marked incompatible");
    };
    assert_eq!(
        reason,
        PluginStateReason::IncompatibleApiVersion {
            required,
            host: PLUGIN_API_VERSION.clone(),
        }
    );
}

#[tokio::test]
async fn should_bypass_the_api_version_check_when_force_enabling() {
    // Relative paths (valid) + unsatisfiable API version requirement: force-enable
    // must succeed by skipping only the version check.
    let manifest = manifest_with(
        vec![PathMapping("relative/path".into(), "virtual".into())],
        semver::VersionReq::parse("=99999.0.0").unwrap(),
    );
    let harness = Harness::new(manifest);

    let result = harness
        .force_enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(result.is_ok());
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    assert!(matches!(state, PluginState::Loaded(_)));
}

#[tokio::test]
async fn should_enable_when_paths_are_relative_and_the_api_is_compatible() {
    // Generic case: a non-empty relative allowed_paths entry, and an API version
    // requirement the host trivially satisfies.
    let manifest = manifest_with(
        vec![PathMapping("relative/path".into(), "virtual".into())],
        semver::VersionReq::STAR,
    );
    let harness = Harness::new(manifest);

    let result = harness
        .enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(result.is_ok());
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    assert!(matches!(state, PluginState::Loaded(_)));
}

#[tokio::test]
async fn should_enable_when_the_manifest_has_no_allowed_paths() {
    // A plugin that declares the host's own API version and no allowed_paths: the unconditional
    // `runtime.validate()` must let an empty list through. The version is the host's, not a
    // plugin's: this guards the host's behavior, so it holds across API bumps.
    let manifest = manifest_with(
        vec![],
        semver::VersionReq::parse(&PLUGIN_API_VERSION.to_string()).unwrap(),
    );
    let harness = Harness::new(manifest);

    let result = harness
        .enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(result.is_ok());
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    assert!(matches!(state, PluginState::Loaded(_)));
}

// ─── api.hostFunctions ─────────────────────────────────────────

#[tokio::test]
async fn should_reject_enable_when_the_loader_does_not_provide_a_declared_host_function() {
    let harness = Harness::new(manifest_declaring(&["log", "spawn_shell"]));

    let result = harness
        .enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    match result {
        Err(PluginError::Manifest(ManifestError::UnknownHostFunctions(names))) => {
            assert_eq!(names, ["spawn_shell"]);
        }
        other => panic!("expected UnknownHostFunctions, got: {other:?}"),
    }
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    let PluginState::Incompatible(PluginStateReason::InvalidManifest { error }) = state else {
        panic!("the plugin should be marked incompatible for its manifest");
    };
    assert_eq!(
        error,
        ManifestError::UnknownHostFunctions(vec!["spawn_shell".to_owned()])
    );
}

/// Force-enable overrides the API version check only: it cannot conjure up a host function
/// the launcher does not have.
#[tokio::test]
async fn should_reject_force_enable_when_the_loader_does_not_provide_a_declared_host_function() {
    let harness = Harness::new(manifest_declaring(&["spawn_shell"]));

    let result = harness
        .force_enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Manifest(ManifestError::UnknownHostFunctions(
            _
        )))
    ));
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    assert!(matches!(state, PluginState::Incompatible(_)));
}

#[tokio::test]
async fn should_enable_when_every_declared_host_function_is_provided() {
    let harness = Harness::new(manifest_declaring(&["log", "http_get"]));

    let result = harness
        .enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(result.is_ok(), "{result:?}");
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    assert!(matches!(state, PluginState::Loaded(_)));
}

/// A manifest without `api.hostFunctions` is incompatible, not granted every host function.
#[tokio::test]
async fn should_reject_enable_when_the_manifest_has_no_host_function_declaration() {
    let mut manifest = manifest_with(vec![], semver::VersionReq::STAR);
    manifest.api.host_functions = None;
    let harness = Harness::new(manifest);

    let result = harness
        .enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Manifest(
            ManifestError::HostFunctionsNotDeclared
        ))
    ));
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    let PluginState::Incompatible(PluginStateReason::InvalidManifest { error }) = state else {
        panic!("the plugin should be marked incompatible for its manifest");
    };
    assert_eq!(error, ManifestError::HostFunctionsNotDeclared);
}

#[tokio::test]
async fn should_reject_force_enable_when_the_manifest_has_no_host_function_declaration() {
    let mut manifest = manifest_with(vec![], semver::VersionReq::STAR);
    manifest.api.host_functions = None;
    let harness = Harness::new(manifest);

    let result = harness
        .force_enable_use_case()
        .execute(PluginId::from_static("test-plugin"))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Manifest(
            ManifestError::HostFunctionsNotDeclared
        ))
    ));
}

/// Forcing skips the API version check, not the plugin's state: a plugin already loaded is not
/// loaded a second time.
#[tokio::test]
async fn should_refuse_force_enable_when_the_plugin_is_already_loaded() {
    let manifest = manifest_with(
        vec![PathMapping("relative/path".into(), "virtual".into())],
        semver::VersionReq::parse("=99999.0.0").unwrap(),
    );
    let harness = Harness::new(manifest);
    let use_case = harness.force_enable_use_case();
    use_case
        .execute(PluginId::from_static("test-plugin"))
        .await
        .unwrap();

    let result = use_case.execute(PluginId::from_static("test-plugin")).await;

    assert!(
        matches!(result, Err(PluginError::AlreadyLoaded { .. })),
        "{result:?}"
    );
    let (state, _) = harness
        .plugin_registry
        .get_state_and_manifest(&PluginId::from_static("test-plugin"))
        .unwrap();
    assert!(matches!(state, PluginState::Loaded(_)));
}

// ─── A build the registry has not caught up with ───────────────

/// A replacement whose sync failed leaves the old manifest in the registry: the new build is
/// checked and loaded as its own manifest declares it.
#[tokio::test]
async fn should_check_the_build_on_disk_when_the_registry_holds_an_older_one() {
    let harness = Harness::new(manifest_with(vec![], semver::VersionReq::STAR));
    let plugin_id = PluginId::from_static("test-plugin");
    let mut on_disk = harness.plugin_registry.get(&plugin_id).unwrap().clone();
    on_disk.manifest.api.version = semver::VersionReq::parse("=99999.0.0").unwrap();
    let storage = RegistryStorage::mirroring(harness.plugin_registry.clone());
    *storage.on_disk.lock().unwrap() = Some(on_disk.clone());

    let result = EnablePluginUseCase::new(
        harness.plugin_registry.clone(),
        harness.plugin_loader_registry.clone(),
        harness.plugin_settings_storage.clone(),
        harness.settings_storage.clone(),
        storage,
    )
    .execute(plugin_id.clone())
    .await;

    assert!(
        matches!(result, Err(PluginError::IncompatibleApiVersion { .. })),
        "{result:?}"
    );
    assert_eq!(
        harness.plugin_registry.get(&plugin_id).unwrap().manifest,
        on_disk.manifest
    );
}

// ─── Settings changed at the same time ─────────────────────────

/// The grant starts while the force-enable is loading the plugin, so that without the settings
/// lock it reads the settings before the force-enable flag is saved and saves after it.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_keep_a_host_granted_when_it_is_granted_during_a_force_enable() {
    let harness = Harness::new(manifest_with(
        vec![],
        semver::VersionReq::parse("=99999.0.0").unwrap(),
    ));
    let settings = Arc::new(SlowPluginSettings::<MockPluginSettingsStorage>::default());
    let force_enable = ForceEnablePluginUseCase::new(
        harness.plugin_registry.clone(),
        harness.plugin_loader_registry.clone(),
        settings.clone(),
        harness.settings_storage.clone(),
        RegistryStorage::mirroring(harness.plugin_registry.clone()),
    );
    let grant =
        GrantPluginHostAccessUseCase::new(harness.plugin_registry.clone(), settings.clone());

    let (forced, granted) = tokio::join!(
        force_enable.execute(PluginId::from_static("test-plugin")),
        async {
            settings.read_started.notified().await;
            grant
                .execute(
                    PluginId::from_static("test-plugin"),
                    "https://example.com/pack.toml".into(),
                    false,
                )
                .await
        }
    );

    forced.unwrap();
    granted.unwrap();
    let saved = settings
        .inner
        .get(&PluginId::from_static("test-plugin"))
        .await
        .unwrap()
        .unwrap();
    assert_eq!(saved.allowed_hosts, ["example.com"]);
    assert_eq!(
        saved.force_enabled_at_api_version,
        Some(PLUGIN_API_VERSION.to_string())
    );
}
