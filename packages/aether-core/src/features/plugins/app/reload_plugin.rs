use std::sync::Arc;

use async_trait::async_trait;

use crate::features::{
    instance::PluginId,
    plugins::{
        PluginError, PluginHandle, PluginLoaderRegistry, PluginManifest, PluginRegistry,
        PluginSettingsStorage, PluginState, PluginStorage,
    },
    settings::SettingsStorage,
};

use super::{
    PluginConsents,
    plugin_consents::installed_plugin,
    plugin_enabler::{PluginEnabler, failure_reason},
    ports::ReloadPluginUseCasePort,
};

/// Restarts a loaded plugin with a new instance built from its current settings, which is what
/// makes changed folders take effect. Wasm memory is lost with the old instance.
///
/// The plugin stays enabled whatever happens; a failed load leaves it `Failed`. The state skips
/// `NotLoaded`, which would take its capabilities out of the registries during the restart.
pub(crate) struct ReloadPluginUseCase {
    enabler: PluginEnabler,
}

impl ReloadPluginUseCase {
    pub(crate) fn new(
        plugin_registry: Arc<PluginRegistry>,
        plugin_loader_registry: Arc<PluginLoaderRegistry>,
        plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
        settings_storage: Arc<dyn SettingsStorage>,
        plugin_storage: Arc<dyn PluginStorage>,
        consents: Arc<PluginConsents>,
    ) -> Self {
        Self {
            enabler: PluginEnabler {
                plugin_registry,
                plugin_loader_registry,
                plugin_settings_storage,
                settings_storage,
                plugin_storage,
                consents,
            },
        }
    }

    /// Refused with [`PluginError::Busy`] while any call into the plugin is under way or waiting
    /// for its turn — the plugin then goes on as it was. Never waits for a call to end. Nor is a
    /// running plugin stopped when the user has yet to agree to what the build on disk may do.
    pub(crate) async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError> {
        let manifest = self.enabler.plugin_registry.get_manifest(&plugin_id)?;
        self.refuse_unconfirmed(&plugin_id).await?;
        let handle = self
            .enabler
            .plugin_registry
            .begin_unloading(&plugin_id)
            .await?;

        if let Err(err) = self.unload(&plugin_id, &manifest, handle.clone()).await {
            if !handle.is_retired() {
                self.enabler
                    .set_state(&plugin_id, PluginState::Loaded(handle))
                    .await?;
                return Err(err);
            }
            tracing::debug!("Plugin {plugin_id} failed to unload cleanly on restart: {err}");
        }

        // Nothing else takes a plugin that is `Unloading`, so the restart still holds it here.
        self.enabler
            .set_state(&plugin_id, PluginState::Loading)
            .await?;
        let _files_lock = self.enabler.plugin_registry.lock_files(&plugin_id).await;
        let loaded = async {
            let plugin = self.enabler.refresh(&plugin_id).await?;
            self.enabler.check_may_load(&plugin, true).await?;
            self.enabler.load(&plugin_id, &plugin.manifest).await
        }
        .await;
        if let Err(err) = loaded {
            // Enabled but not running is a failure to show, whatever made the load fail; a
            // build found incompatible already says so.
            if !matches!(
                self.enabler.plugin_registry.get(&plugin_id)?.state,
                PluginState::Incompatible(_)
            ) {
                self.enabler
                    .set_state(&plugin_id, PluginState::Failed(failure_reason(&err)))
                    .await?;
            }
            return Err(err);
        }

        Ok(())
    }

    /// Only this refusal comes before the stop; the load checks everything again and reports
    /// whatever else is wrong.
    async fn refuse_unconfirmed(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        // One being loaded holds its files, maybe for minutes; it is refused without a wait.
        if !matches!(
            self.enabler.plugin_registry.get(plugin_id)?.state,
            PluginState::Loaded(_)
        ) {
            return Ok(());
        }

        let _files_lock = self.enabler.plugin_registry.lock_files(plugin_id).await;
        let checked = async {
            let on_disk = installed_plugin(self.enabler.plugin_storage.as_ref(), plugin_id).await?;
            self.enabler.check_consent(&on_disk).await
        }
        .await;

        match checked {
            Err(err @ PluginError::PermissionsNotConfirmed { .. }) => Err(err),
            _ => Ok(()),
        }
    }

    async fn unload(
        &self,
        plugin_id: &PluginId,
        manifest: &PluginManifest,
        handle: PluginHandle,
    ) -> Result<(), PluginError> {
        let loader = self
            .enabler
            .plugin_loader_registry
            .get(&(&manifest.load).into())?;
        loader.unload(handle).await?;
        self.enabler
            .plugin_registry
            .forget_command_denials(plugin_id);
        Ok(())
    }
}

#[async_trait]
impl ReloadPluginUseCasePort for ReloadPluginUseCase {
    async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError> {
        self.execute(plugin_id).await
    }
}
