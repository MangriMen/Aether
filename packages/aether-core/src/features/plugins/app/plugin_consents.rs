use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

use tokio::sync::{MappedMutexGuard, Mutex, MutexGuard};

use crate::features::{
    instance::PluginId,
    plugins::{
        Plugin, PluginConsent, PluginError, PluginSettings, PluginSettingsStorage, PluginStorage,
        PluginUpdateDiff,
    },
    settings::SettingsStorage,
};

use super::ports::PluginConsentStorage;

/// What is remembered about the permissions the user agreed to.
#[derive(Debug, Clone, Default)]
pub struct PluginConsentRecords {
    pub agreed: HashMap<PluginId, PluginConsent>,
    /// Plugins that ran before anything was remembered and could not be read when that began. The
    /// first time one is read, what it then may do is taken for agreed to.
    pub unread: HashSet<PluginId>,
}

impl PluginConsentRecords {
    fn agree(&mut self, plugin: &Plugin, access: PluginSettings) {
        let plugin_id = plugin.manifest.metadata.id.clone();
        self.unread.remove(&plugin_id);
        self.agreed
            .insert(plugin_id, PluginConsent::to_all_of(plugin, access));
    }
}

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
    /// `None` until first needed.
    records: Mutex<Option<PluginConsentRecords>>,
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
            records: Mutex::default(),
        }
    }

    /// Refuses a plugin that may do more than the user agreed to, by its files or by the access
    /// its settings give it. `plugin` is the build on disk.
    pub(crate) async fn check(&self, plugin: &Plugin) -> Result<(), PluginError> {
        let plugin_id = &plugin.manifest.metadata.id;
        let mut records = self.records().await?;
        let access = self.access_on_disk(plugin_id).await?;

        if records
            .agreed
            .get(plugin_id)
            .is_some_and(|consent| consent.covers(plugin, &access))
        {
            return Ok(());
        }

        if records.unread.contains(plugin_id) {
            records.agree(plugin, access);
            self.save_or_warn(&records).await;
            return Ok(());
        }

        Err(PluginError::PermissionsNotConfirmed {
            plugin_id: plugin_id.clone(),
        })
    }

    /// Remembers that the user agreed to all `plugin`, the build on disk, may do now.
    pub(crate) async fn agree(&self, plugin: &Plugin) -> Result<(), PluginError> {
        let mut records = self.records().await?;
        let access = self.access_on_disk(&plugin.manifest.metadata.id).await?;

        let mut next = records.clone();
        next.agree(plugin, access);
        self.consent_storage.save(&next).await?;
        *records = next;
        Ok(())
    }

    /// What `plugin` asks for against what was agreed to; `None` when nothing was.
    pub(crate) async fn diff(
        &self,
        plugin: &Plugin,
    ) -> Result<Option<PluginUpdateDiff>, PluginError> {
        Ok(self
            .records()
            .await?
            .agreed
            .get(&plugin.manifest.metadata.id)
            .map(|consent| consent.diff(plugin)))
    }

    /// `settings` with only the access the user agreed to. Those of a plugin nothing was agreed
    /// to about are as they are: it does not run.
    pub(super) async fn limit(
        &self,
        plugin_id: &PluginId,
        settings: PluginSettings,
    ) -> Result<PluginSettings, PluginError> {
        Ok(match self.records().await?.agreed.get(plugin_id) {
            Some(consent) => settings.within(&consent.access),
            None => settings,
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
        let Some(consent) = records.agreed.get(plugin_id) else {
            return Ok(());
        };
        if access.is_within(&consent.access) && consent.access.is_within(access) {
            return Ok(());
        }

        let mut next = records.clone();
        if let Some(consent) = next.agreed.get_mut(plugin_id) {
            consent.access = access.clone();
        }
        self.consent_storage.save(&next).await?;
        *records = next;
        Ok(())
    }

    /// Forgets the plugins that were deleted, so that one put there later under the same id is
    /// asked about. `held` are the ones the launcher still has. Whether a plugin is gone is found
    /// out under the lock: an install that puts it back remembers it only afterwards.
    pub(super) async fn forget_deleted(&self, held: &HashSet<PluginId>) -> Result<(), PluginError> {
        let mut records = self.records().await?;
        let known: HashSet<PluginId> = records
            .agreed
            .keys()
            .chain(&records.unread)
            .cloned()
            .collect();

        let mut has_changed = false;
        for plugin_id in known.difference(held) {
            // One that cannot be looked for is kept: it may be there.
            if self
                .plugin_storage
                .is_gone(plugin_id)
                .await
                .unwrap_or(false)
            {
                records.agreed.remove(plugin_id);
                records.unread.remove(plugin_id);
                has_changed = true;
            }
        }
        if has_changed {
            self.save_or_warn(&records).await;
        }
        Ok(())
    }

    /// The records, read or begun on the first call.
    async fn records(&self) -> Result<MappedMutexGuard<'_, PluginConsentRecords>, PluginError> {
        let mut records = self.records.lock().await;
        let current = match records.take() {
            Some(current) => current,
            None => self.load().await?,
        };
        Ok(MutexGuard::map(records, |records| records.insert(current)))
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
    /// running go on with what they may do. One that is not enabled is asked about.
    async fn begin(&self) -> Result<PluginConsentRecords, PluginError> {
        let mut records = PluginConsentRecords::default();
        let settings = self.settings_storage.get().await?;

        for id in settings.enabled_plugins() {
            let Ok(plugin_id) = PluginId::try_from(id.as_str()) else {
                continue;
            };
            // Left there by a plugin that is gone: what comes under this id is another one.
            if matches!(self.plugin_storage.contains(&plugin_id).await, Ok(false)) {
                continue;
            }

            match self.read(&plugin_id).await {
                Ok((plugin, access)) => records.agree(&plugin, access),
                // The folder holds another plugin.
                Err(PluginError::NotFound { .. }) => {}
                Err(err) => {
                    tracing::warn!("Enabled plugin '{plugin_id}' cannot be read yet: {err}");
                    records.unread.insert(plugin_id);
                }
            }
        }

        Ok(records)
    }

    async fn read(&self, plugin_id: &PluginId) -> Result<(Plugin, PluginSettings), PluginError> {
        let plugin = installed_plugin(self.plugin_storage.as_ref(), plugin_id).await?;
        let access = self.access_on_disk(plugin_id).await?;
        Ok((plugin, access))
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
