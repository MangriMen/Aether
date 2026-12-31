//! Syncing the registry with the plugins on disk while some are enabled.

use std::{
    collections::HashMap,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    time::Duration,
};

use async_trait::async_trait;
use tokio::sync::Semaphore;

use crate::features::events::{
    Event, PluginEvent,
    test_support::{ChannelEmitter, NoOpEmitter},
};
use crate::features::instance::PluginId;
use crate::features::plugins::test_support::consents_trusting_none;
use crate::features::plugins::{
    DeliveredPlugin, ExtractedPlugin, Plugin, PluginError, PluginLoadFailure, PluginState,
    PluginStateReason, PluginStorage, PluginSyncService, SyncPluginsUseCase,
};
use crate::shared::io::domain::IoError;

use super::common::*;

/// The plugins found on disk, as the sync lists them.
struct OnDisk {
    /// `None` is a disk that cannot be listed.
    listed: Option<HashMap<PluginId, Plugin>>,
    /// Whether a plugin that is not listed has been deleted, or only cannot be read; `None`
    /// when that cannot be told.
    unlisted_is_gone: Option<bool>,
    lists: AtomicUsize,
    /// Holds up every listing until it gets a permit.
    listing: Option<Arc<Semaphore>>,
}

impl OnDisk {
    fn holding(plugins: HashMap<PluginId, Plugin>) -> Self {
        Self {
            listed: Some(plugins),
            unlisted_is_gone: Some(true),
            lists: AtomicUsize::new(0),
            listing: None,
        }
    }
}

#[async_trait]
impl PluginStorage for OnDisk {
    async fn contains(&self, _: &PluginId) -> Result<bool, PluginError> {
        unimplemented!("the sync does not ask")
    }
    async fn is_gone(&self, _: &PluginId) -> Result<bool, PluginError> {
        self.unlisted_is_gone
            .ok_or_else(|| PluginError::Storage(IoError::DeserializationError("unreadable".into())))
    }
    async fn add(&self, _: ExtractedPlugin) -> Result<(), PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn list(&self) -> Result<HashMap<PluginId, Plugin>, PluginError> {
        self.lists.fetch_add(1, Ordering::SeqCst);
        if let Some(listing) = &self.listing {
            listing.acquire().await.unwrap().forget();
        }
        self.listed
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
    async fn fingerprint(&self, _: &PluginId) -> Result<Option<String>, PluginError> {
        unimplemented!("the sync only lists")
    }
    async fn read_extracted(&self, _: &ExtractedPlugin) -> Result<DeliveredPlugin, PluginError> {
        unimplemented!("the sync only lists")
    }
}

impl Harness {
    /// A sync that finds `on_disk`.
    fn sync(&self, on_disk: HashMap<PluginId, Plugin>) -> SyncPluginsUseCase {
        self.sync_over(Arc::new(OnDisk::holding(on_disk)))
    }

