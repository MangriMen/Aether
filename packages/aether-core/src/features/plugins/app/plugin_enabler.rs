use std::sync::Arc;

use crate::features::{
    instance::PluginId,
    plugins::{
        Compatibility, FolderMounts, LoadConfigType, PLUGIN_API_VERSION, Plugin, PluginError,
        PluginLoadFailure, PluginLoaderRegistry, PluginManifest, PluginRegistry,
        PluginSettingsStorage, PluginState, PluginStateReason, PluginStorage,
    },
    settings::SettingsStorage,
};
use crate::shared::update_action::UpdateAction;

use super::plugin_consents::{PluginConsents, installed_plugin};

/// The steps enabling a plugin takes whether or not the user forces it: what differs between
/// [`EnablePluginUseCase`](super::EnablePluginUseCase) and
/// [`ForceEnablePluginUseCase`](super::ForceEnablePluginUseCase) is only the API version check.
pub(super) struct PluginEnabler {
    pub plugin_registry: Arc<PluginRegistry>,
    pub plugin_loader_registry: Arc<PluginLoaderRegistry>,
    pub plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
    pub settings_storage: Arc<dyn SettingsStorage>,
    pub plugin_storage: Arc<dyn PluginStorage>,
    pub consents: Arc<PluginConsents>,
}

impl PluginEnabler {
    /// Takes what the registry holds about the plugin from its files, so that what is checked
    /// and loaded is the build on disk: a replacement whose sync failed leaves the registry
    /// with the manifest of the old one, and so with rights the new one never declared.
    pub(super) async fn refresh(&self, plugin_id: &PluginId) -> Result<Plugin, PluginError> {
        let on_disk = installed_plugin(self.plugin_storage.as_ref(), plugin_id).await?;

        let refreshed = on_disk.clone();
        self.plugin_registry
            .upsert_with(plugin_id, |plugin| {
                plugin.manifest = on_disk.manifest;
                plugin.capabilities = on_disk.capabilities;
                plugin.hash = on_disk.hash;
                plugin.verified = on_disk.verified;
                Ok(())
            })
            .await?;
        Ok(refreshed)
    }

    /// Takes the plugin to `Loading`, checks the build on disk, the API version included
    /// unless the user is forcing it, and loads it. A plugin that may not load is left as it
    /// was, or says why: `Incompatible`, or `Failed` when the user has yet to agree to what an
    /// enabled one may do.
    pub(super) async fn check_and_load(
        &self,
        plugin_id: &PluginId,
        check_api_version: bool,
    ) -> Result<(), PluginError> {
        let previous = self.plugin_registry.begin_loading(plugin_id).await?;
        let _files_lock = self.plugin_registry.lock_files(plugin_id).await;

        let checked = async {
            let plugin = self.refresh(plugin_id).await?;
            self.check_may_load(&plugin, check_api_version).await?;
            Ok::<_, PluginError>(plugin.manifest)
        }
        .await;
        match checked {
            Ok(manifest) => self.load(plugin_id, &manifest).await,
            Err(err) => {
                let state = if matches!(err, PluginError::PermissionsNotConfirmed { .. })
                    && self.is_enabled(plugin_id).await
                {
                    PluginState::Failed(failure_reason(&err))
                } else {
                    previous
                };
                self.plugin_registry
                    .abandon_loading(plugin_id, state)
                    .await?;
                Err(err)
            }
        }
    }

    /// Whether the plugin is to be running, so that one that is not has something to explain.
    async fn is_enabled(&self, plugin_id: &PluginId) -> bool {
        self.settings_storage
            .get()
            .await
            .is_ok_and(|settings| settings.is_plugin_enabled(plugin_id.as_str()))
    }

    /// All that has to hold before a plugin is loaded, whoever asks for it: every load goes
    /// through here. Forcing skips the API version only.
    pub(super) async fn check_may_load(
        &self,
        plugin: &Plugin,
        check_api_version: bool,
    ) -> Result<(), PluginError> {
        let plugin_id = &plugin.manifest.metadata.id;
        self.check_requirements(plugin_id, &plugin.manifest).await?;
        self.check_consent(plugin).await?;

        if check_api_version {
            self.check_api_version(plugin_id, &plugin.manifest).await?;
        }
        Ok(())
    }

    /// Whether the user agreed to all `plugin`, the build on disk, may do.
    pub(super) async fn check_consent(&self, plugin: &Plugin) -> Result<(), PluginError> {
        // A change of the settings saves what is agreed to and the file one after the other.
        let _settings_lock = self
            .plugin_registry
            .lock_settings(&plugin.manifest.metadata.id)
            .await;
        self.consents.check(plugin).await
    }

