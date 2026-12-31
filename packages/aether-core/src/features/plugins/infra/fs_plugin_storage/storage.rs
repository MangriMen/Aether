use std::{
    collections::{HashMap, HashSet},
    ffi::{OsStr, OsString},
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;
use tokio::{io::AsyncReadExt, sync::Mutex};
use tracing::{error, warn};

use crate::shared::limits::MAX_PLUGIN_README_BYTES;
use crate::{
    features::{
        instance::PluginId,
        plugins::{
            DeliveredPlugin, ExtractedPlugin, LoadConfig, ManifestError, Plugin,
            PluginCapabilities, PluginContent, PluginError, PluginManifest, PluginState,
            PluginStateReason, PluginStorage, PluginVerificationStorage, SkippedPluginDir,
            SkippedPluginDirReason,
        },
        settings::{LocationInfo, PLUGIN_SETTINGS_FILE_NAME},
    },
    shared::{
        hash::{
            HashAlgorithm,
            infra::{hash_file_hex_async, sha256_async, sha256_hex},
        },
        io::domain::IoError,
        io::infra::{
            copy_dir_all, create_dir_all, read_async, read_dir, read_json_async, remove_dir_all,
            rename,
        },
    },
};

use super::{
    super::{
        fs_plugin_source_storage::SOURCE_FILE_NAME,
        fs_plugin_verification_storage::VERIFICATION_FILE_NAME, plugin_utils::hash_failed,
    },
    FsPluginStorageConstants,
};

/// Files the core keeps in a plugin's directory about the plugin. A plugin's archive must never
/// bring its own: `settings.toml` would grant it folders and hosts the user never gave,
/// `verification.json` would pass a local build for a verified release, and `source.json` would
/// point its updates at another source.
const CORE_FILE_NAMES: [&str; 3] = [
    PLUGIN_SETTINGS_FILE_NAME,
    VERIFICATION_FILE_NAME,
    SOURCE_FILE_NAME,
];

/// Whether there is anything at `path`. A link counts even when what it points to cannot be
/// reached: the plugin it stands for has not been deleted.
async fn is_there(path: &Path) -> Result<bool, PluginError> {
    match tokio::fs::symlink_metadata(path).await {
        Ok(_) => Ok(true),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(err) => Err(IoError::from(err).into()),
    }
}

/// Copy an unpacked plugin into its directory, leaving out the core's own files.
///
/// Matched case-insensitively: on Windows and macOS `Settings.TOML` is the same file. Every
/// install path (provider release, local import, update) adds a plugin through here, so this is
/// the one place the rule has to hold.
fn copy_plugin_files(source: &Path, target: &Path, plugin_id: &PluginId) -> Result<(), IoError> {
    std::fs::create_dir_all(target)?;

    // What the target already holds, by the exact names it lists.
    let listed = std::fs::read_dir(target)?
        .map(|entry| entry.map(|entry| entry.file_name()))
        .collect::<Result<HashSet<_>, _>>()?;

    for entry in std::fs::read_dir(source)? {
        let entry = entry?;
        let name = entry.file_name();

        let is_core_file = name.to_str().is_some_and(|name| {
            CORE_FILE_NAMES
                .iter()
                .any(|core| name.eq_ignore_ascii_case(core))
        });
        if is_core_file {
            warn!(
                "Plugin '{plugin_id}' brings its own '{}', which belongs to the launcher; left out",
                name.to_string_lossy()
            );
            continue;
        }

        let target_path = target.join(&name);
        // A name the target does not list but resolves is one the file system treats as another
        // (a case-insensitive one folds more than ASCII: `ſettings.toml` is `settings.toml`
        // on APFS), so copying would write over that file, which may be a core's.
        if !listed.contains(&name) && target_path.exists() {
            warn!(
                "Plugin '{plugin_id}' brings '{}', which this file system takes for a file \
                 already there; left out",
                name.to_string_lossy()
            );
            continue;
        }

        let file_type = entry.file_type()?;
        // A link would be followed, bringing in whatever it points at.
        if file_type.is_symlink() {
            warn!(
                "Plugin '{plugin_id}' brings '{}', which is a symbolic link; left out",
                name.to_string_lossy()
            );
            continue;
        }

        if file_type.is_dir() {
            copy_dir_all(entry.path(), target_path)?;
        } else {
            std::fs::copy(entry.path(), target_path)?;
        }

        remove_new_core_files(target, plugin_id, &listed)?;
    }

    Ok(())
}

/// Takes out of `target` a core file that a copied entry has just made appear: the name check
/// by [`CORE_FILE_NAMES`] is ASCII only, and the file system decides what else is the same name.
/// A core file `target` listed before the copy is not touched.
fn remove_new_core_files(
    target: &Path,
    plugin_id: &PluginId,
    listed: &HashSet<OsString>,
) -> Result<(), IoError> {
    for core in CORE_FILE_NAMES {
        let path = target.join(core);
        if listed.contains(OsStr::new(core)) || !path.exists() {
            continue;
        }

        warn!(
            "Plugin '{plugin_id}' brings a file this file system takes for its own '{core}', \
             which belongs to the launcher; left out"
        );
        if path.is_dir() {
            std::fs::remove_dir_all(&path)?;
        } else {
            std::fs::remove_file(&path)?;
        }
    }

    Ok(())
}

/// A blocking copy, off the async workers. The extracted plugin goes along: its temporary
/// directory lives until the copy is done, and is removed there too.
async fn copy_extracted(
    extracted_plugin: ExtractedPlugin,
    target_dir: PathBuf,
) -> Result<(), IoError> {
    tokio::task::spawn_blocking(move || {
        let PluginContent::Filesystem { temp_dir } = &extracted_plugin.content;
        copy_plugin_files(temp_dir.path(), &target_dir, &extracted_plugin.plugin_id)
    })
    .await
    .map_err(|err| IoError::from(std::io::Error::other(err)))?
}

async fn remove_dir_if_present(dir: &Path) -> Result<(), IoError> {
    match remove_dir_all(dir).await {
        Err(IoError::IoPathError { source, .. })
            if source.kind() == std::io::ErrorKind::NotFound =>
        {
            Ok(())
        }
        result => result,
    }
}

/// The sha256 of each file, in order; a file that is not there is told from an empty one.
async fn digests_of(files: &[PathBuf]) -> Result<String, IoError> {
    let mut digests = String::new();
    for path in files {
        match hash_file_hex_async(HashAlgorithm::Sha256, path).await {
            Ok(digest) => digests.push_str(&digest),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
            Err(err) => return Err(IoError::with_path(err, path)),
        }
        digests.push(';');
    }
    Ok(digests)
}

/// The directories a replacement keeps beside the plugin's own start with a dot, which no
/// plugin id does.
fn is_side_dir(name: &std::ffi::OsStr) -> bool {
    name.to_str().is_some_and(|name| name.starts_with('.'))
}

/// The name a plugin's description goes by, matched case-insensitively.
const README_FILE_NAME: &str = "README.md";

/// The text of the README in `dir`, or `None` when there is none or it must not be shown.
///
/// Only a plain file counts: a link could lead anywhere on the disk, and a directory of that
/// name is none. A larger file is left out (read only up to the limit, the size a file reports
/// can change under the read), and text that is not UTF-8 is read as lossy.
async fn read_readme_in(dir: &Path) -> Result<Option<String>, IoError> {
    let mut entries = match tokio::fs::read_dir(dir).await {
        Ok(entries) => entries,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(err) => return Err(IoError::with_path(err, dir)),
    };

    // Of the files that differ only in case (on a case-sensitive file system) the same one every time.
    let mut candidates = Vec::new();
    while let Some(entry) = entries.next_entry().await.map_err(IoError::from)? {
        let name = entry.file_name();
        if name
            .to_str()
            .is_some_and(|name| name.eq_ignore_ascii_case(README_FILE_NAME))
        {
            candidates.push(name);
        }
    }
    candidates.sort();
    let Some(name) = candidates.into_iter().next() else {
        return Ok(None);
    };

    let path = dir.join(&name);
    let metadata = tokio::fs::symlink_metadata(&path)
        .await
        .map_err(|err| IoError::with_path(err, &path))?;
    if !metadata.is_file() {
        warn!("'{}' is not a plain file, no README shown", path.display());
        return Ok(None);
    }

    let file = tokio::fs::File::open(&path)
        .await
        .map_err(|err| IoError::with_path(err, &path))?;
    let mut bytes = Vec::new();
    file.take(MAX_PLUGIN_README_BYTES + 1)
        .read_to_end(&mut bytes)
        .await
        .map_err(|err| IoError::with_path(err, &path))?;
    if bytes.len() as u64 > MAX_PLUGIN_README_BYTES {
        warn!(
            "'{}' is larger than {MAX_PLUGIN_README_BYTES} bytes, no README shown",
            path.display()
        );
        return Ok(None);
    }

    Ok(Some(String::from_utf8_lossy(&bytes).into_owned()))
}

pub struct FsPluginStorage {
    location_info: Arc<LocationInfo>,
    verification_storage: Arc<dyn PluginVerificationStorage>,
    constants: FsPluginStorageConstants,
    /// The plugins put in place whose earlier version may still be needed back. A listing settles
    /// a copy left aside only with this locked, and none of these.
    being_replaced: Mutex<HashSet<PluginId>>,
}

impl FsPluginStorage {
    pub fn new(
        location_info: Arc<LocationInfo>,
        verification_storage: Arc<dyn PluginVerificationStorage>,
        constants: Option<FsPluginStorageConstants>,
    ) -> Self {
        Self {
            location_info,
            verification_storage,
            constants: constants.unwrap_or_default(),
            being_replaced: Mutex::default(),
        }
    }

    /// Beside the plugin's directory, so that moving it in place is a rename on one file system.
    fn staged_dir(&self, plugin_id: &PluginId) -> PathBuf {
        self.location_info
            .plugins_dir()
            .join(format!(".{plugin_id}.staged"))
    }

    fn replaced_dir(&self, plugin_id: &PluginId) -> PathBuf {
        self.location_info
            .plugins_dir()
            .join(format!(".{plugin_id}.replaced"))
    }

    /// Where the plugin in place goes for the moment a restore puts the replaced one back.
    fn trash_dir(&self, plugin_id: &PluginId) -> PathBuf {
        self.location_info
            .plugins_dir()
            .join(format!(".{plugin_id}.trash"))
    }

    fn get_manifest_path(&self, dir: &Path) -> PathBuf {
        dir.join(self.constants.manifest_filename)
    }

    fn get_capabilities_path(&self, dir: &Path) -> PathBuf {
        dir.join(self.constants.capabilities_filename)
    }

    async fn load_manifest(&self, dir: &Path) -> Result<PluginManifest, PluginError> {
        let dto: aether_core_plugin_api::v0::PluginManifestDto =
            read_json_async(&self.get_manifest_path(dir)).await?;
        Ok(dto.try_into()?)
    }

    async fn load_capabilities(
        &self,
        dir: &Path,
    ) -> Result<Option<PluginCapabilities>, PluginError> {
        let dto: Option<super::super::PluginCapabilitiesV1> =
            read_json_async(&self.get_capabilities_path(dir))
                .await
                .map(Some)
                .or_else(|e| {
                    if let Some(io_error) = match &e {
                        IoError::IoPathError { source, .. } | IoError::IoError(source) => {
                            Some(source)
                        }
                        _ => None,
                    } && io_error.kind() == std::io::ErrorKind::NotFound
                    {
                        return Ok(None);
                    }
                    Err(e)
                })?;

        let Some(dto) = dto else {
            return Ok(None);
        };

        let capabilities = PluginCapabilities::try_from(dto)?;
        capabilities.validate()?;

        Ok(Some(capabilities))
    }

    /// Absolute path of the binary a plugin is loaded from, per its manifest.
    fn binary_path(dir: &Path, manifest: &PluginManifest) -> PathBuf {
        let LoadConfig::Extism {
            file: relative_file_path,
            ..
        } = &manifest.load;

        dir.join(relative_file_path.as_path())
    }

    /// Of all that decides what the plugin does: its binary, manifest and capabilities.
    async fn calc_hash(
        &self,
        dir: &Path,
        manifest: &PluginManifest,
    ) -> Result<String, PluginError> {
        let binary = Self::binary_path(dir, manifest);
        let wasm = hash_file_hex_async(HashAlgorithm::Sha256, &binary)
            .await
            .map_err(|err| IoError::with_path(err, &binary))?;
        let described =
            digests_of(&[self.get_manifest_path(dir), self.get_capabilities_path(dir)]).await?;

        Ok(sha256_hex(format!("{described}{wasm}").as_bytes()))
    }

    async fn load_from_dir(&self, dir: &Path) -> Result<Plugin, PluginError> {
        let manifest = self.load_manifest(dir).await?;
        let capabilities = self.load_capabilities(dir).await?;
        let hash = self.calc_hash(dir, &manifest).await?;
        // An unreadable record lists the plugin as unverified rather than hiding it, so the user
        // can still see and reinstall it. Loading reads the record again and refuses it.
        let verified = match self.verification_storage.get(&manifest.metadata.id).await {
            Ok(verification) => verification.is_some(),
            Err(err) => {
                warn!(
                    "Verification record of plugin '{}' is unreadable, listing it as unverified: {err}",
                    manifest.metadata.id
                );
                false
            }
        };

        Ok(Plugin {
            manifest,
            capabilities,
            hash,
            verified,
            state: PluginState::NotLoaded,
        })
    }
}

/// What the plugins folder holds: the plugins that could be read, and the directories that
/// could not be, with the reason.
struct Scan {
    plugins: HashMap<PluginId, Plugin>,
    skipped: Vec<SkippedPluginDir>,
}

impl FsPluginStorage {
    async fn scan(&self) -> Result<Scan, PluginError> {
        let plugins_dir = self.location_info.plugins_dir();
        let mut scan = Scan {
            plugins: HashMap::new(),
            skipped: Vec::new(),
        };

        if !plugins_dir.exists() {
            return Ok(scan);
        }

        self.settle_replaced(&plugins_dir).await?;

        let mut dir_entries = read_dir(&plugins_dir).await?;

        while let Some(dir_entry) = dir_entries.next_entry().await.map_err(IoError::from)? {
            let path = dir_entry.path();

            // A replacement under way or cut off: a copy of a plugin listed under its own name,
            // which must not be loaded in its place.
            let file_name = dir_entry.file_name();
            if is_side_dir(&file_name) {
                continue;
            }

            // A plugin is a directory, or a link to one; a file beside them is none of the launcher's
            // business.
            if !tokio::fs::metadata(&path)
                .await
                .is_ok_and(|meta| meta.is_dir())
            {
                continue;
            }

            let dir_name = file_name.to_string_lossy().into_owned();

            // Every operation on a plugin finds it by `plugins/<id>`: a directory whose name is
            // no id is not one the launcher put there, and could not be reached as a plugin.
            let Some(dir_id) = file_name
                .to_str()
                .and_then(|name| PluginId::try_from(name).ok())
            else {
                warn!(
                    "Skipping '{}' in the plugins folder: its name is not a plugin id",
                    path.display()
                );
                scan.skipped.push(SkippedPluginDir {
                    dir_name,
                    reason: SkippedPluginDirReason::InvalidName,
                });
                continue;
            };

            let loaded = match self.load_from_dir(&path).await {
                Err(PluginError::Manifest(err @ ManifestError::ReservedPluginId)) => {
                    self.load_refused_from_dir(&path, dir_id.clone(), err).await
                }
                other => other,
            };

            match loaded {
                Ok(plugin) => {
                    // Of two folders naming one plugin, the one named after it: every other
                    // operation reads that one.
                    let id = plugin.manifest.metadata.id.clone();
                    if id == dir_id || !scan.plugins.contains_key(&id) {
                        scan.plugins.insert(id, plugin);
                    }
                }
                Err(e) => {
                    warn!("Failed to load plugin from '{}': {}", path.display(), e);
                    scan.skipped.push(SkippedPluginDir {
                        dir_name,
                        reason: SkippedPluginDirReason::LoadFailed { error: Arc::new(e) },
                    });
                }
            }
        }

        Ok(scan)
    }

    /// Settles the copies a replacement left aside, so that a process killed in the middle of
    /// one does not lose the plugin. That of a replacement under way is not touched: until it is
    /// over, it may have to be put back. Of the others:
    ///
    /// - No plugin in place, and a complete one aside: the replacement was cut off between its
    ///   two renames (the only moment the plugin is not in place), so the aside copy goes back.
    /// - A plugin in place whose update was completed (the source record is the last file
    ///   written), and one aside: the copy aside is only disk space, and goes.
    /// - Anything else was cut off after the new files were in place and before they were
    ///   complete: the copy aside is the only whole one, and stays.
    async fn settle_replaced(&self, plugins_dir: &Path) -> Result<(), PluginError> {
        let mut dir_entries = read_dir(plugins_dir).await?;

        while let Some(dir_entry) = dir_entries.next_entry().await.map_err(IoError::from)? {
            let file_name = dir_entry.file_name();
            let Some(plugin_id) = file_name
                .to_str()
                .and_then(|name| name.strip_prefix('.')?.strip_suffix(".replaced"))
                .and_then(|id| PluginId::try_from(id).ok())
            else {
                continue;
            };

            // Until this copy is settled, so that no replacement begins in the middle of it.
            let being_replaced = self.being_replaced.lock().await;
            if being_replaced.contains(&plugin_id) {
                continue;
            }

            let replaced_dir = dir_entry.path();
            let target_dir = self.location_info.plugin_dir(&plugin_id);

            let result = if !target_dir.exists() {
                if self.get_manifest_path(&replaced_dir).is_file() {
                    warn!(
                        "Plugin '{plugin_id}' was left aside by an update that was cut off;                          putting it back"
                    );
                    rename(&replaced_dir, &target_dir).await
                } else {
                    Ok(())
                }
            } else if self.is_completely_replaced(&target_dir) {
                remove_dir_if_present(&replaced_dir).await
            } else {
                Ok(())
            };

            if let Err(err) = result {
                warn!("Could not settle the copy of plugin '{plugin_id}' left aside: {err}");
            }
        }

        Ok(())
    }

    /// Whether the plugin in `dir` holds what completing an update writes: the manifest, and
    /// the source record, which is written last.
    fn is_completely_replaced(&self, dir: &Path) -> bool {
        self.get_manifest_path(dir).is_file() && dir.join(SOURCE_FILE_NAME).is_file()
    }

    /// A plugin whose manifest names the reserved id (see [`PluginMetadata::validate_id`]) is
    /// listed as `Failed` with the reason, rather than left out: the user sees it is there, why
    /// it does not run, and can remove it. It never loads: enabling checks the id again.
    ///
    /// Only when the id is the name of its directory, `dir_id`, which is the key the plugin is
    /// listed under and the path every operation on it builds; any other plugin stays unlisted.
    ///
    /// [`PluginMetadata::validate_id`]: crate::features::plugins::PluginMetadata::validate_id
    async fn load_refused_from_dir(
        &self,
        dir: &Path,
        dir_id: PluginId,
        refusal: ManifestError,
    ) -> Result<Plugin, PluginError> {
        const STAND_IN_ID: &str = "refused-id";

        let mut dto: aether_core_plugin_api::v0::PluginManifestDto =
            read_json_async(&self.get_manifest_path(dir)).await?;
        if dto.metadata.id != dir_id.as_str() {
            return Err(refusal.into());
        }

        // The rest of the manifest is read as usual, so only the id is taken as it is.
        STAND_IN_ID.clone_into(&mut dto.metadata.id);
        let mut manifest = PluginManifest::try_from(dto)?;
        manifest.metadata.id = dir_id;

        Ok(Plugin {
            hash: self.calc_hash(dir, &manifest).await.unwrap_or_default(),
            manifest,
            capabilities: None,
            verified: false,
            state: PluginState::Failed(PluginStateReason::InvalidManifest { error: refusal }),
        })
    }

    async fn put_in_place(&self, extracted_plugin: ExtractedPlugin) -> Result<(), PluginError> {
        let plugin_id = extracted_plugin.plugin_id.clone();
        let target_dir = self.location_info.plugin_dir(&plugin_id);
        let staged_dir = self.staged_dir(&plugin_id);
        let replaced_dir = self.replaced_dir(&plugin_id);

        // Leftovers of a replacement that was cut off. Cut off between its two renames, it left
        // the installed plugin only aside: that copy is put back, not thrown away.
        if !target_dir.exists() && replaced_dir.exists() {
            rename(&replaced_dir, &target_dir).await?;
        }
        remove_dir_if_present(&staged_dir).await?;
        remove_dir_if_present(&replaced_dir).await?;

        // The new files are copied in full before the installed plugin is touched; from then on
        // only renames within `plugins/`, which either happen or leave the directory as it was.
        create_dir_all(&staged_dir).await?;
        if let Err(err) = copy_extracted(extracted_plugin, staged_dir.clone()).await {
            remove_dir_if_present(&staged_dir).await.ok();
            return Err(err.into());
        }

        // Nothing installed yet: the plugin is simply put in place, with nothing to keep aside.
        if target_dir.exists()
            && let Err(err) = rename(&target_dir, &replaced_dir).await
        {
            remove_dir_if_present(&staged_dir).await.ok();
            return Err(err.into());
        }

        if let Err(err) = rename(&staged_dir, &target_dir).await {
            if let Err(restore_err) = rename(&replaced_dir, &target_dir).await {
                error!(
                    "Plugin '{plugin_id}' could not be put back after a failed replacement; it is \
                     left in '{}': {restore_err}",
                    replaced_dir.display()
                );
            }
            remove_dir_if_present(&staged_dir).await.ok();
            return Err(err.into());
        }

        Ok(())
    }

    async fn put_back(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        let target_dir = self.location_info.plugin_dir(plugin_id);
        let replaced_dir = self.replaced_dir(plugin_id);

        if !replaced_dir.exists() {
            warn!("No earlier version of plugin '{plugin_id}' is kept, none is put back");
            return Ok(());
        }

        // The plugin in place is moved aside, not deleted, before the old one takes its place:
        // cut off in between, a plugin is still on disk, and a failed second rename puts it back.
        let trash_dir = self.trash_dir(plugin_id);
        remove_dir_if_present(&trash_dir).await?;
        let moved_aside = target_dir.exists();
        if moved_aside {
            rename(&target_dir, &trash_dir).await?;
        }

        if let Err(err) = rename(&replaced_dir, &target_dir).await {
            if moved_aside && let Err(back_err) = rename(&trash_dir, &target_dir).await {
                error!(
                    "Plugin '{plugin_id}' could not be put back after a failed restore; it is \
                     left in '{}': {back_err}",
                    trash_dir.display()
                );
            }
            return Err(err.into());
        }

        if let Err(err) = remove_dir_if_present(&trash_dir).await {
            warn!(
                "The update of plugin '{plugin_id}' that was undone was left in '{}': {err}",
                trash_dir.display()
            );
        }

        Ok(())
    }

    /// The replacement of the plugin is over, whichever version is in place.
    async fn end_replacement(&self, plugin_id: &PluginId) {
        self.being_replaced.lock().await.remove(plugin_id);
    }
}

#[async_trait]
impl PluginStorage for FsPluginStorage {
    async fn add(&self, extracted_plugin: ExtractedPlugin) -> Result<(), PluginError> {
        let target_dir = self.location_info.plugin_dir(&extracted_plugin.plugin_id);
        create_dir_all(&target_dir).await?;

        Ok(copy_extracted(extracted_plugin, target_dir).await?)
    }

    async fn replace(&self, extracted_plugin: ExtractedPlugin) -> Result<(), PluginError> {
        let plugin_id = extracted_plugin.plugin_id.clone();
        self.being_replaced.lock().await.insert(plugin_id.clone());

        let result = self.put_in_place(extracted_plugin).await;
        if result.is_err() {
            self.end_replacement(&plugin_id).await;
        }
        result
    }

    async fn restore_replaced(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        let result = self.put_back(plugin_id).await;
        self.end_replacement(plugin_id).await;
        result
    }

    async fn discard_replaced(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        let result = remove_dir_if_present(&self.replaced_dir(plugin_id)).await;
        self.end_replacement(plugin_id).await;
        Ok(result?)
    }

    async fn list(&self) -> Result<HashMap<PluginId, Plugin>, PluginError> {
        Ok(self.scan().await?.plugins)
    }

    async fn list_skipped_dirs(&self) -> Result<Vec<SkippedPluginDir>, PluginError> {
        let mut skipped = self.scan().await?.skipped;
        skipped.sort_by(|a, b| a.dir_name.cmp(&b.dir_name));
        Ok(skipped)
    }

    async fn get(&self, plugin_id: &PluginId) -> Result<Plugin, PluginError> {
        let plugin_dir = self.location_info.plugin_dir(plugin_id);
        self.load_from_dir(&plugin_dir).await
    }

    async fn contains(&self, plugin_id: &PluginId) -> Result<bool, PluginError> {
        let plugin_dir = self.location_info.plugin_dir(plugin_id);
        // A replacement renames the plugin aside and then the new one in: looking at the
        // directory again after the set-aside one leaves no moment at which neither is seen.
        Ok(is_there(&plugin_dir).await?
            || is_there(&self.replaced_dir(plugin_id)).await?
            || is_there(&plugin_dir).await?)
    }

    async fn is_gone(&self, plugin_id: &PluginId) -> Result<bool, PluginError> {
        // Without the plugins folder nothing can be said about what was in it.
        drop(read_dir(&self.location_info.plugins_dir()).await?);
        Ok(!self.contains(plugin_id).await?)
    }

    async fn remove(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        let plugin_dir = self.location_info.plugin_dir(plugin_id);
        self.end_replacement(plugin_id).await;

        // The copies of an update stay behind otherwise, and `settle_replaced` would put the
        // removed plugin back from `.replaced` at the next listing.
        for side_dir in [
            self.staged_dir(plugin_id),
            self.replaced_dir(plugin_id),
            self.trash_dir(plugin_id),
        ] {
            remove_dir_if_present(&side_dir).await?;
        }

        if !plugin_dir.exists() {
            return Ok(());
        }

        remove_dir_all(plugin_dir).await?;

        Ok(())
    }

    async fn fingerprint(&self, plugin_id: &PluginId) -> Result<Option<String>, PluginError> {
        if !self.contains(plugin_id).await? {
            return Ok(None);
        }

        let dir = self.location_info.plugin_dir(plugin_id);
        let mut files = vec![
            self.get_manifest_path(&dir),
            self.get_capabilities_path(&dir),
        ];
        files.extend(CORE_FILE_NAMES.iter().map(|name| dir.join(name)));
        // A manifest that cannot be read names no binary; its own bytes are still covered.
        if let Ok(manifest) = self.load_manifest(&dir).await {
            files.push(Self::binary_path(&dir, &manifest));
        }

        Ok(Some(sha256_hex(digests_of(&files).await?.as_bytes())))
    }

    async fn read_extracted(
        &self,
        extracted_plugin: &ExtractedPlugin,
    ) -> Result<DeliveredPlugin, PluginError> {
        let PluginContent::Filesystem { temp_dir } = &extracted_plugin.content;
        let dir = temp_dir.path();
        let plugin = self.load_from_dir(dir).await?;
        let wasm = read_async(Self::binary_path(dir, &plugin.manifest)).await?;

        Ok(DeliveredPlugin {
            wasm_sha256: sha256_async(wasm).await.map_err(|err| hash_failed(&err))?,
            readme: read_readme_in(dir).await?,
            plugin,
        })
    }

    async fn read_readme(&self, plugin_id: &PluginId) -> Result<Option<String>, PluginError> {
        Ok(read_readme_in(&self.location_info.plugin_dir(plugin_id)).await?)
    }
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;
    use crate::features::plugins::infra::FsPluginVerificationStorage;

    const MANIFEST: &str = r#"{
        "metadata": {
            "id": "test-plugin",
            "name": "Test Plugin",
            "version": "0.1.0",
            "description": null,
            "authors": [],
            "license": null
        },
        "runtime": { "allowedHosts": [], "allowedPaths": [] },
        "load": { "type": "extism", "file": "plugin.wasm", "memoryLimit": null },
        "api": { "version": "*" }
    }"#;

    struct Fixture {
        _temp: TempDir,
        location_info: Arc<LocationInfo>,
        storage: FsPluginStorage,
    }

    impl Fixture {
        /// `test-plugin` 0.1.0 installed, with a settings file of the core's.
        fn installed() -> Self {
            let temp = TempDir::new().unwrap();
            let location_info = Arc::new(LocationInfo::new(
                temp.path().join("settings"),
                temp.path().join("config"),
            ));
            write_plugin(&location_info.plugin_dir(&test_plugin()), "0.1.0");
            std::fs::write(
                location_info.plugin_settings(&test_plugin()),
                b"allowed_hosts = []\n",
            )
            .unwrap();
            let storage = storage_in(&location_info);
            Self {
                _temp: temp,
                location_info,
                storage,
            }
        }

        fn storage_of_next_start(&self) -> FsPluginStorage {
            storage_in(&self.location_info)
        }

        fn plugin_dir(&self) -> PathBuf {
            self.location_info.plugin_dir(&test_plugin())
        }

        fn plugins_dir_entries(&self) -> Vec<String> {
            std::fs::read_dir(self.location_info.plugins_dir())
                .unwrap()
                .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
                .collect()
        }
    }

    fn storage_in(location_info: &Arc<LocationInfo>) -> FsPluginStorage {
        FsPluginStorage::new(
            Arc::clone(location_info),
            Arc::new(FsPluginVerificationStorage::new(Arc::clone(location_info))),
            None,
        )
    }

    fn write_plugin(dir: &Path, version: &str) {
        std::fs::create_dir_all(dir).unwrap();
        std::fs::write(
            dir.join("manifest.json"),
            MANIFEST.replace("0.1.0", version),
        )
        .unwrap();
        std::fs::write(dir.join("plugin.wasm"), version).unwrap();
    }

    #[tokio::test]
    async fn should_count_a_plugin_as_installed_while_only_its_replaced_copy_is_left() {
        let fixture = Fixture::installed();
        let replaced = fixture.storage.replaced_dir(&test_plugin());
        std::fs::rename(fixture.plugin_dir(), replaced).unwrap();

        assert!(fixture.storage.contains(&test_plugin()).await.unwrap());
        assert!(!fixture.storage.is_gone(&test_plugin()).await.unwrap());
    }

    #[tokio::test]
    async fn should_count_a_plugin_as_gone_only_when_the_plugins_folder_can_be_read() {
        let fixture = Fixture::installed();
        std::fs::remove_dir_all(fixture.plugin_dir()).unwrap();
        assert!(fixture.storage.is_gone(&test_plugin()).await.unwrap());

        std::fs::remove_dir_all(fixture.location_info.plugins_dir()).unwrap();

        assert!(fixture.storage.is_gone(&test_plugin()).await.is_err());
    }

    fn write_plugin_with_id(dir: &Path, id: &str) {
        std::fs::create_dir_all(dir).unwrap();
        std::fs::write(
            dir.join("manifest.json"),
            MANIFEST.replace("\"test-plugin\"", &format!("{id:?}")),
        )
        .unwrap();
        std::fs::write(dir.join("plugin.wasm"), "0.1.0").unwrap();
    }

    fn extracted(version: &str) -> ExtractedPlugin {
        let temp_dir = TempDir::new().unwrap();
        write_plugin(temp_dir.path(), version);
        let dto: aether_core_plugin_api::v0::PluginManifestDto =
            serde_json::from_str(&MANIFEST.replace("0.1.0", version)).unwrap();
        ExtractedPlugin {
            plugin_id: test_plugin(),
            manifest: dto.try_into().unwrap(),
            content: PluginContent::Filesystem { temp_dir },
        }
    }

    fn test_plugin() -> PluginId {
        PluginId::from_static("test-plugin")
    }

    #[tokio::test]
    async fn should_list_the_plugin_as_failed_when_its_id_is_reserved() {
        let fixture = Fixture::installed();
        let id = PluginId::from_static("aether");
        write_plugin_with_id(&fixture.location_info.plugin_dir(&id), "aether");

        let plugins = fixture.storage.list().await.unwrap();

        let plugin = plugins.get(&id).expect("the plugin stays listed");
        assert_eq!(plugin.manifest.metadata.id, id);
        assert!(matches!(
            &plugin.state,
            PluginState::Failed(PluginStateReason::InvalidManifest { .. })
        ));
        assert!(plugins.contains_key(&test_plugin()));
    }

    #[tokio::test]
    async fn should_skip_a_directory_when_its_name_is_not_a_plugin_id() {
        let fixture = Fixture::installed();
        // Skipped by the name alone, even with a manifest that would be accepted.
        for (name, id) in [("Packwiz", "packwiz"), ("My Plugin", "My Plugin")] {
            write_plugin_with_id(&fixture.location_info.plugins_dir().join(name), id);
        }

        let plugins = fixture.storage.list().await.unwrap();

        assert_eq!(plugins.len(), 1);
        assert!(plugins.contains_key(&test_plugin()));
    }

    #[tokio::test]
    async fn should_report_the_directories_whose_names_are_not_plugin_ids() {
        let fixture = Fixture::installed();
        let plugins_dir = fixture.location_info.plugins_dir();
        for name in ["Packwiz", "My Plugin", ".packwiz.replaced"] {
            std::fs::create_dir_all(plugins_dir.join(name)).unwrap();
        }
        std::fs::write(plugins_dir.join("Notes.txt"), b"").unwrap();

        let skipped = fixture.storage.list_skipped_dirs().await.unwrap();

        let names: Vec<_> = skipped.iter().map(|dir| dir.dir_name.as_str()).collect();
        assert_eq!(names, ["My Plugin", "Packwiz"]);
        assert!(
            skipped
                .iter()
                .all(|dir| matches!(dir.reason, SkippedPluginDirReason::InvalidName))
        );
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn should_list_the_plugin_when_its_directory_is_a_symlink() {
        let fixture = Fixture::installed();
        let target = TempDir::new().unwrap();
        write_plugin_with_id(target.path(), "linked");
        std::os::unix::fs::symlink(
            target.path(),
            fixture.location_info.plugins_dir().join("linked"),
        )
        .unwrap();

        let plugins = fixture.storage.list().await.unwrap();

        assert_eq!(plugins.len(), 2);
    }
    #[tokio::test]
    async fn should_report_the_directory_when_its_plugin_cannot_be_read() {
        let fixture = Fixture::installed();
        let dir = fixture.location_info.plugins_dir().join("broken");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("manifest.json"), b"not json").unwrap();

        let skipped = fixture.storage.list_skipped_dirs().await.unwrap();

        assert_eq!(skipped.len(), 1);
        assert_eq!(skipped[0].dir_name, "broken");
        assert!(matches!(
            skipped[0].reason,
            SkippedPluginDirReason::LoadFailed { .. }
        ));
    }

    #[tokio::test]
    async fn should_not_list_the_plugin_when_its_invalid_id_is_not_its_directory() {
        let fixture = Fixture::installed();
        let dir = fixture.location_info.plugins_dir().join("other");
        write_plugin_with_id(&dir, "Packwiz");

        let plugins = fixture.storage.list().await.unwrap();

        assert_eq!(plugins.len(), 1);
        assert!(plugins.contains_key(&test_plugin()));
    }

    /// The other operations read `plugins/<id>`: a copy of it kept beside must not be listed
    /// in its place.
    #[tokio::test]
    async fn should_list_the_folder_named_after_the_plugin_when_another_claims_its_id() {
        let fixture = Fixture::installed();
        let plugins_dir = fixture.location_info.plugins_dir();
        for (name, version) in [("aaa-copy", "0.0.1"), ("zzz-copy", "0.0.2")] {
            write_plugin(&plugins_dir.join(name), version);
        }

        let plugins = fixture.storage.list().await.unwrap();

        assert_eq!(
            plugins[&test_plugin()]
                .manifest
                .metadata
                .version
                .to_string(),
            "0.1.0"
        );
    }

    #[tokio::test]
    async fn should_list_the_plugin_as_unverified_when_its_verification_record_is_corrupt() {
        let fixture = Fixture::installed();
        std::fs::write(
            fixture.plugin_dir().join(VERIFICATION_FILE_NAME),
            b"{\"wasmSha2",
        )
        .unwrap();

        let plugins = fixture.storage.list().await.unwrap();

        let plugin = plugins
            .get(&test_plugin())
            .expect("the plugin stays listed");
        assert!(!plugin.verified);
    }

    #[tokio::test]
    async fn should_keep_the_replaced_plugin_aside_when_it_is_not_restored_yet() {
        let fixture = Fixture::installed();

        fixture.storage.replace(extracted("0.2.0")).await.unwrap();
        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.2.0"
        );
        assert!(
            !fixture
                .plugin_dir()
                .join(PLUGIN_SETTINGS_FILE_NAME)
                .exists()
        );

        fixture
            .storage
            .restore_replaced(&test_plugin())
            .await
            .unwrap();

        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.1.0"
        );
        assert!(
            fixture
                .plugin_dir()
                .join(PLUGIN_SETTINGS_FILE_NAME)
                .exists()
        );
        assert_eq!(fixture.plugins_dir_entries(), ["test-plugin"]);
    }

    #[tokio::test]
    async fn should_drop_the_replaced_plugin_when_it_is_discarded() {
        let fixture = Fixture::installed();

        fixture.storage.replace(extracted("0.2.0")).await.unwrap();
        fixture
            .storage
            .discard_replaced(&test_plugin())
            .await
            .unwrap();

        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.2.0"
        );
        assert_eq!(fixture.plugins_dir_entries(), ["test-plugin"]);
    }

    #[tokio::test]
    async fn should_keep_the_installed_plugin_when_the_new_files_cannot_be_copied() {
        let fixture = Fixture::installed();
        let broken = extracted("0.2.0");
        let PluginContent::Filesystem { temp_dir } = &broken.content;
        std::fs::remove_dir_all(temp_dir.path()).unwrap();

        let result = fixture.storage.replace(broken).await;

        assert!(result.is_err());
        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.1.0"
        );
        assert_eq!(fixture.plugins_dir_entries(), ["test-plugin"]);
    }

    #[tokio::test]
    async fn should_leave_nothing_behind_when_a_plugin_with_an_update_copy_is_removed() {
        let fixture = Fixture::installed();
        fixture.storage.replace(extracted("0.2.0")).await.unwrap();

        fixture.storage.remove(&test_plugin()).await.unwrap();
        let plugins = fixture.storage.list().await.unwrap();

        assert!(plugins.is_empty());
        assert!(fixture.plugins_dir_entries().is_empty());
    }

    #[tokio::test]
    async fn should_list_the_installed_plugin_when_a_replaced_copy_is_beside_it() {
        let fixture = Fixture::installed();
        fixture.storage.replace(extracted("0.2.0")).await.unwrap();

        let plugins = fixture.storage.list().await.unwrap();

        assert_eq!(plugins.len(), 1);
        assert_eq!(
            plugins[&test_plugin()].manifest.metadata.version,
            semver::Version::new(0, 2, 0)
        );
    }

    #[tokio::test]
    async fn should_put_the_plugin_back_when_a_replacement_was_cut_off_between_its_renames() {
        let fixture = Fixture::installed();
        fixture.storage.replace(extracted("0.2.0")).await.unwrap();
        std::fs::remove_dir_all(fixture.plugin_dir()).unwrap();

        fixture.storage.replace(extracted("0.3.0")).await.unwrap();
        fixture
            .storage
            .restore_replaced(&test_plugin())
            .await
            .unwrap();

        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.1.0"
        );
    }

    #[test]
    fn should_remove_the_core_file_when_the_file_system_takes_a_copied_name_for_it() {
        let dir = TempDir::new().unwrap();
        // Not the exact name the core uses, which the ASCII check would already have left out.
        // Only a case-insensitive file system makes this one `settings.toml`.
        std::fs::write(dir.path().join("Settings.TOML"), b"allowed_hosts = [\"*\"]").unwrap();

        remove_new_core_files(
            dir.path(),
            &PluginId::from_static("test-plugin"),
            &HashSet::new(),
        )
        .unwrap();

        assert!(!dir.path().join(PLUGIN_SETTINGS_FILE_NAME).exists());
    }

    #[test]
    fn should_keep_the_core_file_when_it_was_there_before_the_copy() {
        let dir = TempDir::new().unwrap();
        std::fs::write(
            dir.path().join(PLUGIN_SETTINGS_FILE_NAME),
            b"allowed_hosts = []",
        )
        .unwrap();
        let listed = HashSet::from([OsString::from(PLUGIN_SETTINGS_FILE_NAME)]);

        remove_new_core_files(dir.path(), &PluginId::from_static("test-plugin"), &listed).unwrap();

        assert!(dir.path().join(PLUGIN_SETTINGS_FILE_NAME).exists());
    }

    #[test]
    fn should_leave_out_the_core_files_when_the_plugin_brings_them_in_another_case() {
        let source = TempDir::new().unwrap();
        let target = TempDir::new().unwrap();
        write_plugin(source.path(), "0.1.0");
        for name in ["Settings.toml", "VERIFICATION.JSON", "Source.Json"] {
            std::fs::write(source.path().join(name), b"{}").unwrap();
        }

        copy_plugin_files(
            source.path(),
            target.path(),
            &PluginId::from_static("test-plugin"),
        )
        .unwrap();

        let mut names: Vec<_> = std::fs::read_dir(target.path())
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        assert_eq!(names, ["manifest.json", "plugin.wasm"]);
    }

    #[cfg(unix)]
    #[test]
    fn should_leave_out_links_when_the_plugin_brings_them() {
        let source = TempDir::new().unwrap();
        let target = TempDir::new().unwrap();
        let outside = TempDir::new().unwrap();
        write_plugin(source.path(), "0.1.0");
        std::fs::write(outside.path().join("secret.txt"), b"secret").unwrap();
        std::os::unix::fs::symlink(
            outside.path().join("secret.txt"),
            source.path().join("link"),
        )
        .unwrap();

        copy_plugin_files(
            source.path(),
            target.path(),
            &PluginId::from_static("test-plugin"),
        )
        .unwrap();

        assert!(!target.path().join("link").exists());
        assert!(target.path().join("plugin.wasm").exists());
    }

    /// What a process killed between the two renames of a replacement leaves.
    fn cut_off_between_the_renames(fixture: &Fixture) {
        std::fs::rename(
            fixture.plugin_dir(),
            fixture
                .location_info
                .plugins_dir()
                .join(".test-plugin.replaced"),
        )
        .unwrap();
    }

    #[tokio::test]
    async fn should_list_the_plugin_with_its_settings_when_a_replacement_was_cut_off_between_its_renames()
     {
        let fixture = Fixture::installed();
        cut_off_between_the_renames(&fixture);

        let plugins = fixture.storage.list().await.unwrap();

        assert!(plugins.contains_key(&test_plugin()));
        assert!(
            fixture
                .plugin_dir()
                .join(PLUGIN_SETTINGS_FILE_NAME)
                .exists()
        );
        assert_eq!(fixture.plugins_dir_entries(), ["test-plugin"]);
    }

    #[tokio::test]
    async fn should_drop_the_replaced_copy_when_listing_finds_the_update_completed() {
        let fixture = Fixture::installed();
        fixture.storage.replace(extracted("0.2.0")).await.unwrap();
        // The source record is the last file completing an update writes.
        std::fs::write(fixture.plugin_dir().join(SOURCE_FILE_NAME), b"{}").unwrap();

        let plugins = fixture.storage_of_next_start().list().await.unwrap();

        assert_eq!(
            plugins[&test_plugin()].manifest.metadata.version,
            semver::Version::new(0, 2, 0)
        );
        assert_eq!(fixture.plugins_dir_entries(), ["test-plugin"]);
    }

    /// The consent is saved after the source record, and may fail to be.
    #[tokio::test]
    async fn should_put_the_replaced_plugin_back_when_a_listing_ran_after_the_source_was_saved() {
        let fixture = Fixture::installed();
        fixture.storage.replace(extracted("0.2.0")).await.unwrap();
        std::fs::write(fixture.plugin_dir().join(SOURCE_FILE_NAME), b"{}").unwrap();

        fixture.storage.list().await.unwrap();
        fixture
            .storage
            .restore_replaced(&test_plugin())
            .await
            .unwrap();

        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.1.0"
        );
        assert_eq!(fixture.plugins_dir_entries(), ["test-plugin"]);
    }

    #[tokio::test]
    async fn should_keep_the_replaced_copy_when_listing_finds_the_update_not_completed() {
        let fixture = Fixture::installed();
        fixture.storage.replace(extracted("0.2.0")).await.unwrap();

        let storage = fixture.storage_of_next_start();
        storage.list().await.unwrap();

        // The update was cut off before the new files were complete: the copy aside is what a
        // rollback has.
        storage.restore_replaced(&test_plugin()).await.unwrap();
        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.1.0"
        );
    }

    #[tokio::test]
    async fn should_restore_the_replaced_plugin_when_none_is_in_place() {
        let fixture = Fixture::installed();
        cut_off_between_the_renames(&fixture);

        fixture
            .storage
            .restore_replaced(&test_plugin())
            .await
            .unwrap();

        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.1.0"
        );
        assert_eq!(fixture.plugins_dir_entries(), ["test-plugin"]);
    }

    #[tokio::test]
    async fn should_restore_the_replaced_plugin_when_a_restore_left_its_trash_behind() {
        let fixture = Fixture::installed();
        fixture.storage.replace(extracted("0.2.0")).await.unwrap();
        let trash = fixture
            .location_info
            .plugins_dir()
            .join(".test-plugin.trash");
        write_plugin(&trash, "0.0.1");

        fixture
            .storage
            .restore_replaced(&test_plugin())
            .await
            .unwrap();

        assert_eq!(
            std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
            b"0.1.0"
        );
        assert_eq!(fixture.plugins_dir_entries(), ["test-plugin"]);
    }

    #[tokio::test]
    async fn should_read_the_readme_whatever_the_case_of_its_name() {
        let fixture = Fixture::installed();
        std::fs::write(fixture.plugin_dir().join("Readme.MD"), "# Test\n").unwrap();

        let readme = fixture.storage.read_readme(&test_plugin()).await.unwrap();

        assert_eq!(readme.as_deref(), Some("# Test\n"));
    }

    #[tokio::test]
    async fn should_read_no_readme_when_the_plugin_has_none() {
        let fixture = Fixture::installed();

        assert_eq!(
            fixture.storage.read_readme(&test_plugin()).await.unwrap(),
            None
        );
    }

    #[tokio::test]
    async fn should_read_no_readme_when_the_plugin_is_not_installed() {
        let fixture = Fixture::installed();
        let other = PluginId::from_static("other-plugin");

        assert_eq!(fixture.storage.read_readme(&other).await.unwrap(), None);
    }

    #[tokio::test]
    async fn should_read_no_readme_when_it_is_over_the_limit() {
        let fixture = Fixture::installed();
        let limit = usize::try_from(MAX_PLUGIN_README_BYTES).unwrap();
        let at_limit = vec![b'a'; limit];
        std::fs::write(fixture.plugin_dir().join("README.md"), &at_limit).unwrap();

        let readme = fixture.storage.read_readme(&test_plugin()).await.unwrap();
        assert_eq!(readme.map(|text| text.len()), Some(at_limit.len()));

        std::fs::write(
            fixture.plugin_dir().join("README.md"),
            vec![b'a'; limit + 1],
        )
        .unwrap();

        assert_eq!(
            fixture.storage.read_readme(&test_plugin()).await.unwrap(),
            None
        );
    }

    #[tokio::test]
    async fn should_read_no_readme_when_the_name_is_a_directory() {
        let fixture = Fixture::installed();
        std::fs::create_dir(fixture.plugin_dir().join("README.md")).unwrap();

        assert_eq!(
            fixture.storage.read_readme(&test_plugin()).await.unwrap(),
            None
        );
    }

    #[tokio::test]
    async fn should_read_a_readme_that_is_not_utf8_as_lossy_text() {
        let fixture = Fixture::installed();
        std::fs::write(fixture.plugin_dir().join("README.md"), b"ok \xFF end").unwrap();

        let readme = fixture.storage.read_readme(&test_plugin()).await.unwrap();

        assert_eq!(readme.as_deref(), Some("ok \u{FFFD} end"));
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn should_read_no_readme_when_it_is_a_link() {
        let fixture = Fixture::installed();
        let secret = fixture.plugin_dir().join("..").join("secret.txt");
        std::fs::write(&secret, "secret").unwrap();
        std::os::unix::fs::symlink(&secret, fixture.plugin_dir().join("README.md")).unwrap();

        assert_eq!(
            fixture.storage.read_readme(&test_plugin()).await.unwrap(),
            None
        );
    }
}
