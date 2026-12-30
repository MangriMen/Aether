//! Enabling and disabling a plugin at the same time.

use std::sync::{Arc, atomic::Ordering};

use crate::features::events::PluginEvent;
use crate::features::instance::{CapabilityId, PluginId};
use crate::features::plugins::test_support::SlowPluginSettings;
use crate::features::plugins::{
    EnablePluginUseCase, PluginError, PluginLoadFailure, PluginLoaderRegistry,
    PluginSettingsStorage, PluginState, PluginStateReason,
};
use crate::shared::capability::CapabilityRegistry;

use super::common::*;

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_build_one_instance_when_the_plugin_is_enabled_twice_at_once() {
    let harness = Arc::new(Harness::enabled().await);
    harness.disable().execute(plugin_id()).await.unwrap();
    harness.loader.hold_loads.store(true, Ordering::SeqCst);

    let first = tokio::spawn({
        let harness = Arc::clone(&harness);
        async move { harness.enable().execute(plugin_id()).await }
    });
    harness.loader.load_started.notified().await;
    let second = harness.enable().execute(plugin_id()).await;
    let forced = harness.force_enable().execute(plugin_id()).await;

    assert!(
        matches!(second, Err(PluginError::LoadingInProgress { .. })),
        "{second:?}"
    );
    assert!(
        matches!(forced, Err(PluginError::LoadingInProgress { .. })),
        "{forced:?}"
    );
    harness.loader.load_released.notify_one();
    first.await.unwrap().unwrap();
    assert_eq!(
        harness.loader.loads.load(Ordering::SeqCst),
        2,
        "the first enable of the harness and one of these"
    );
    assert!(noop(&harness.handle()).await.is_ok());
}

/// Each enable reads the settings, slowly, after it has looked at the state: both look before
/// either loads, so the state has to be claimed by the look itself.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_build_one_instance_when_two_enables_check_the_state_at_once() {
    let harness = Harness::enabled().await;
    harness.disable().execute(plugin_id()).await.unwrap();
    let settings = Arc::new(SlowPluginSettings::<MemoryPluginSettings>::default());
    let enable = || {
        EnablePluginUseCase::new(
            Arc::clone(&harness.plugins),
            Arc::clone(&harness.loaders),
            Arc::clone(&settings) as Arc<dyn PluginSettingsStorage>,
            harness.settings.clone(),
            RegistryStorage::mirroring(Arc::clone(&harness.plugins)),
            consents_trusting(&harness.plugins),
        )
    };
    let (first, second) = (enable(), enable());

    let (first, second) = tokio::join!(first.execute(plugin_id()), second.execute(plugin_id()));

    let refused = [&first, &second]
        .into_iter()
        .filter(|result| matches!(result, Err(PluginError::LoadingInProgress { .. })))
        .count();
    assert_eq!(refused, 1, "{first:?} {second:?}");
    assert!(first.is_ok() || second.is_ok(), "{first:?} {second:?}");
    assert_eq!(harness.loader.loads.load(Ordering::SeqCst), 2);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_refuse_a_disable_when_the_plugin_is_being_restarted() {
    let harness = Arc::new(Harness::enabled().await);
    harness.loader.hold_loads.store(true, Ordering::SeqCst);
    let restart = tokio::spawn({
        let harness = Arc::clone(&harness);
        async move { harness.reload().execute(plugin_id()).await }
    });
    harness.loader.load_started.notified().await;

    let refused = harness.disable().execute(plugin_id()).await;

    assert!(
        matches!(refused, Err(PluginError::LoadingInProgress { .. })),
        "{refused:?}"
    );
    harness.loader.load_released.notify_one();
    restart.await.unwrap().unwrap();
    assert!(harness.is_enabled());

    // Once the restart is over, the disable goes through and nothing brings the plugin back.
    harness.disable().execute(plugin_id()).await.unwrap();
    assert!(!harness.is_enabled());
    assert!(matches!(harness.state(), PluginState::NotLoaded));
}

/// A restart takes the instance before loading the next one: a disable then must not report
/// success while the restart goes on to start the plugin again.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_refuse_a_disable_when_a_restart_has_taken_the_instance() {
    let harness = Harness::enabled().await;
    harness
        .plugins
        .upsert_with(&plugin_id(), |plugin| {
            plugin.state = PluginState::Unloading;
            Ok(())
        })
        .await
        .unwrap();

    let refused = harness.disable().execute(plugin_id()).await;

    assert!(
        matches!(refused, Err(PluginError::UnloadingInProgress { .. })),
        "{refused:?}"
    );
    assert!(harness.is_enabled());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_leave_the_plugin_as_it_was_when_enabling_fails_before_the_load() {
    let harness = Harness::enabled().await;
    harness.disable().execute(plugin_id()).await.unwrap();
    harness
        .plugins
        .upsert_with(&plugin_id(), |plugin| {
            plugin.state = PluginState::Failed(PluginStateReason::LoadFailed {
                reason: PluginLoadFailure::Build("the wasm does not compile".into()),
            });
            Ok(())
        })
        .await
        .unwrap();
    let no_loaders = EnablePluginUseCase::new(
        Arc::clone(&harness.plugins),
        Arc::new(PluginLoaderRegistry::default()),
        Arc::new(NoPluginSettings),
        harness.settings.clone(),
        RegistryStorage::mirroring(Arc::clone(&harness.plugins)),
        consents_trusting(&harness.plugins),
    );

    let result = no_loaders.execute(plugin_id()).await;

    assert!(
        matches!(result, Err(PluginError::LoaderNotFound { .. })),
        "{result:?}"
    );
    assert!(
        matches!(harness.state(), PluginState::Failed(_)),
        "not left `Loading`, which would refuse every later enable"
    );
}

/// There is nothing to stop, but the plugin must still not be started at the next launch.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_forget_a_plugin_as_enabled_when_it_is_disabled_while_not_running() {
    let harness = Harness::enabled().await;
    harness
        .plugins
        .upsert_with(&plugin_id(), |plugin| {
            plugin.state = PluginState::Failed(PluginStateReason::LoadFailed {
                reason: PluginLoadFailure::Build("the wasm does not compile".into()),
            });
            Ok(())
        })
        .await
        .unwrap();

    let result = harness.disable().execute(plugin_id()).await;

    assert!(
        matches!(result, Err(PluginError::AlreadyUnloaded { .. })),
        "{result:?}"
    );
    assert!(!harness.is_enabled());
}

/// A folder may claim the id the built-in providers are registered under.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_keep_the_built_in_registrations_when_the_reserved_id_changes() {
    let harness = Harness::enabled().await;
    let reserved = PluginId::from_static("aether");
    let built_in = CapabilityId::from_static("modrinth");
    let importer = harness.importer().await.unwrap();
    harness
        .importers
        .add(reserved.clone(), built_in.clone(), importer)
        .await
        .unwrap();

    harness
        .listener
        .on_plugin_event(PluginEvent::Edit {
            plugin_id: reserved.clone(),
        })
        .await;

    assert!(
        harness
            .importers
            .find_by_plugin_and_capability_id(&reserved, &built_in)
            .await
            .is_ok()
    );
}
