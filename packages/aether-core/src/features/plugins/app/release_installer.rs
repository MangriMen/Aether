use std::sync::Arc;

use crate::features::instance::PluginId;
use crate::features::plugins::{
    DeliveredPlugin, ExtractedPlugin, PluginError, PluginInstallOutcome, PluginRegistry,
    PluginSettings, PluginSettingsStorage, PluginSource, PluginSourceStorage, PluginStorage,
    PluginSyncService, PluginVerificationStorage,
};
use crate::features::settings::SettingsStorage;
use crate::shared::hash::infra::sha256_hex;
use crate::shared::update_action::UpdateAction;

use super::{
    PluginInstalls,
    plugin_consents::{PluginConsents, installed_plugin},
    record_plugin_verification,
    release_archive::BuildSource,
};

/// Before a first install: the id may still be among the enabled plugins, left there by one
/// that is gone, and what is installed now would then start on its own.
pub(super) async fn forget_leftover_enabled(
    storage: &dyn PluginStorage,
    settings_storage: &dyn SettingsStorage,
    plugin_id: &PluginId,
) -> Result<(), PluginError> {
    if storage.contains(plugin_id).await? {
        return Ok(());
    }
    remove_from_enabled_plugins(settings_storage, plugin_id).await
}

pub(super) async fn remove_from_enabled_plugins(
    settings_storage: &dyn SettingsStorage,
    plugin_id: &PluginId,
) -> Result<(), PluginError> {
    let owned = plugin_id.to_owned();
    settings_storage
        .update_mut(Box::new(move |settings| {
            UpdateAction::from_changed(settings.disable_plugin(&owned))
        }))
        .await?;
    Ok(())
}

/// The installed plugin of an id as a preview shows it.
pub(super) struct ReplacedState {
    /// Stands for its files, what the user granted it, where it came from and `enabled`.
    pub(super) token: String,
    pub(super) enabled: bool,
}

/// `None` when nothing is installed under the id.
pub(super) async fn replaced_state(
    storage: &dyn PluginStorage,
    app_settings_storage: &dyn SettingsStorage,
    plugin_id: &PluginId,
) -> Result<Option<ReplacedState>, PluginError> {
    let Some(fingerprint) = storage.fingerprint(plugin_id).await? else {
        return Ok(None);
    };
    let enabled = app_settings_storage
        .get()
        .await?
        .is_plugin_enabled(plugin_id.as_str());

    Ok(Some(ReplacedState {
        token: sha256_hex(format!("{fingerprint}:{enabled}").as_bytes()),
        enabled,
    }))
}

/// What the user confirmed an install over, to be found unchanged before anything is replaced.
/// The preview also showed them where the build comes from.
pub(super) struct Previewed<'a> {
    /// From [`replaced_state`]; `None` when nothing was installed.
    pub(super) token: Option<&'a str>,
    /// Whether it showed all the new build asks for: the user has then agreed to that. An update
    /// shows only what it adds to the installed version: they have agreed to the new one if they
    /// had to that one.
    ///
    /// Neither shows access in the settings file that nobody agreed to, so an install never makes
    /// it agreed to: the user is asked about it when the plugin is enabled.
    pub(super) shows_all_permissions: bool,
}

/// Puts a release or a local archive in place of the plugin's installed files, or of nothing,
/// together with what the core keeps about it. It happens whole or not at all: on a failure at any step
/// the installed version, its settings, trust record and source are as they were, or a plugin
/// that was not installed is not left half there.
pub(super) struct ReleaseInstaller {
    pub(super) registry: Arc<PluginRegistry>,
    pub(super) storage: Arc<dyn PluginStorage>,
    pub(super) source_storage: Arc<dyn PluginSourceStorage>,
    pub(super) verification_storage: Arc<dyn PluginVerificationStorage>,
    /// As they are on disk: they go over to the new version whole, and what of the access they
    /// give the user has agreed to is found out from all of it.
    pub(super) settings_storage: Arc<dyn PluginSettingsStorage>,
    pub(super) consents: Arc<PluginConsents>,
    pub(super) installs: Arc<PluginInstalls>,
    pub(super) app_settings_storage: Arc<dyn SettingsStorage>,
}

impl ReleaseInstaller {
    /// `source` is what the preview showed, not what the plugin's folder says now. A failure of a
    /// first install removes what it wrote instead of putting files back.
    pub(super) async fn install(
        &self,
        extracted: ExtractedPlugin,
        source: &BuildSource,
        previewed: Previewed<'_>,
    ) -> Result<(), PluginError> {
        let plugin_id = extracted.plugin_id.clone();
        let delivered = self.storage.read_extracted(&extracted).await?;

        // Not while the plugin is being loaded: it would read part of each build.
        let _files_lock = self.registry.lock_files(&plugin_id).await;

        // The settings live in the plugin's directory, which the new version replaces. Held
        // until the old directory is dropped or back, so that a grant made meanwhile is neither
        // saved over nor lost with the directory.
        let _settings_lock = self.registry.lock_settings(&plugin_id).await;
        self.ensure_as_previewed(&plugin_id, &previewed).await?;
        let settings = self.settings_storage.get(&plugin_id).await?;
        // Only for the comments and unknown keys in it: what it gives is not taken from here.
        let settings_text = self.settings_storage.get_text(&plugin_id).await;
        let access = settings.clone().unwrap_or_default();
        let agreed_access = if previewed.shows_all_permissions {
            Some(self.consents.agreed_of(&plugin_id, access).await?)
        } else if self.is_installed_agreed(&plugin_id, &access).await {
            Some(access)
        } else {
            None
        };
        // Once more after the reads: the locks keep out only the launcher, and what was read is
        // about to be agreed to as what the user was shown.
        self.ensure_as_previewed(&plugin_id, &previewed).await?;
        // A plugin that cannot be read is installed all the same: a failure must put it back,
        // not remove it with its settings.
        let was_installed = previewed.token.is_some();

        self.storage.replace(extracted).await?;

        match self
            .complete(
                &delivered,
                settings,
                settings_text.as_deref(),
                &source.to_recorded(),
                agreed_access,
            )
            .await
        {
            Ok(()) => {
                // A failure costs only the mark of where the plugin came from: the install is
                // done.
                if let Err(err) = self.installs.remember(&delivered, source).await {
                    tracing::warn!(
                        "Where plugin '{plugin_id}' was installed from is not kept: {err}"
                    );
                }
                // The new version is complete without it: a leftover is only disk space.
                if let Err(err) = self.storage.discard_replaced(&plugin_id).await {
                    tracing::warn!(
                        "Previous version of plugin '{plugin_id}' was left behind: {err}"
                    );
                }
                Ok(())
            }
            Err(err) => {
                self.undo(&plugin_id, was_installed).await;
                Err(err)
            }
        }
    }

