use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

use tokio::sync::Mutex;

use crate::features::{
    events::{EventEmitterExt, PluginEvent, SharedEventEmitter},
    instance::PluginId,
    plugins::{
        Plugin, PluginDisableService, PluginError, PluginRegistry, PluginStorage, PluginSyncService,
    },
    settings::SettingsStorage,
};

use super::{PluginConsents, ports::EnablePluginUseCasePort};

/// Brings the registry in line with the plugins on disk. A plugin whose files changed is
/// ended and put back as it now is; if it was enabled it is enabled again, so an update takes
/// effect without the user's choice being lost.
pub(crate) struct SyncPluginsUseCase {
    plugin_storage: Arc<dyn PluginStorage>,
    plugin_registry: Arc<PluginRegistry>,
    disable_plugin_service: Arc<dyn PluginDisableService>,
    enable_plugin_service: Arc<dyn EnablePluginUseCasePort>,
    settings_storage: Arc<dyn SettingsStorage>,
    event_emitter: SharedEventEmitter,
    consents: Arc<PluginConsents>,
    /// Held while the disk is read and the registry brought in line with it, so that of two
    /// syncs neither acts on what the other has already changed. Not held while plugins are
    /// enabled again: one may wait minutes for the user, and every install waits for a sync.
    registry_lock: Mutex<()>,
}

impl SyncPluginsUseCase {
    pub(crate) fn new(
        plugin_storage: Arc<dyn PluginStorage>,
        plugin_registry: Arc<PluginRegistry>,
        disable_plugin_service: Arc<dyn PluginDisableService>,
        enable_plugin_service: Arc<dyn EnablePluginUseCasePort>,
        settings_storage: Arc<dyn SettingsStorage>,
        event_emitter: SharedEventEmitter,
        consents: Arc<PluginConsents>,
    ) -> Self {
        Self {
            plugin_storage,
            plugin_registry,
            disable_plugin_service,
            enable_plugin_service,
            settings_storage,
            event_emitter,
            consents,
            registry_lock: Mutex::default(),
        }
    }

    /// Fills `replaced` with the changed plugins that were put back. A plugin that cannot be
    /// stopped is left as it is and does not keep the others from being taken up; the first
    /// such failure is returned.
    async fn update_registry(&self, replaced: &mut Vec<PluginId>) -> Result<(), PluginError> {
        let mut found_plugins = self.plugin_storage.list().await?;
        // A plugin being removed belongs to the remove: its directory is half deleted, and
        // adding or ending it here would undo the guard that keeps it from loading.
        let removing_plugins = self.plugin_registry.get_removing_ids();
        found_plugins.retain(|id, _| !removing_plugins.contains(id));
        let existing_plugins = &self.plugin_registry.get_ids() - &removing_plugins;
        let new_plugins = found_plugins.keys().cloned().collect::<HashSet<_>>();
        let changed_plugins =
            self.find_changed_plugins(&existing_plugins, &new_plugins, &found_plugins);

        let mut first_failure = Ok(());

        for plugin_id in existing_plugins.difference(&new_plugins) {
            first_failure = first_failure.and(self.remove_deleted_plugin(plugin_id).await);
        }

        for plugin_id in new_plugins.difference(&existing_plugins) {
            self.put_into_registry(plugin_id, &found_plugins[plugin_id]);
        }

        let held = self.plugin_registry.get_ids();
        if let Err(err) = self.consents.forget_deleted(&held).await {
            log::warn!("What was agreed to about deleted plugins is kept: {err}");
        }

        for plugin_id in &changed_plugins {
            log::debug!("Replacing changed plugin {plugin_id}");
            match self.disable_plugin_service.unload(plugin_id.clone()).await {
                Ok(())
                | Err(PluginError::NotFound { .. } | PluginError::AlreadyUnloaded { .. }) => {
                    if self.put_into_registry(plugin_id, &found_plugins[plugin_id]) {
                        replaced.push(plugin_id.clone());
                    }
                }
                // Whoever is loading it reads the files anew, and so takes up the change.
                Err(PluginError::LoadingInProgress { .. }) => {
                    log::debug!("Plugin {plugin_id} is loading and takes up the change itself");
                }
                Err(err) => {
                    log::warn!("Changed plugin {plugin_id} could not be stopped: {err}");
                    first_failure = first_failure.and(Err(err));
                }
            }
        }

        first_failure
    }

