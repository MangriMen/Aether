use std::collections::{BTreeSet, HashMap};
use std::path::{Path, PathBuf};

use async_trait::async_trait;
use semver;
use uuid::Uuid;

use crate::features::instance::PluginId;
use crate::features::plugins::app::{
    EditPluginSettings, FolderAccess, HostAccess, PluginDto, PluginInstallRecords,
};
use crate::features::plugins::domain::PluginHandle;
use crate::features::plugins::{
    ArchiveMetadata, CommandApprovalAnswer, CommandApprovalRefusal, CommandApprovalRequest,
    CommandGrant, ConfirmedPluginUpdate, DeliveredPlugin, ExtractedPlugin, PendingCommandApproval,
    Plugin, PluginConsentRecords, PluginError, PluginImportPreview, PluginInstallOutcome,
    PluginInstallPreview, PluginManifest, PluginPermissionsPreview, PluginProviderError,
    PluginReleaseListing, PluginSettings, PluginSettingsView, PluginSource, PluginSourceType,
    PluginUpdatePreview, PluginVerification, ProviderUpdateInfo, SkippedPluginDir,
};

#[async_trait]
pub trait PluginSourceStorage: Send + Sync {
    async fn save(&self, plugin_id: &PluginId, source: &PluginSource) -> Result<(), PluginError>;
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSource>, PluginError>;
}

/// Persists the trust-on-first-use record established when a plugin is fetched
/// from a remote provider. Absence of a record means "never verified", which is
/// a valid state (locally installed plugins), not an error.
#[async_trait]
pub trait PluginVerificationStorage: Send + Sync {
    async fn save(
        &self,
        plugin_id: &PluginId,
        verification: &PluginVerification,
    ) -> Result<(), PluginError>;
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginVerification>, PluginError>;
}

/// Keeps what the user agreed to about plugins, outside the plugins folder.
#[async_trait]
pub trait PluginConsentStorage: Send + Sync {
    /// `None` when nothing was ever saved: this launcher has only now begun to remember.
    async fn load(&self) -> Result<Option<PluginConsentRecords>, PluginError>;
    async fn save(&self, records: &PluginConsentRecords) -> Result<(), PluginError>;
}

/// Keeps which releases the launcher installed, outside the plugins folder.
#[async_trait]
pub trait PluginInstallStorage: Send + Sync {
    async fn load(&self) -> Result<PluginInstallRecords, PluginError>;
    async fn save(&self, records: &PluginInstallRecords) -> Result<(), PluginError>;
}

/// Keeps every host folder a plugin was ever loaded with to write to, outside of plugins' reach.
#[async_trait]
pub trait WritableFolderStorage: Send + Sync {
    /// `None` when nothing was ever saved, or what was cannot be read.
    async fn load(&self) -> Result<Option<BTreeSet<PathBuf>>, PluginError>;
    async fn save(&self, folders: &BTreeSet<PathBuf>) -> Result<(), PluginError>;
}

#[async_trait]
pub trait PluginLoader: Send + Sync {
    async fn load(
        &self,
        plugin: &PluginManifest,
        settings: Option<&PluginSettings>,
    ) -> Result<PluginHandle, PluginError>;
    /// Ends the instance for good: the handle is retired ([`PluginHandle::retire`]) and every
    /// clone of it refuses further calls. A busy plugin is refused with [`PluginError::Busy`]
    /// and stays loaded.
    async fn unload(&self, instance: PluginHandle) -> Result<(), PluginError>;
    /// Names of the host functions this loader can link into a plugin: what a manifest's
    /// `api.hostFunctions` is checked against before the plugin is loaded.
    fn host_functions(&self) -> Vec<&'static str>;
}

