//! Syncing the registry with the plugins on disk while some are enabled.

use std::{
    collections::HashMap,
    sync::{Arc, atomic::Ordering},
};

use async_trait::async_trait;

use crate::features::events::{
    Event, PluginEvent,
    test_support::{ChannelEmitter, NoOpEmitter},
};
use crate::features::instance::PluginId;
use crate::features::plugins::{
    ExtractedPlugin, Plugin, PluginError, PluginLoadFailure, PluginState, PluginStateReason,
    PluginStorage, PluginSyncService, SyncPluginsUseCase,
};
use crate::shared::io::domain::IoError;

use super::common::*;

/// The plugins found on disk, as the sync lists them; `None` is a disk that cannot be listed.
struct OnDisk(Option<HashMap<PluginId, Plugin>>);

#[async_trait]
impl PluginStorage for OnDisk {
    async fn contains(&self, _: &PluginId) -> Result<bool, PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn add(&self, _: ExtractedPlugin) -> Result<(), PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn list(&self) -> Result<HashMap<PluginId, Plugin>, PluginError> {
        self.0
            .clone()
            .ok_or_else(|| PluginError::Storage(IoError::DeserializationError("unreadable".into())))
    }
    async fn get(&self, _: &PluginId) -> Result<Plugin, PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn remove(&self, _: &PluginId) -> Result<(), PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn replace(&self, _: ExtractedPlugin) -> Result<(), PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn restore_replaced(&self, _: &PluginId) -> Result<(), PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn discard_replaced(&self, _: &PluginId) -> Result<(), PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn wasm_sha256(&self, _: &PluginId) -> Result<String, PluginError> {
        unimplemented!("the sync only lists")
    }
}

impl Harness {
    /// A sync that finds `on_disk`.
    fn sync(&self, on_disk: HashMap<PluginId, Plugin>) -> SyncPluginsUseCase {
        SyncPluginsUseCase::new(
            Arc::new(OnDisk(Some(on_disk))),
            Arc::clone(&self.plugins),
            Arc::new(self.disable()),
            Arc::new(self.enable()),
            self.settings.clone(),
            Arc::new(NoOpEmitter),
        )
    }

    /// The plugin as it is registered, with another build behind it.
    fn rebuilt(&self) -> HashMap<PluginId, Plugin> {
        let mut plugin = self.plugins.get(&plugin_id()).unwrap().clone();
        plugin.hash = "another build".into();
        plugin.state = PluginState::NotLoaded;
        HashMap::from([(plugin_id(), plugin)])
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_run_the_new_build_and_keep_the_plugin_enabled_when_its_files_changed() {
    let harness = Harness::enabled().await;

    harness.sync(harness.rebuilt()).execute().await.unwrap();

    assert_eq!(
        harness.plugins.get(&plugin_id()).unwrap().hash,
        "another build"
    );
    assert!(matches!(harness.state(), PluginState::Loaded(_)));
    assert!(
        harness.is_enabled(),
        "an update must not disable the plugin"
    );
    assert_eq!(harness.loader.unloads.load(Ordering::SeqCst), 1);
    assert_eq!(
        harness.loader.loads.load(Ordering::SeqCst),
        2,
        "the first enable of the harness and the new build"
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_leave_the_plugin_disabled_when_a_disabled_plugin_changed() {
    let harness = Harness::enabled().await;
    harness.disable().execute(plugin_id()).await.unwrap();

    harness.sync(harness.rebuilt()).execute().await.unwrap();

    assert_eq!(
        harness.plugins.get(&plugin_id()).unwrap().hash,
        "another build"
    );
    assert!(matches!(harness.state(), PluginState::NotLoaded));
    assert!(!harness.is_enabled());
    assert_eq!(harness.loader.loads.load(Ordering::SeqCst), 1);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_forget_the_plugin_as_enabled_when_its_files_are_gone() {
    let harness = Harness::enabled().await;

    harness.sync(HashMap::new()).execute().await.unwrap();

    assert!(harness.plugins.get(&plugin_id()).is_err());
    assert!(!harness.is_enabled());
}

/// A plugin that failed may just be unreadable at this moment.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_keep_a_failed_plugin_enabled_when_its_files_are_not_found() {
    let harness = Harness::enabled().await;
    let mut plugin = harness.plugins.get(&plugin_id()).unwrap().clone();
    plugin.state = PluginState::Failed(PluginStateReason::LoadFailed {
        reason: PluginLoadFailure::Other("unreadable".into()),
    });
    harness.plugins.insert(plugin_id(), plugin);

    harness.sync(HashMap::new()).execute().await.unwrap();

    assert!(harness.plugins.get(&plugin_id()).is_err());
    assert!(harness.is_enabled());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_announce_the_sync_even_when_it_failed() {
    let harness = Harness::enabled().await;
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let sync = SyncPluginsUseCase::new(
        Arc::new(OnDisk(None)),
        Arc::clone(&harness.plugins),
        Arc::new(harness.disable()),
        Arc::new(harness.enable()),
        harness.settings.clone(),
        Arc::new(ChannelEmitter(tx)),
    );

    assert!(sync.execute().await.is_err());

    assert!(matches!(
        rx.try_recv(),
        Ok(Event::Plugin(PluginEvent::Sync))
    ));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_take_up_a_change_when_only_the_capabilities_differ() {
    let harness = Harness::enabled().await;
    let mut plugin = harness.plugins.get(&plugin_id()).unwrap().clone();
    plugin.capabilities = None;
    plugin.state = PluginState::NotLoaded;

    harness
        .sync(HashMap::from([(plugin_id(), plugin)]))
        .execute()
        .await
        .unwrap();

    assert!(
        harness
            .plugins
            .get(&plugin_id())
            .unwrap()
            .capabilities
            .is_none()
    );
}