    fn put_into_registry(&self, plugin_id: &PluginId, plugin: &Plugin) -> bool {
        log::debug!("Adding plugin {plugin_id}");
        self.plugin_registry
            .insert_if_idle(plugin_id.clone(), plugin.clone())
    }

    /// Ends and forgets a plugin that is no longer listed, if it was deleted. One that merely
    /// cannot be read at this moment, or is being replaced, keeps running and stays enabled.
    async fn remove_deleted_plugin(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        match self.plugin_storage.is_gone(plugin_id).await {
            Ok(true) => {}
            Ok(false) => return Ok(()),
            Err(err) => {
                log::warn!("Plugin {plugin_id} is kept, its files could not be checked: {err}");
                return Ok(());
            }
        }

        log::debug!("Removing plugin {plugin_id}");
        match self.disable_plugin_service.execute(plugin_id.clone()).await {
            Ok(()) | Err(PluginError::NotFound { .. } | PluginError::AlreadyUnloaded { .. }) => {}
            // The next sync removes it, once the load is over.
            Err(PluginError::LoadingInProgress { .. }) => return Ok(()),
            Err(err) => {
                log::warn!("Deleted plugin {plugin_id} could not be stopped: {err}");
                return Err(err);
            }
        }
        // As a remove does: an enable that got in since the stop keeps the entry, and from
        // here on none can.
        match self.plugin_registry.begin_removing(plugin_id).await {
            Ok(_) => self.plugin_registry.remove(plugin_id),
            Err(err) => log::debug!("Plugin {plugin_id} is left to the next sync: {err}"),
        }
        Ok(())
    }

    /// A failure leaves the plugin enabled but not running, as at start-up; the state tells why.
    async fn enable_replaced_plugins(&self, replaced: &[PluginId]) {
        for plugin_id in replaced {
            // Read for each: the user may disable one while the one before it is enabled.
            let enabled = match self.settings_storage.get().await {
                Ok(settings) => settings.is_plugin_enabled(plugin_id.as_str()),
                Err(err) => {
                    log::warn!("Changed plugin {plugin_id} could not be enabled again: {err}");
                    continue;
                }
            };
            if enabled && let Err(err) = self.enable_plugin_service.execute(plugin_id.clone()).await
            {
                log::warn!("Changed plugin {plugin_id} could not be enabled again: {err}");
            }
        }
    }

    fn find_changed_plugins(
        &self,
        existing_plugins: &HashSet<PluginId>,
        new_plugins: &HashSet<PluginId>,
        found_plugins: &HashMap<PluginId, Plugin>,
    ) -> HashSet<PluginId> {
        existing_plugins
            .intersection(new_plugins)
            .filter(|&plugin| {
                let old = self.plugin_registry.get(plugin);
                let new = found_plugins.get(plugin);

                match (old, new) {
                    (Ok(old), Some(new)) => !old.is_same_build(new),
                    _ => false,
                }
            })
            .cloned()
            .collect()
    }
}

#[async_trait::async_trait]
impl PluginSyncService for SyncPluginsUseCase {
    async fn execute(&self) -> Result<(), PluginError> {
        let mut replaced = Vec::new();
        let result = {
            let _registry_lock = self.registry_lock.lock().await;
            self.update_registry(&mut replaced).await
        };
        // Also after a failure: the registry may have changed before it, and the frontend has
        // to read it again either way. Before the enabling, which may take long.
        self.event_emitter.emit_safe(PluginEvent::Sync).await;
        self.enable_replaced_plugins(&replaced).await;
        result
    }
}