#[async_trait]
pub trait PluginStorage: Send + Sync {
    async fn add(&self, extracted_plugin: ExtractedPlugin) -> Result<(), PluginError>;
    async fn list(&self) -> Result<HashMap<PluginId, Plugin>, PluginError>;
    /// Directories in the plugins folder that [`Self::list`] leaves out, with the reason, so
    /// the user can be told why such a plugin is not there.
    async fn list_skipped_dirs(&self) -> Result<Vec<SkippedPluginDir>, PluginError> {
        Ok(Vec::new())
    }
    async fn get(&self, plugin_id: &PluginId) -> Result<Plugin, PluginError>;
    /// Whether anything is installed under the id, readable or not: what has files to keep.
    async fn contains(&self, plugin_id: &PluginId) -> Result<bool, PluginError>;
    /// Whether the plugin is known to have been deleted: what it was installed in can be read,
    /// and nothing of it is there. False when in doubt, so that a disk that cannot be reached
    /// does not pass for plugins the user removed.
    async fn is_gone(&self, plugin_id: &PluginId) -> Result<bool, PluginError>;
    async fn remove(&self, plugin_id: &PluginId) -> Result<(), PluginError>;
    /// Puts the extracted plugin in place of the installed one of its id, all at once: on an
    /// error the installed plugin is as it was. The installed one, with the core's files about
    /// it, is kept aside until [`Self::discard_replaced`] or [`Self::restore_replaced`].
    async fn replace(&self, extracted_plugin: ExtractedPlugin) -> Result<(), PluginError>;
    /// Brings back the plugin [`Self::replace`] kept aside, dropping its replacement.
    async fn restore_replaced(&self, plugin_id: &PluginId) -> Result<(), PluginError>;
    /// Drops the plugin [`Self::replace`] kept aside.
    async fn discard_replaced(&self, plugin_id: &PluginId) -> Result<(), PluginError>;
    /// Reads the extracted plugin where it was unpacked, before [`Self::replace`] takes it.
    async fn read_extracted(
        &self,
        extracted_plugin: &ExtractedPlugin,
    ) -> Result<DeliveredPlugin, PluginError>;
    /// A digest of what is installed under the id: the files that say what the plugin is and
    /// may do, and what the core keeps about it. `None` when nothing is installed; a plugin that
    /// cannot be read has one all the same.
    async fn fingerprint(&self, plugin_id: &PluginId) -> Result<Option<String>, PluginError>;
    /// The text of the plugin's `README.md`, or `None` when it has none, or one that is not a
    /// plain file or is too large to show.
    async fn read_readme(&self, _plugin_id: &PluginId) -> Result<Option<String>, PluginError> {
        Ok(None)
    }
}

/// Asks the user whether a plugin may run a command, and holds the questions until they answer.
///
/// The UI side of the exchange: it learns of a question from the plugin event, reads it with
/// [`Self::pending`], and answers with [`Self::answer`].
#[async_trait]
pub trait CommandApprover: Send + Sync {
    /// Waits for the answer to `request`: the user's, or a refusal when nobody gives one in
    /// time or the question is cancelled. A command the user denied is refused again without
    /// asking until the plugin is reloaded, or the user starts what it is for
    /// ([`CommandApprovalRequest::user_action_began_at`]), which asks about it once more.
    async fn request(
        &self,
        request: CommandApprovalRequest,
    ) -> Result<CommandGrant, CommandApprovalRefusal>;

    /// The questions waiting, oldest first.
    fn pending(&self) -> Vec<PendingCommandApproval>;

    /// Gives the answer to a waiting question. "Always" for a question that allowed only "once"
    /// is refused, and the question keeps waiting.
    fn answer(&self, request_id: Uuid, answer: CommandApprovalAnswer) -> Result<(), PluginError>;

    /// Refuses what is waiting for `plugin_id` as cancelled, so the call that asked can end.
    /// Returns whether a question was waiting.
    fn cancel_plugin(&self, plugin_id: &PluginId) -> bool;

    /// Forgets what `plugin_id` was denied. Called once the plugin has really stopped, so a
    /// later start is a clean slate; a stop that was refused leaves the denials in force.
    fn forget_denials(&self, plugin_id: &PluginId);
}

#[async_trait]
pub trait PluginSettingsStorage: Send + Sync {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError>;
    async fn upsert(
        &self,
        plugin_id: &PluginId,
        settings: &PluginSettings,
    ) -> Result<(), PluginError>;

    /// The settings file as it is written, for [`Self::upsert_over`]. `None` when there is none, or
    /// it cannot be read as text.
    async fn get_text(&self, _plugin_id: &PluginId) -> Option<String> {
        None
    }

    /// As [`Self::upsert`], but it is `text` whose comments, order and unknown keys are kept, not
    /// those of the file in place. Only `settings` say what the plugin may do: anything else that
    /// `text` gives does not get into the file.
    async fn upsert_over(
        &self,
        plugin_id: &PluginId,
        _text: Option<&str>,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        self.upsert(plugin_id, settings).await
    }
}