    /// The API version, unless the user forced this one.
    async fn check_api_version(
        &self,
        plugin_id: &PluginId,
        manifest: &PluginManifest,
    ) -> Result<(), PluginError> {
        // Check if plugin was force-enabled by user (persisted in plugin settings)
        let plugin_settings = self.plugin_settings_storage.get(plugin_id).await?;
        let is_force_enabled = plugin_settings
            .as_ref()
            .and_then(|s| s.force_enabled_at_api_version.as_deref())
            .is_some_and(|v| v == PLUGIN_API_VERSION.to_string());

        if !is_force_enabled {
            // Run compatibility check
            let mismatch = match manifest.api.check_compatibility(&PLUGIN_API_VERSION) {
                Compatibility::Compatible => None,
                Compatibility::MajorMismatch { required, host }
                | Compatibility::Incompatible { required, host } => Some((required, host)),
            };

            if let Some((required, host)) = mismatch {
                let reason = PluginStateReason::IncompatibleApiVersion {
                    required: required.clone(),
                    host: host.clone(),
                };
                self.mark_incompatible(plugin_id, reason).await?;
                return Err(PluginError::IncompatibleApiVersion {
                    plugin_id: plugin_id.to_owned(),
                    required,
                    host,
                });
            }
        }

        Ok(())
    }

    /// What holds for every plugin, forced or not: the runtime restrictions (e.g. no absolute
    /// `allowed_paths`) and the host function declaration. A plugin failing them is marked
    /// `Incompatible`.
    async fn check_requirements(
        &self,
        plugin_id: &PluginId,
        manifest: &PluginManifest,
    ) -> Result<(), PluginError> {
        let loader = self.plugin_loader_registry.get(&(&manifest.load).into())?;
        if let Err(err) = manifest.validate_requirements(&loader.host_functions()) {
            self.mark_incompatible(
                plugin_id,
                PluginStateReason::InvalidManifest { error: err.clone() },
            )
            .await?;
            return Err(PluginError::Manifest(err));
        }

        Ok(())
    }

    async fn mark_incompatible(
        &self,
        plugin_id: &PluginId,
        reason: PluginStateReason,
    ) -> Result<(), PluginError> {
        self.set_state(plugin_id, PluginState::Incompatible(reason))
            .await
    }

    pub(super) async fn set_state(
        &self,
        plugin_id: &PluginId,
        state: PluginState,
    ) -> Result<(), PluginError> {
        self.plugin_registry
            .upsert_with(plugin_id, |plugin| {
                plugin.state = state;
                Ok(())
            })
            .await
    }

    /// Load a plugin the caller has put in `Loading`: `Loaded` — or, when loading fails,
    /// `Failed` for a failure of the plugin itself and `NotLoaded` otherwise.
    pub(super) async fn load(
        &self,
        plugin_id: &PluginId,
        manifest: &PluginManifest,
    ) -> Result<(), PluginError> {
        let result = async {
            let load_config_type: LoadConfigType = (&manifest.load).into();
            let loader = self.plugin_loader_registry.get(&load_config_type)?;

            let plugin_settings = self.plugin_settings_storage.get(plugin_id).await?;
            let saved_folders = FolderMounts::of(
                plugin_settings
                    .as_ref()
                    .map_or(&[][..], |settings| settings.allowed_paths.as_slice()),
            );
            // The loader says which of them it mounted.
            let handle = loader.load(manifest, plugin_settings.as_ref()).await?;
            Ok::<_, PluginError>(handle.with_saved_folders(saved_folders))
        }
        .await;

        match result {
            Ok(plugin_instance) => {
                self.set_state(plugin_id, PluginState::Loaded(plugin_instance))
                    .await
            }
            Err(err) => {
                let state = match &err {
                    PluginError::LoadFailed { .. } => PluginState::Failed(failure_reason(&err)),
                    _ => PluginState::NotLoaded,
                };
                self.set_state(plugin_id, state).await?;
                Err(err)
            }
        }
    }

    /// Remember the plugin as enabled, to load it on the next start.
    pub(super) async fn add_to_enabled_plugins(
        &self,
        plugin_id: &PluginId,
    ) -> Result<(), PluginError> {
        let owned = plugin_id.to_owned();
        self.settings_storage
            .update_mut(Box::new(move |settings| {
                UpdateAction::from_changed(settings.enable_plugin(&owned))
            }))
            .await?;
        Ok(())
    }
}

/// The loader's own explanation when it has one: the plugin id and "failed to load" around it
/// are already said by the state the reason goes with.
pub(super) fn failure_reason(err: &PluginError) -> PluginStateReason {
    let reason = match err {
        PluginError::PermissionsNotConfirmed { .. } => {
            return PluginStateReason::PermissionsNotConfirmed;
        }
        PluginError::LoadFailed { reason, .. } => reason.clone(),
        // Only the loader's own failures are build failures; settings or storage errors are not.
        other => PluginLoadFailure::Other(other.to_string()),
    };
    PluginStateReason::LoadFailed { reason }
}
