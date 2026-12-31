use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

use tokio::sync::{Mutex, MutexGuard, OnceCell};

use crate::features::{
    instance::PluginId,
    plugins::{
        Plugin, PluginConsent, PluginError, PluginSettings, PluginSettingsStorage,
        PluginSettingsView, PluginStorage, PluginUpdateDiff,
    },
    settings::SettingsStorage,
};

use super::ports::PluginConsentStorage;

/// What the user agreed to about each plugin.
pub type PluginConsentRecords = HashMap<PluginId, PluginConsent>;

/// Knows which permissions the user agreed to, so that no plugin runs with others.
///
/// It is remembered outside the plugin's folder: a folder copied into the plugins folder may
/// bring any file the core keeps there, the settings with the access they give included.
///
/// One for the whole app: its lock makes every change of the records whole. It is the last lock
/// taken, after the registry's locks of the plugin's files and settings, never before them.
pub(crate) struct PluginConsents {
    consent_storage: Arc<dyn PluginConsentStorage>,
    plugin_storage: Arc<dyn PluginStorage>,
    /// The settings as they are on disk, not [`ConsentedPluginSettings`].
    ///
    /// [`ConsentedPluginSettings`]: super::ConsentedPluginSettings
    plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
    settings_storage: Arc<dyn SettingsStorage>,
    /// Read, or begun, when first needed.
    records: OnceCell<Mutex<PluginConsentRecords>>,
}

impl PluginConsents {
    pub(crate) fn new(
        consent_storage: Arc<dyn PluginConsentStorage>,
        plugin_storage: Arc<dyn PluginStorage>,
        plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
        settings_storage: Arc<dyn SettingsStorage>,
    ) -> Self {
        Self {
            consent_storage,
            plugin_storage,
            plugin_settings_storage,
            settings_storage,
            records: OnceCell::new(),
        }
    }

    /// Refuses a plugin that may do more than the user agreed to, by its files or by the access
    /// its settings give it. `plugin` is the build on disk.
    pub(crate) async fn check(&self, plugin: &Plugin) -> Result<(), PluginError> {
        let plugin_id = &plugin.manifest.metadata.id;
        let records = self.records().await?;
        let access = self.access_on_disk(plugin_id).await?;

        if records
            .get(plugin_id)
            .is_some_and(|consent| consent.covers(plugin, &access))
        {
            Ok(())
        } else {
            Err(PluginError::PermissionsNotConfirmed {
                plugin_id: plugin_id.clone(),
            })
        }
    }

    /// Whether the user agreed to all `plugin` may do with `access`, both as they were read: what
    /// is on disk by now is not looked at.
    pub(super) async fn is_agreed(
        &self,
        plugin: &Plugin,
        access: &PluginSettings,
    ) -> Result<bool, PluginError> {
        Ok(self
            .records()
            .await?
            .get(&plugin.manifest.metadata.id)
            .is_some_and(|consent| consent.covers(plugin, access)))
    }

    /// Remembers that the user agreed to all `plugin` may do now, with the `access` its settings
    /// give it.
    pub(crate) async fn agree(
        &self,
        plugin: &Plugin,
        access: PluginSettings,
    ) -> Result<(), PluginError> {
        let mut records = self.records().await?;
        self.remember(
            &mut records,
            &plugin.manifest.metadata.id,
            PluginConsent::to_all_of(plugin, access),
        )
        .await
    }

    /// What `plugin` asks for against what was agreed to; `None` when nothing was.
    pub(crate) async fn diff(
        &self,
        plugin: &Plugin,
    ) -> Result<Option<PluginUpdateDiff>, PluginError> {
        Ok(self
            .records()
            .await?
            .get(&plugin.manifest.metadata.id)
            .map(|consent| consent.diff(plugin)))
    }

    /// The access agreed to, when more of it in `access` is all that keeps `plugin` from running.
    /// `None` when there is no more, or the plugin itself asks for something nobody agreed to.
    pub(super) async fn agreed_but_for_access(
        &self,
        plugin: &Plugin,
        access: &PluginSettings,
    ) -> Result<Option<PluginSettings>, PluginError> {
        Ok(self
            .records()
            .await?
            .get(&plugin.manifest.metadata.id)
            .filter(|consent| {
                consent.covers(plugin, &PluginSettings::default())
                    && !access.is_within(&consent.access)
            })
            .map(|consent| consent.access.clone()))
    }

    /// `settings` with only the access the user agreed to. Those of a plugin nothing was agreed
    /// to about are as they are: it does not run.
    pub(super) async fn limit(
        &self,
        plugin_id: &PluginId,
        settings: PluginSettings,
    ) -> Result<PluginSettings, PluginError> {
        Ok(match self.records().await?.get(plugin_id) {
            Some(consent) => settings.within(&consent.access),
            None => settings,
        })
    }

    /// `settings` with only the access the user agreed to: none when nothing was agreed to about
    /// the plugin.
    pub(super) async fn agreed_of(
        &self,
        plugin_id: &PluginId,
        settings: PluginSettings,
    ) -> Result<PluginSettings, PluginError> {
        let nothing = PluginSettings::default();
        let records = self.records().await?;
        let agreed = records
            .get(plugin_id)
            .map_or(&nothing, |consent| &consent.access);
        Ok(settings.within(agreed))
    }

    /// What [`Self::limit`] takes out of `settings`; `None` when nothing was agreed to.
    pub(super) async fn beyond(
        &self,
        plugin_id: &PluginId,
        settings: PluginSettings,
    ) -> Result<Option<PluginSettings>, PluginError> {
        Ok(self
            .records()
            .await?
            .get(plugin_id)
            .map(|consent| settings.beyond(&consent.access)))
    }