/// Takes single entries out of a plugin's settings file as it is by then, those too that nobody
/// agreed to and [`PluginSettingsStorage::upsert`] would carry over.
#[async_trait]
pub trait PluginSettingsEditor: Send + Sync {
    /// Takes the access in `withdrawn` out of the file. A folder `agreed` lets the plugin read
    /// stays, to be read only.
    async fn withdraw_access(
        &self,
        plugin_id: &PluginId,
        withdrawn: &PluginSettings,
        agreed: &PluginSettings,
    ) -> Result<(), PluginError>;
}

#[async_trait]
pub trait PluginExtractor: Send + Sync {
    async fn extract(&self, file_path: &Path) -> Result<ExtractedPlugin, PluginProviderError>;

    /// Reads manifest and capabilities without unpacking; applies the same checks as `extract`.
    async fn read_metadata(&self, file_path: &Path)
    -> Result<ArchiveMetadata, PluginProviderError>;
}

#[async_trait]
pub trait PluginSyncService: Send + Sync {
    async fn execute(&self) -> Result<(), PluginError>;
}

#[async_trait]
pub trait PluginDisableService: Send + Sync {
    /// Ends the plugin and forgets it as enabled: it is not loaded on the next start.
    async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError>;

    /// Ends the running instance only. The plugin stays enabled, for a caller that is about to
    /// load it again, as a changed build of the plugin.
    async fn unload(&self, plugin_id: PluginId) -> Result<(), PluginError>;
}

// ── Use case ports ──

#[async_trait]
pub trait CheckForPluginUpdatesUseCasePort: Send + Sync {
    async fn execute(&self, plugin_id: &PluginId) -> Result<ProviderUpdateInfo, PluginError>;
}

#[async_trait]
pub trait EditPluginSettingsUseCasePort: Send + Sync {
    async fn execute(
        &self,
        plugin_id: PluginId,
        edit_settings: EditPluginSettings,
    ) -> Result<PluginSettings, PluginError>;
}

#[async_trait]
pub trait EnablePluginUseCasePort: Send + Sync {
    async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError>;
}

#[async_trait]
pub trait ReloadPluginUseCasePort: Send + Sync {
    async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError>;
}

#[async_trait]
pub trait GrantPluginFolderAccessUseCasePort: Send + Sync {
    async fn execute(
        &self,
        plugin_id: PluginId,
        file: PathBuf,
        dry_run: bool,
    ) -> Result<FolderAccess, PluginError>;
}

#[async_trait]
pub trait GrantPluginHostAccessUseCasePort: Send + Sync {
    async fn execute(
        &self,
        plugin_id: PluginId,
        url: String,
        dry_run: bool,
    ) -> Result<HostAccess, PluginError>;
}

#[async_trait]
pub trait GrantPluginLocalHostAccessUseCasePort: Send + Sync {
    async fn execute(
        &self,
        plugin_id: PluginId,
        url: String,
        dry_run: bool,
    ) -> Result<HostAccess, PluginError>;
}

#[async_trait]
pub trait ForceEnablePluginUseCasePort: Send + Sync {
    async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError>;
}

#[async_trait]
pub trait GetPluginApiVersionUseCasePort: Send + Sync {
    async fn execute(&self) -> Result<semver::Version, PluginError>;
}

#[async_trait]
pub trait GetPluginDtoUseCasePort: Send + Sync {
    async fn execute(&self, plugin_id: PluginId) -> Result<PluginDto, PluginError>;
}

#[async_trait]
pub trait GetPluginReadmeUseCasePort: Send + Sync {
    async fn execute(&self, plugin_id: PluginId) -> Result<Option<String>, PluginError>;
}

#[async_trait]
pub trait GetPluginSettingsUseCasePort: Send + Sync {
    async fn execute(&self, plugin_id: PluginId) -> Result<PluginSettingsView, PluginError>;
}

#[async_trait]
pub trait ImportPluginUseCasePort: Send + Sync {
    /// Installs a local archive over the plugin of its id, or anew. `expected_sha256` and
    /// `replaces_token` are those the preview gave: the import fails with
    /// `ArchiveChangedSincePreview` or `ReplacedPluginChanged` when either no longer holds.
    async fn execute(
        &self,
        path: PathBuf,
        expected_sha256: &str,
        replaces_token: Option<&str>,
    ) -> Result<PluginInstallOutcome, PluginError>;
}

#[async_trait]
pub trait PreviewPluginImportUseCasePort: Send + Sync {
    /// Reads a local archive without installing anything.
    async fn execute(&self, path: PathBuf) -> Result<PluginImportPreview, PluginError>;
}

