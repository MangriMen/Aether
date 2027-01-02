//! What the tests of plugins share.

use std::{
    collections::{BTreeSet, HashMap},
    path::PathBuf,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicUsize, Ordering},
    },
    time::Duration,
};

use aether_core_plugin_api::v0::{OptionalPackFileDto, OptionalPackFilesDto};
use async_trait::async_trait;
use tokio::sync::Notify;

use crate::features::{
    events::test_support::NoOpEmitter,
    instance::{CapabilityId, CapabilityMetadata, PackReport, PluginId, UpdaterCapabilityMetadata},
    plugins::{
        ApiConfig, ConfirmedPluginUpdate, DeliveredPlugin, ExtractedPlugin, LoadConfig, Plugin,
        PluginConsent, PluginConsentRecords, PluginConsentStorage, PluginConsents, PluginError,
        PluginHandle, PluginInstallRecords, PluginInstallStorage, PluginInstalls, PluginInstance,
        PluginInternalEvent, PluginLoader, PluginManifest, PluginMetadata, PluginRegistry,
        PluginSettings, PluginSettingsStorage, PluginState, PluginStorage, PluginSyncService,
        PluginUpdatePreview, PluginUpdaterCapability, ReplacementReader, RuntimeConfig,
        WritableFolderStorage, WritableFolders,
        infra::{
            FsPluginSettingsStorage, FsPluginSourceStorage, FsPluginStorage,
            FsPluginVerificationStorage, PluginUpdaterProxy,
        },
    },
    settings::{LocationInfo, Settings, SettingsError, SettingsStorage},
};
use crate::shared::update_action::UpdateAction;

/// Counts the syncs, and fails them when the flag is set.
#[derive(Default)]
pub(crate) struct CountingSync(pub(crate) AtomicUsize, pub(crate) AtomicBool);

#[async_trait]
impl PluginSyncService for CountingSync {
    async fn execute(&self) -> Result<(), PluginError> {
        self.0.fetch_add(1, Ordering::SeqCst);
        if self.1.load(Ordering::SeqCst) {
            return Err(PluginError::Storage(
                std::io::Error::other("sync failed").into(),
            ));
        }
        Ok(())
    }
}

/// A reader of what an install would replace, over the plugin files under `location_info`.
pub(crate) fn replacement_reader(
    registry: Arc<PluginRegistry>,
    location_info: Arc<LocationInfo>,
    app_settings: Arc<dyn SettingsStorage>,
    consents: Arc<PluginConsents>,
) -> ReplacementReader {
    ReplacementReader::new(
        registry,
        Arc::new(FsPluginStorage::new(
            location_info.clone(),
            Arc::new(FsPluginVerificationStorage::new(location_info.clone())),
            None,
        )),
        Arc::new(FsPluginSourceStorage::new(location_info.clone())),
        Arc::new(FsPluginSettingsStorage::new(location_info.clone())),
        consents,
        app_settings,
        location_info,
    )
}

struct InertPlugin(PluginId);

impl PluginInstance for InertPlugin {
    fn get_id(&self) -> PluginId {
        self.0.clone()
    }
    fn supports(&self, _: &str) -> bool {
        false
    }
    fn call_bytes<'b>(&'b mut self, _: &str, _: &[u8]) -> Result<&'b [u8], PluginError> {
        Ok(&[])
    }
    fn handle_event(&mut self, _: &PluginInternalEvent) -> Result<PackReport, PluginError> {
        Ok(PackReport::default())
    }
}

struct CallingPlugin<F>(PluginId, F);

impl<F: FnMut() + Send + Sync> PluginInstance for CallingPlugin<F> {
    fn get_id(&self) -> PluginId {
        self.0.clone()
    }
    fn supports(&self, _: &str) -> bool {
        true
    }
    fn call_bytes<'b>(&'b mut self, _: &str, _: &[u8]) -> Result<&'b [u8], PluginError> {
        (self.1)();
        Ok(&[])
    }
    fn handle_event(&mut self, _: &PluginInternalEvent) -> Result<PackReport, PluginError> {
        (self.1)();
        Ok(PackReport::default())
    }
}

/// A plugin that runs `call` whenever it is called, on the thread a host function would run on.
pub(crate) fn calling_plugin(
    id: &PluginId,
    call: impl FnMut() + Send + Sync + 'static,
) -> PluginHandle {
    PluginHandle::new(CallingPlugin(id.clone(), call))
}

/// The calls a plugin got: the function and its input.
pub(crate) type RecordedCalls = Arc<Mutex<Vec<(String, Vec<u8>)>>>;

struct AnsweringPlugin {
    id: PluginId,
    answer: Vec<u8>,
    calls: RecordedCalls,
}