    /// The `saved` settings as their screen shows them, with what of their access, and of the
    /// manifest's hosts, nobody agreed to.
    pub(super) async fn view(
        &self,
        plugin_id: &PluginId,
        saved: Option<PluginSettings>,
    ) -> Result<PluginSettingsView, PluginError> {
        let records = self.records().await?;
        let consent = records.get(plugin_id);
        let agreed = consent.map_or_default(|consent| consent.access.clone());

        Ok(PluginSettingsView {
            unagreed: saved.clone().unwrap_or_default().beyond(&agreed),
            settings: saved.map(|saved| match consent {
                Some(_) => saved.within(&agreed),
                None => saved,
            }),
            agreed_manifest_hosts: consent.map_or_default(|consent| consent.allowed_hosts.clone()),
            behind_links: Vec::new(),
        })
    }

    /// Takes over the access the user gave the plugin, or took back, in the launcher. A plugin
    /// nothing was agreed to about is asked about as a whole when it is enabled.
    pub(super) async fn set_access(
        &self,
        plugin_id: &PluginId,
        access: &PluginSettings,
    ) -> Result<(), PluginError> {
        let mut records = self.records().await?;
        let Some(consent) = records.get(plugin_id) else {
            return Ok(());
        };
        if access.is_within(&consent.access) && consent.access.is_within(access) {
            return Ok(());
        }

        let consent = PluginConsent {
            access: access.clone(),
            ..consent.clone()
        };
        self.remember(&mut records, plugin_id, consent).await
    }

    /// Forgets the plugins that were deleted, so that one put there later under the same id is
    /// asked about. `held` are the ones the launcher still has. Whether a plugin is gone is found
    /// out under the lock: an install that puts it back remembers it only afterwards.
    pub(super) async fn forget_deleted(&self, held: &HashSet<PluginId>) -> Result<(), PluginError> {
        let mut records = self.records().await?;
        let missing: Vec<PluginId> = records
            .keys()
            .filter(|plugin_id| !held.contains(*plugin_id))
            .cloned()
            .collect();

        let mut has_changed = false;
        for plugin_id in missing {
            // One that cannot be looked for is kept: it may be there.
            if self
                .plugin_storage
                .is_gone(&plugin_id)
                .await
                .unwrap_or(false)
            {
                records.remove(&plugin_id);
                has_changed = true;
            }
        }
        if has_changed {
            self.save_or_warn(&records).await;
        }
        Ok(())
    }

    async fn records(&self) -> Result<MutexGuard<'_, PluginConsentRecords>, PluginError> {
        let records = self
            .records
            .get_or_try_init(|| async { self.load().await.map(Mutex::new) })
            .await?;
        Ok(records.lock().await)
    }

    /// Changes nothing unless it could be saved.
    async fn remember(
        &self,
        records: &mut PluginConsentRecords,
        plugin_id: &PluginId,
        consent: PluginConsent,
    ) -> Result<(), PluginError> {
        let mut next = records.clone();
        next.insert(plugin_id.clone(), consent);
        self.consent_storage.save(&next).await?;
        *records = next;
        Ok(())
    }

    async fn load(&self) -> Result<PluginConsentRecords, PluginError> {
        if let Some(records) = self.consent_storage.load().await? {
            return Ok(records);
        }

        let records = self.begin().await?;
        // Kept in memory at least: the plugins that ran until now must not stop over it.
        self.save_or_warn(&records).await;
        Ok(records)
    }

    /// The records of a launcher that remembered nothing until now: the plugins it has been
    /// running go on with what they may do. One that is not enabled is asked about, and so is one
    /// that cannot be read: it did not run, and what will be there once it can be is not known.
    async fn begin(&self) -> Result<PluginConsentRecords, PluginError> {
        let mut records = PluginConsentRecords::default();
        let settings = self.settings_storage.get().await?;

        for id in settings.enabled_plugins() {
            let Ok(plugin_id) = PluginId::try_from(id.as_str()) else {
                continue;
            };

            match self.read(&plugin_id).await {
                Ok(consent) => {
                    records.insert(plugin_id, consent);
                }
                Err(err) => tracing::warn!(
                    "Enabled plugin '{plugin_id}' cannot be read, the user will be asked about \
                     it: {err}"
                ),
            }
        }

        Ok(records)
    }

    /// Agreement to all the plugin may do as it is on disk.
    async fn read(&self, plugin_id: &PluginId) -> Result<PluginConsent, PluginError> {
        let plugin = installed_plugin(self.plugin_storage.as_ref(), plugin_id).await?;
        let access = self.access_on_disk(plugin_id).await?;
        Ok(PluginConsent::to_all_of(&plugin, access))
    }

    async fn access_on_disk(&self, plugin_id: &PluginId) -> Result<PluginSettings, PluginError> {
        Ok(self
            .plugin_settings_storage
            .get(plugin_id)
            .await?
            .unwrap_or_default())
    }

    async fn save_or_warn(&self, records: &PluginConsentRecords) {
        if let Err(err) = self.consent_storage.save(records).await {
            tracing::warn!("What the user agreed to about plugins could not be saved: {err}");
        }
    }
}

/// The plugin of this id as it is on disk.
pub(super) async fn installed_plugin(
    storage: &dyn PluginStorage,
    plugin_id: &PluginId,
) -> Result<Plugin, PluginError> {
    let on_disk = storage.get(plugin_id).await?;
    // The folder of this id holds another plugin's manifest: there is none of this id.
    if on_disk.manifest.metadata.id != *plugin_id {
        return Err(PluginError::NotFound {
            plugin_id: plugin_id.to_string(),
        });
    }
    Ok(on_disk)
}