    /// Refuses the install unless what is under the id is what the user confirmed it over.
    pub(super) async fn ensure_as_previewed(
        &self,
        plugin_id: &PluginId,
        previewed: &Previewed<'_>,
    ) -> Result<(), PluginError> {
        let state = replaced_state(
            self.storage.as_ref(),
            self.app_settings_storage.as_ref(),
            plugin_id,
        )
        .await?;

        if state.as_ref().map(|state| state.token.as_str()) != previewed.token {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        }
        Ok(())
    }

    /// Has the launcher take up a plugin that was just installed. The files are in place by
    /// then, so a failed sync must not read as a failed install. It may also have failed on
    /// another plugin, after it took up this one.
    pub(super) async fn sync_installed(
        &self,
        sync_plugins_service: &dyn PluginSyncService,
        plugin_id: &PluginId,
    ) -> PluginInstallOutcome {
        if let Err(err) = sync_plugins_service.execute().await {
            tracing::warn!("The sync after the install of '{plugin_id}' failed: {err}");
            if !self.is_taken_up(plugin_id).await {
                return PluginInstallOutcome::RestartRequired;
            }
        }
        PluginInstallOutcome::Installed
    }

    /// Whether the registry holds the build that is on disk.
    async fn is_taken_up(&self, plugin_id: &PluginId) -> bool {
        let Ok(on_disk) = self.storage.get(plugin_id).await else {
            return false;
        };

        self.registry
            .get(plugin_id)
            .is_ok_and(|held| held.is_same_build(&on_disk))
    }

    async fn undo(&self, plugin_id: &PluginId, was_installed: bool) {
        if was_installed {
            if let Err(err) = self.storage.restore_replaced(plugin_id).await {
                tracing::error!(
                    "Plugin '{plugin_id}' could not be put back after a failed install: {err}"
                );
            }
        } else if let Err(err) = self.storage.remove(plugin_id).await {
            tracing::error!(
                "Plugin '{plugin_id}' could not be removed after a failed install: {err}"
            );
        }
    }

    /// A plugin that cannot be read counts as not agreed to: an update may still repair it, and
    /// the user is then asked about all of it.
    async fn is_installed_agreed(&self, plugin_id: &PluginId, access: &PluginSettings) -> bool {
        match installed_plugin(self.storage.as_ref(), plugin_id).await {
            Ok(installed) => self
                .consents
                .is_agreed(&installed, access)
                .await
                .unwrap_or(false),
            Err(_) => false,
        }
    }

    /// Writes the core's files about the new version into its directory. The source goes last of
    /// them: it names the installed release, and must not name the new one before the rest is
    /// there. After it only the consent is left, which is not in the directory: an undo has
    /// nothing to take back of it.
    ///
    /// All that is recorded is of `delivered`, and of what was read before the replacement: that
    /// is what the user was shown. The directory may hold something else by now.
    async fn complete(
        &self,
        delivered: &DeliveredPlugin,
        settings: Option<PluginSettings>,
        settings_text: Option<&str>,
        source: &PluginSource,
        agreed_access: Option<PluginSettings>,
    ) -> Result<(), PluginError> {
        let plugin_id = &delivered.plugin.manifest.metadata.id;
        if let Some(mut settings) = settings {
            settings.force_enabled_at_api_version = None;
            self.settings_storage
                .upsert_over(plugin_id, settings_text, &settings)
                .await?;
        }

        // Trust is established on the bytes this release just delivered; the old record stays
        // with the old directory. A local build is nobody's release and gets none.
        if !matches!(source, PluginSource::Local) {
            record_plugin_verification(
                self.verification_storage.as_ref(),
                plugin_id,
                &delivered.wasm_sha256,
                source.to_source_type(),
            )
            .await?;
        }

        // Files changed on the way are not the build the user agreed to: it is not installed.
        // Before the source is saved: the storage may drop the old version once it is, and an
        // undo would have nothing to put back.
        let installed = installed_plugin(self.storage.as_ref(), plugin_id).await?;
        if installed.hash != delivered.plugin.hash {
            return Err(PluginError::ReplacedPluginChanged {
                plugin_id: plugin_id.clone(),
            });
        }

        self.source_storage.save(plugin_id, source).await?;

        if let Some(access) = agreed_access {
            self.consents.agree(&delivered.plugin, access).await?;
        }
        Ok(())
    }
}