impl PluginInstance for AnsweringPlugin {
    fn get_id(&self) -> PluginId {
        self.id.clone()
    }
    fn supports(&self, _: &str) -> bool {
        true
    }
    fn call_bytes<'b>(&'b mut self, name: &str, args: &[u8]) -> Result<&'b [u8], PluginError> {
        self.calls
            .lock()
            .unwrap()
            .push((name.to_owned(), args.to_vec()));
        Ok(&self.answer)
    }
    fn handle_event(&mut self, _: &PluginInternalEvent) -> Result<PackReport, PluginError> {
        Ok(PackReport::default())
    }
}

/// A plugin that answers every call with `answer`, and what it was called with.
pub(crate) fn answering_plugin(id: &PluginId, answer: Vec<u8>) -> (PluginHandle, RecordedCalls) {
    let calls = RecordedCalls::default();
    let plugin = PluginHandle::new(AnsweringPlugin {
        id: id.clone(),
        answer,
        calls: calls.clone(),
    });
    (plugin, calls)
}

/// What a plugin answers about a pack with the optional file `map`.
pub(crate) fn one_optional_file() -> OptionalPackFilesDto {
    OptionalPackFilesDto {
        game: None,
        files: vec![OptionalPackFileDto {
            id: "map".to_owned(),
            name: "Map".to_owned(),
            description: None,
            default_enabled: true,
            selected: None,
            is_new: true,
        }],
    }
}

/// A registry with `plugin` alone, loaded.
pub(crate) fn registry_of(plugin: PluginHandle) -> Arc<PluginRegistry> {
    let id = plugin.id().clone();
    let manifest = PluginManifest {
        metadata: PluginMetadata {
            id: id.clone(),
            name: "Packwiz".into(),
            version: semver::Version::new(0, 1, 0),
            description: None,
            authors: vec![],
            license: None,
        },
        runtime: RuntimeConfig {
            allowed_hosts: vec![],
            allowed_paths: vec![],
            permissions: vec![],
        },
        load: LoadConfig::Extism {
            file: "plugin.wasm".try_into().unwrap(),
            memory_limit: None,
        },
        api: ApiConfig {
            version: semver::VersionReq::STAR,
            host_functions: Some(vec![]),
        },
    };
    let registry = PluginRegistry::new(Arc::new(NoOpEmitter));
    registry.insert(
        id,
        Plugin {
            manifest,
            capabilities: None,
            hash: "hash".into(),
            verified: false,
            state: PluginState::Loaded(plugin),
        },
    );
    Arc::new(registry)
}

/// The updater `plugin` offers, by its export `update`.
pub(crate) fn updater_of(plugin: PluginHandle) -> PluginUpdaterProxy {
    PluginUpdaterProxy::new(
        plugin,
        PluginUpdaterCapability {
            metadata: UpdaterCapabilityMetadata {
                base: CapabilityMetadata {
                    id: CapabilityId::from_static("packwiz"),
                    name: "Packwiz".into(),
                    description: None,
                    icon: None,
                },
            },
            handler: "update".into(),
            list_optional_files: Some("list_optional_files".into()),
        },
    )
}

/// Loads every plugin, as one that does nothing, and offers it these host functions.
pub(crate) struct InertLoader(pub(crate) &'static [&'static str]);

#[async_trait]
impl PluginLoader for InertLoader {
    async fn load(
        &self,
        manifest: &PluginManifest,
        _: Option<&PluginSettings>,
    ) -> Result<PluginHandle, PluginError> {
        Ok(PluginHandle::new(InertPlugin(manifest.metadata.id.clone())))
    }
    async fn unload(&self, _: PluginHandle) -> Result<(), PluginError> {
        Ok(())
    }
    fn host_functions(&self) -> Vec<&'static str> {
        self.0.to_vec()
    }
}

/// The user agrees to the update as `preview` shows it.
pub(crate) fn confirming(preview: PluginUpdatePreview) -> ConfirmedPluginUpdate {
    ConfirmedPluginUpdate {
        source_type: preview.source.source_type,
        identifier: preview.source.identifier,
        repository_id: preview.source.repository_id,
        tag: preview.release.tag,
        archive_sha256: preview.release.archive_sha256,
        token: preview.token,
    }
}

/// What the user agreed to, held in memory.
#[derive(Default)]
pub(crate) struct MemoryConsentStorage(pub(crate) Mutex<Option<PluginConsentRecords>>);

#[async_trait]
impl PluginConsentStorage for MemoryConsentStorage {
    async fn load(&self) -> Result<Option<PluginConsentRecords>, PluginError> {
        Ok(self.0.lock().unwrap().clone())
    }