#[async_trait]
pub trait ListPluginsDtoUseCasePort: Send + Sync {
    async fn execute(&self) -> Result<Vec<PluginDto>, PluginError>;
}

#[async_trait]
pub trait ListSkippedPluginDirsUseCasePort: Send + Sync {
    async fn execute(&self) -> Result<Vec<SkippedPluginDir>, PluginError>;
}

#[async_trait]
pub trait RemovePluginUseCasePort: Send + Sync {
    async fn execute(&self, plugin_id: PluginId) -> Result<(), PluginError>;
}

#[async_trait]
pub trait UpdatePluginUseCasePort: Send + Sync {
    /// Installs over the plugin the release `PreviewPluginUpdateUseCasePort` showed, and remembers
    /// its source as where the plugin came from. Fails with `ArchiveChangedSincePreview` if the
    /// archive or the repository is not the one shown, and with `ReplacedPluginChanged` if the
    /// installed plugin or the source it records is not.
    async fn execute(
        &self,
        plugin_id: &PluginId,
        update: &ConfirmedPluginUpdate,
    ) -> Result<PluginInstallOutcome, PluginError>;
}

#[async_trait]
pub trait PreviewPluginUpdateUseCasePort: Send + Sync {
    /// Reads the archive of release `tag` from the plugin's recorded source and compares what it
    /// asks for with the installed version. An archive of another plugin is `IdMismatch`; an
    /// installed plugin that changes meanwhile is `ReplacedPluginChanged`.
    async fn execute(
        &self,
        plugin_id: &PluginId,
        tag: &str,
    ) -> Result<PluginUpdatePreview, PluginError>;
}

#[async_trait]
pub trait PreviewPluginPermissionsUseCasePort: Send + Sync {
    /// What an installed plugin may do, to be shown before the user agrees to it.
    async fn execute(&self, plugin_id: &PluginId) -> Result<PluginPermissionsPreview, PluginError>;
}

#[async_trait]
pub trait ConfirmPluginPermissionsUseCasePort: Send + Sync {
    /// Remembers that the user agreed to what the preview showed. Fails with
    /// `ReplacedPluginChanged` if the plugin's files are no longer the ones `token` stands for.
    async fn execute(&self, plugin_id: &PluginId, token: &str) -> Result<(), PluginError>;
}

#[async_trait]
pub trait DeclineNewPluginAccessUseCasePort: Send + Sync {
    /// Takes the access the preview showed as new out of the plugin's settings, which leaves the
    /// plugin with what the user has agreed to. Fails with `ReplacedPluginChanged` as
    /// [`ConfirmPluginPermissionsUseCasePort`] does, and with `PermissionsNotConfirmed` when the
    /// plugin itself asks for more: that is not in the settings to be taken out.
    async fn execute(&self, plugin_id: &PluginId, token: &str) -> Result<(), PluginError>;
}

#[async_trait]
pub trait InstallPluginFromProviderUseCasePort: Send + Sync {
    /// `identifier` is the preview's, which is what the provider calls the plugin, and not what
    /// the user entered; so is `repository_id`. Fails with `ArchiveChangedSincePreview` if the
    /// provider by now calls it something else, another repository has taken the name or the
    /// archive does not hash to `expected_sha256` (hex, case-insensitive), and with
    /// `ReplacedPluginChanged` if the plugin of the same id is no longer as the preview showed
    /// it, `replaces_token` being the preview's.
    /// Returns whether the launcher took the plugin up.
    async fn execute(
        &self,
        source_type: PluginSourceType,
        identifier: &str,
        repository_id: &str,
        tag: &str,
        expected_sha256: &str,
        replaces_token: Option<&str>,
    ) -> Result<PluginInstallOutcome, PluginError>;
}

#[async_trait]
pub trait PreviewPluginReleaseUseCasePort: Send + Sync {
    /// Reads the archive of release `tag`, one of those `ListPluginReleasesUseCasePort` gives,
    /// without installing anything.
    async fn execute(
        &self,
        source_type: PluginSourceType,
        identifier: &str,
        tag: &str,
    ) -> Result<PluginInstallPreview, PluginError>;
}

#[async_trait]
pub trait ListPluginReleasesUseCasePort: Send + Sync {
    /// The releases that can be installed, without downloading any archive.
    async fn execute(
        &self,
        source_type: PluginSourceType,
        identifier: &str,
    ) -> Result<PluginReleaseListing, PluginError>;
}
