//! What the tests of plugins share.

use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicUsize, Ordering},
    },
    time::Duration,
};

use async_trait::async_trait;
use tokio::sync::Notify;

use crate::features::{
    instance::PluginId,
    plugins::{
        ExtractedPlugin, Plugin, PluginError, PluginRegistry, PluginSettings,
        PluginSettingsStorage, PluginStorage, PluginSyncService, ReplacementReader,
        infra::{
            FsPluginSettingsStorage, FsPluginSourceStorage, FsPluginStorage,
            FsPluginVerificationStorage,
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
        app_settings,
        location_info,
    )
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
    async fn wasm_sha256(&self, _: &PluginId) -> Result<String, PluginError> {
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