    async fn save(&self, records: &PluginConsentRecords) -> Result<(), PluginError> {
        *self.0.lock().unwrap() = Some(records.clone());
        Ok(())
    }
}

/// What the launcher installed, held in memory.
#[derive(Default)]
pub(crate) struct MemoryInstallStorage(pub(crate) Mutex<PluginInstallRecords>);

#[async_trait]
impl PluginInstallStorage for MemoryInstallStorage {
    async fn load(&self) -> Result<PluginInstallRecords, PluginError> {
        Ok(self.0.lock().unwrap().clone())
    }

    async fn save(&self, records: &PluginInstallRecords) -> Result<(), PluginError> {
        records.clone_into(&mut self.0.lock().unwrap());
        Ok(())
    }
}

/// The folders plugins could write to, held in memory.
#[derive(Default)]
pub(crate) struct MemoryWritableFolders(pub(crate) Mutex<Option<BTreeSet<PathBuf>>>);

#[async_trait]
impl WritableFolderStorage for MemoryWritableFolders {
    async fn load(&self) -> Result<Option<BTreeSet<PathBuf>>, PluginError> {
        Ok(self.0.lock().unwrap().clone())
    }

    async fn save(&self, folders: &BTreeSet<PathBuf>) -> Result<(), PluginError> {
        *self.0.lock().unwrap() = Some(folders.clone());
        Ok(())
    }
}

/// What a launcher that remembers no such folder yet knows from the settings.
pub(crate) fn writable_by_settings(
    registry: &Arc<PluginRegistry>,
    settings: Arc<dyn PluginSettingsStorage>,
    location_info: &Arc<LocationInfo>,
) -> Arc<WritableFolders> {
    Arc::new(WritableFolders::new(
        Arc::clone(registry),
        settings,
        Arc::new(MemoryWritableFolders::default()),
        Arc::clone(location_info),
    ))
}

/// The installs of a launcher that remembers none yet.
pub(crate) fn no_installs(location_info: &Arc<LocationInfo>) -> Arc<PluginInstalls> {
    installs_in(Arc::new(MemoryInstallStorage::default()), location_info)
}

pub(crate) fn installs_in(
    storage: Arc<dyn PluginInstallStorage>,
    location_info: &Arc<LocationInfo>,
) -> Arc<PluginInstalls> {
    Arc::new(PluginInstalls::new(
        storage,
        Arc::new(FsPluginStorage::new(
            Arc::clone(location_info),
            Arc::new(FsPluginVerificationStorage::new(Arc::clone(location_info))),
            None,
        )),
        Arc::new(FsPluginSourceStorage::new(Arc::clone(location_info))),
    ))
}

/// Settings no plugin has.
pub(crate) struct NoPluginSettings;

#[async_trait]
impl PluginSettingsStorage for NoPluginSettings {
    async fn get(&self, _: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        Ok(None)
    }

    async fn upsert(&self, _: &PluginId, _: &PluginSettings) -> Result<(), PluginError> {
        Ok(())
    }
}

/// The consents of a user who agreed to all the plugins of `registry` may do when one is first
/// checked, for tests of something else. The plugins' own settings give no access here.
pub(crate) fn consents_trusting(registry: &Arc<PluginRegistry>) -> Arc<PluginConsents> {
    consents_trusting_with(registry, Arc::new(NoPluginSettings))
}

/// [`consents_trusting`], of a user who agreed to the access `plugin_settings` give as well.
pub(crate) fn consents_trusting_with(
    registry: &Arc<PluginRegistry>,
    plugin_settings: Arc<dyn PluginSettingsStorage>,
) -> Arc<PluginConsents> {
    // As at the first launch that remembers: what was enabled until then is agreed to.
    let settings = MemorySettings::default();
    for plugin_id in registry.get_ids() {
        settings.enable(&plugin_id);
    }

    consents_over(
        MemoryConsentStorage::default(),
        registry,
        plugin_settings,
        settings,
    )
}

/// The consents of a user who agreed to nothing.
pub(crate) fn consents_trusting_none() -> Arc<PluginConsents> {
    consents_remembering(PluginConsentRecords::default())
}

/// The consents of a user who gave the plugin access to `hosts` in its settings.
pub(crate) fn consents_giving(plugin_id: PluginId, hosts: &[&str]) -> Arc<PluginConsents> {
    let consent = PluginConsent {
        host_functions: vec![],
        allowed_hosts: vec![],
        capabilities: None,
        access: PluginSettings {
            allowed_hosts: hosts.iter().map(|&host| host.to_owned()).collect(),
            ..PluginSettings::default()
        },
    };
    consents_remembering(HashMap::from([(plugin_id, consent)]))
}