    fn sync_over(&self, storage: Arc<OnDisk>) -> SyncPluginsUseCase {
        SyncPluginsUseCase::new(
            storage,
            Arc::clone(&self.plugins),
            Arc::new(self.disable()),
            Arc::new(self.enable()),
            self.settings.clone(),
            Arc::new(NoOpEmitter),
            consents_trusting_none(),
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

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_keep_running_a_plugin_that_is_still_installed_but_cannot_be_read() {
    let harness = Harness::enabled().await;
    let storage = Arc::new(OnDisk {
        unlisted_is_gone: Some(false),
        ..OnDisk::holding(HashMap::new())
    });

    harness.sync_over(storage).execute().await.unwrap();

    assert!(matches!(harness.state(), PluginState::Loaded(_)));
    assert!(harness.is_enabled());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_forget_a_failed_plugin_as_enabled_when_its_files_are_gone() {
    let harness = Harness::enabled().await;
    let mut plugin = harness.plugins.get(&plugin_id()).unwrap().clone();
    plugin.state = PluginState::Failed(PluginStateReason::LoadFailed {
        reason: PluginLoadFailure::Other("broken".into()),
    });
    harness.plugins.insert(plugin_id(), plugin);

    harness.sync(HashMap::new()).execute().await.unwrap();

    assert!(harness.plugins.get(&plugin_id()).is_err());
    assert!(!harness.is_enabled());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_take_up_the_other_plugins_when_one_is_busy() {
    let harness = Harness::enabled().await;
    let call = harness.start_long_call(&harness.handle()).await;
    let mut on_disk = harness.rebuilt();
    let other = PluginId::from_static("other");
    let mut newcomer = on_disk[&plugin_id()].clone();
    newcomer.manifest.metadata.id = other.clone();
    on_disk.insert(other.clone(), newcomer);

    let result = harness.sync(on_disk).execute().await;

    assert!(matches!(result, Err(PluginError::Busy { .. })));
    assert!(harness.plugins.get(&other).is_ok());
    assert_eq!(harness.plugins.get(&plugin_id()).unwrap().hash, "hash");
    assert!(matches!(harness.state(), PluginState::Loaded(_)));
    harness.let_go();
    call.await.unwrap().unwrap();
}

/// A deleted plugin is dealt with before the new ones.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_take_up_the_new_plugins_when_a_deleted_one_cannot_be_stopped() {
    let harness = Harness::enabled().await;
    let call = harness.start_long_call(&harness.handle()).await;
    let other = PluginId::from_static("other");
    let mut newcomer = harness.rebuilt().remove(&plugin_id()).unwrap();
    newcomer.manifest.metadata.id = other.clone();

    let result = harness
        .sync(HashMap::from([(other.clone(), newcomer)]))
        .execute()
        .await;

    assert!(matches!(result, Err(PluginError::Busy { .. })));
    assert!(harness.plugins.get(&other).is_ok());
    assert!(matches!(harness.state(), PluginState::Loaded(_)));
    harness.let_go();
    call.await.unwrap().unwrap();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_keep_a_plugin_when_its_files_cannot_be_checked() {
    let harness = Harness::enabled().await;
    let storage = Arc::new(OnDisk {
        unlisted_is_gone: None,
        ..OnDisk::holding(HashMap::new())
    });

    harness.sync_over(storage).execute().await.unwrap();

    assert!(matches!(harness.state(), PluginState::Loaded(_)));
    assert!(harness.is_enabled());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_not_put_a_plugin_in_place_of_a_running_one() {
    let harness = Harness::enabled().await;
    let rebuilt = harness.rebuilt().remove(&plugin_id()).unwrap();

    assert!(!harness.plugins.insert_if_idle(plugin_id(), rebuilt));

    assert!(matches!(harness.state(), PluginState::Loaded(_)));
}

/// An enable may wait minutes for the user, and every install ends with a sync.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_not_make_another_sync_wait_for_a_plugin_being_enabled_again() {
    let harness = Harness::enabled().await;
    // One use case for both, as in the launcher: the lock is its own.
    let sync = Arc::new(harness.sync(harness.rebuilt()));
    harness.loader.hold_loads.store(true, Ordering::SeqCst);
    let first = tokio::spawn({
        let sync = Arc::clone(&sync);
        async move { sync.execute().await }
    });
    harness.loader.load_started.notified().await;

    tokio::time::timeout(PATIENCE, sync.execute())
        .await
        .expect("the second sync waits for the load")
        .unwrap();

    harness.loader.load_released.notify_one();
    first.await.unwrap().unwrap();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_read_the_disk_only_once_the_sync_before_it_is_through() {
    let harness = Harness::enabled().await;
    let listing = Arc::new(Semaphore::new(0));
    let storage = Arc::new(OnDisk {
        listing: Some(Arc::clone(&listing)),
        ..OnDisk::holding(harness.rebuilt())
    });
    let sync = Arc::new(harness.sync_over(Arc::clone(&storage)));
    let start = || {
        let sync = Arc::clone(&sync);
        tokio::spawn(async move { sync.execute().await })
    };

    let (first, second) = (start(), start());
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert_eq!(storage.lists.load(Ordering::SeqCst), 1);

    listing.add_permits(2);
    first.await.unwrap().unwrap();
    second.await.unwrap().unwrap();
    assert_eq!(storage.lists.load(Ordering::SeqCst), 2);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_drop_the_registrations_of_a_plugin_being_removed() {
    let harness = Harness::enabled().await;
    harness.disable().execute(plugin_id()).await.unwrap();
    assert!(harness.importer().await.is_some(), "not yet told");
    harness.plugins.begin_removing(&plugin_id()).await.unwrap();

    harness.sync_registries().await;

    assert!(harness.importer().await.is_none());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_announce_the_sync_even_when_it_failed() {
    let harness = Harness::enabled().await;
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let sync = SyncPluginsUseCase::new(
        Arc::new(OnDisk {
            listed: None,
            ..OnDisk::holding(HashMap::new())
        }),
        Arc::clone(&harness.plugins),
        Arc::new(harness.disable()),
        Arc::new(harness.enable()),
        harness.settings.clone(),
        Arc::new(ChannelEmitter(tx)),
        consents_trusting_none(),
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
