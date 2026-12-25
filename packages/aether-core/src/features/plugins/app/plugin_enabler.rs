use std::sync::Arc;

use crate::features::{
    instance::PluginId,
    plugins::{
        Compatibility, FolderMounts, LoadConfigType, PLUGIN_API_VERSION, PluginError,
        PluginLoadFailure, PluginLoaderRegistry, PluginManifest, PluginRegistry,
        PluginSettingsStorage, PluginState, PluginStateReason, PluginStorage,
    },
    settings::SettingsStorage,
};
use crate::shared::update_action::UpdateAction;

/// The steps enabling a plugin takes whether or not the user forces it: what differs between
/// [`EnablePluginUseCase`](super::EnablePluginUseCase) and
/// [`ForceEnablePluginUseCase`](super::ForceEnablePluginUseCase) is only the API version check.
pub(super) struct PluginEnabler {
    pub plugin_registry: Arc<PluginRegistry>,
    pub plugin_loader_registry: Arc<PluginLoaderRegistry>,
    pub plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
    pub settings_storage: Arc<dyn SettingsStorage>,
    pub plugin_storage: Arc<dyn PluginStorage>,
}

impl PluginEnabler {
    /// Takes what the registry holds about the plugin from its files, so that what is checked
    /// and loaded is the build on disk: a replacement whose sync failed leaves the registry
    /// with the manifest of the old one, and so with rights the new one never declared.
    pub(super) async fn refresh(
        &self,
        plugin_id: &PluginId,
    ) -> Result<PluginManifest, PluginError> {
        let on_disk = self.plugin_storage.get(plugin_id).await?;
        // The folder of this id holds another plugin's manifest: there is none of this id.
        if on_disk.manifest.metadata.id != *plugin_id {
            return Err(PluginError::NotFound {
                plugin_id: plugin_id.to_string(),
            });
        }

        let manifest = on_disk.manifest.clone();
        self.plugin_registry
            .upsert_with(plugin_id, |plugin| {
                plugin.manifest = on_disk.manifest;
                plugin.capabilities = on_disk.capabilities;
                plugin.hash = on_disk.hash;
                plugin.verified = on_disk.verified;
                Ok(())
            })
            .await?;
        Ok(manifest)
    }

    /// Takes the plugin to `Loading`, checks the build on disk, the API version included
    /// unless the user is forcing it, and loads it. A plugin that may not load is left as it
    /// was, or `Incompatible`.
    pub(super) async fn check_and_load(
        &self,
        plugin_id: &PluginId,
        check_api_version: bool,
    ) -> Result<(), PluginError> {
        let previous = self.plugin_registry.begin_loading(plugin_id).await?;
        let _files_lock = self.plugin_registry.lock_files(plugin_id).await;

        let checked = async {
            let manifest = self.refresh(plugin_id).await?;
            if check_api_version {
                self.check_may_load(plugin_id, &manifest).await?;
            } else {
                self.check_requirements(plugin_id, &manifest).await?;
            }
            Ok::<_, PluginError>(manifest)
        }
        .await;
        match checked {
            Ok(manifest) => self.load(plugin_id, &manifest).await,
            Err(err) => {
                self.plugin_registry
                    .abandon_loading(plugin_id, previous)
                    .await?;
                Err(err)
            }
        }
    }

    /// The manifest's requirements and the API version, unless the user forced this version.
    pub(super) async fn check_may_load(
        &self,
        plugin_id: &PluginId,
        manifest: &PluginManifest,
    ) -> Result<(), PluginError> {
        // Must hold unconditionally, even for plugins the user force-enabled.
        self.check_requirements(plugin_id, manifest).await?;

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
    pub(super) async fn check_requirements(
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

    pub(super) async fn mark_incompatible(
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
                    PluginError::LoadFailed { .. } => PluginState::Failed(load_failure(&err)),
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
pub(super) fn load_failure(err: &PluginError) -> PluginStateReason {
    let reason = match err {
        PluginError::LoadFailed { reason, .. } => reason.clone(),
        // Only the loader's own failures are build failures; settings or storage errors are not.
        other => PluginLoadFailure::Other(other.to_string()),
    };
    PluginStateReason::LoadFailed { reason }
}