fn consents_remembering(records: PluginConsentRecords) -> Arc<PluginConsents> {
    consents_over(
        MemoryConsentStorage(Mutex::new(Some(records))),
        &Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter))),
        Arc::new(NoPluginSettings),
        MemorySettings::default(),
    )
}

fn consents_over(
    consents: MemoryConsentStorage,
    registry: &Arc<PluginRegistry>,
    plugin_settings: Arc<dyn PluginSettingsStorage>,
    settings: MemorySettings,
) -> Arc<PluginConsents> {
    Arc::new(PluginConsents::new(
        Arc::new(consents),
        RegistryStorage::mirroring(Arc::clone(registry)),
        plugin_settings,
        Arc::new(settings),
    ))
}

/// The launcher's settings, held in memory.
#[derive(Default)]
pub(crate) struct MemorySettings(pub(crate) Mutex<Settings>);

impl MemorySettings {
    pub(crate) fn is_enabled(&self, plugin_id: &str) -> bool {
        self.0.lock().unwrap().enabled_plugins().contains(plugin_id)
    }

    pub(crate) fn enable(&self, plugin_id: &PluginId) {
        self.0.lock().unwrap().enable_plugin(plugin_id);
    }
}

#[async_trait]
impl SettingsStorage for MemorySettings {
    async fn get(&self) -> Result<Settings, SettingsError> {
        Ok(self.0.lock().unwrap().clone())
    }

    async fn upsert(&self, settings: Settings) -> Result<Settings, SettingsError> {
        *self.0.lock().unwrap() = settings.clone();
        Ok(settings)
    }

    async fn update_mut(
        &self,
        f: Box<dyn for<'a> FnOnce(&'a mut Settings) -> UpdateAction<()> + Send>,
    ) -> Result<Settings, SettingsError> {
        let mut settings = self.0.lock().unwrap();
        f(&mut settings);
        Ok(settings.clone())
    }
}

/// Plugin files that hold what the registry does, until a test puts another build on disk.
pub(crate) struct RegistryStorage {
    registry: Arc<PluginRegistry>,
    pub(crate) on_disk: Mutex<Option<Plugin>>,
}

impl RegistryStorage {
    pub(crate) fn mirroring(registry: Arc<PluginRegistry>) -> Arc<Self> {
        Arc::new(Self {
            registry,
            on_disk: Mutex::default(),
        })
    }
}

#[async_trait]
impl PluginStorage for RegistryStorage {
    async fn get(&self, plugin_id: &PluginId) -> Result<Plugin, PluginError> {
        if let Some(plugin) = self.on_disk.lock().unwrap().clone() {
            return Ok(plugin);
        }
        Ok(self.registry.get(plugin_id)?.clone())
    }

    async fn contains(&self, _: &PluginId) -> Result<bool, PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn is_gone(&self, _: &PluginId) -> Result<bool, PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn add(&self, _: ExtractedPlugin) -> Result<(), PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn list(&self) -> Result<HashMap<PluginId, Plugin>, PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn remove(&self, _: &PluginId) -> Result<(), PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn replace(&self, _: ExtractedPlugin) -> Result<(), PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn restore_replaced(&self, _: &PluginId) -> Result<(), PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn discard_replaced(&self, _: &PluginId) -> Result<(), PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn fingerprint(&self, _: &PluginId) -> Result<Option<String>, PluginError> {
        unimplemented!("enabling only reads")
    }
    async fn read_extracted(&self, _: &ExtractedPlugin) -> Result<DeliveredPlugin, PluginError> {
        unimplemented!("enabling only reads")
    }
}

/// Hands out what it holds, then takes its time before returning it: two changes that were not
/// made one after the other both read the settings before either saves.
#[derive(Default)]
pub(crate) struct SlowPluginSettings<S> {
    pub(crate) inner: Arc<S>,
    /// Notified when a read has started, so a test can start its second change in the middle of it.
    pub(crate) read_started: Notify,
}

impl<S> SlowPluginSettings<S> {
    pub(crate) fn new(inner: Arc<S>) -> Self {
        Self {
            inner,
            read_started: Notify::new(),
        }
    }
}

#[async_trait]
impl<S: PluginSettingsStorage> PluginSettingsStorage for SlowPluginSettings<S> {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        self.read_started.notify_one();
        let settings = self.inner.get(plugin_id).await;
        tokio::time::sleep(Duration::from_millis(50)).await;
        settings
    }

    async fn upsert(
        &self,
        plugin_id: &PluginId,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        self.inner.upsert(plugin_id, settings).await
    }
}
