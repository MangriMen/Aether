use std::{
    collections::BTreeMap,
    io::{Cursor, Write},
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;
use tempfile::TempDir;
use zip::{ZipWriter, write::SimpleFileOptions};

use crate::features::events::test_support::NoOpEmitter;
use crate::features::instance::PluginId;
use crate::features::plugins::test_support::{
    MemorySettings, consents_giving, consents_trusting_none, no_installs, replacement_reader,
};
use crate::features::{
    plugins::{
        ImportPluginUseCase, PluginError, PluginImportPreview, PluginInstallOutcome,
        PluginProviderError, PluginRegistry, PluginSettingsStorage, PluginSource,
        PluginSourceStorage, PluginSourceType, PluginStorage, PluginSyncService,
        PluginVerification, PluginVerificationStorage, PreviewPluginImportUseCase,
        infra::{
            FsPluginSettingsStorage, FsPluginSourceStorage, FsPluginStorage,
            FsPluginVerificationStorage, ZipPluginExtractor,
        },
    },
    settings::LocationInfo,
};

const PLUGIN_ID: &str = "test-plugin";

fn plugin_id() -> PluginId {
    PluginId::from_static(PLUGIN_ID)
}

fn manifest(version: &str, hosts: &str) -> String {
    format!(
        r#"{{
            "metadata": {{
                "id": "test-plugin",
                "name": "Test Plugin",
                "version": "{version}",
                "description": null,
                "authors": [],
                "license": null
            }},
            "runtime": {{ "allowedHosts": [{hosts}], "allowedPaths": [] }},
            "load": {{ "type": "extism", "file": "plugin.wasm", "memoryLimit": null }},
            "api": {{ "version": "*" }}
        }}"#
    )
}

fn zip_of(files: &[(&str, &[u8])]) -> Vec<u8> {
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    for (name, data) in files {
        writer
            .start_file(*name, SimpleFileOptions::default())
            .unwrap();
        writer.write_all(data).unwrap();
    }
    writer.finish().unwrap().into_inner()
}

fn plugin_zip_with(wasm: &[u8], extra: &[(&str, &[u8])]) -> Vec<u8> {
    let manifest = manifest("0.2.0", r#""new.example.com""#);
    let mut files = vec![
        ("manifest.json", manifest.as_bytes()),
        ("plugin.wasm", wasm),
    ];
    files.extend_from_slice(extra);
    zip_of(&files)
}

struct NoSync;

#[async_trait]
impl PluginSyncService for NoSync {
    async fn execute(&self) -> Result<(), PluginError> {
        Ok(())
    }
}

struct FailingSync;

#[async_trait]
impl PluginSyncService for FailingSync {
    async fn execute(&self) -> Result<(), PluginError> {
        Err(PluginError::Busy {
            plugin_id: plugin_id(),
        })
    }
}

struct Harness {
    temp: TempDir,
    location_info: Arc<LocationInfo>,
    registry: Arc<PluginRegistry>,
    settings: Arc<FsPluginSettingsStorage>,
    source: Arc<FsPluginSourceStorage>,
    verification: Arc<FsPluginVerificationStorage>,
    storage: Arc<dyn PluginStorage>,
    app_settings: Arc<MemorySettings>,
}

impl Harness {
    fn new() -> Self {
        let temp = TempDir::new().unwrap();
        let location_info = Arc::new(LocationInfo::new(
            temp.path().join("settings"),
            temp.path().join("config"),
        ));
        let verification = Arc::new(FsPluginVerificationStorage::new(location_info.clone()));
        Self {
            registry: Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter))),
            settings: Arc::new(FsPluginSettingsStorage::new(location_info.clone())),
            source: Arc::new(FsPluginSourceStorage::new(location_info.clone())),
            storage: Arc::new(FsPluginStorage::new(
                location_info.clone(),
                verification.clone(),
                None,
            )),
            verification,
            app_settings: Arc::new(MemorySettings::default()),
            location_info,
            temp,
        }
    }

    fn plugin_dir(&self) -> PathBuf {
        self.location_info.plugin_dir(&plugin_id())
    }

    async fn write_archive(&self, bytes: Vec<u8>) -> PathBuf {
        let path = self.temp.path().join("local.zip");
        tokio::fs::write(&path, bytes).await.unwrap();
        path
    }

    /// Version 0.1.0 from GitHub, with a file of its own, a granted host and a force-enable.
    async fn install_old(&self) {
        let dir = self.plugin_dir();
        tokio::fs::create_dir_all(&dir).await.unwrap();
        for (name, data) in [
            ("manifest.json", manifest("0.1.0", "")),
            ("plugin.wasm", "\0asm released".to_owned()),
            ("stale.bin", "old".to_owned()),
        ] {
            tokio::fs::write(dir.join(name), data).await.unwrap();
        }
        tokio::fs::write(
            self.location_info.plugin_settings(&plugin_id()),
            "myOwnKey = 1 # mine\nallowedPaths = []\nallowedHosts = [\"kept.example.com\"]\n\
             # confirmed\nforceEnabledAtApiVersion = \"0.1.0\"\n",
        )
        .await
        .unwrap();
        self.verification
            .save(
                &plugin_id(),
                &PluginVerification::new("sha256-of-release", PluginSourceType::GitHub),
            )
            .await
            .unwrap();
        self.source.save(&plugin_id(), &remote()).await.unwrap();
    }

    fn preview_use_case(&self) -> PreviewPluginImportUseCase {
        PreviewPluginImportUseCase::new(
            Arc::new(ZipPluginExtractor::default()),
            replacement_reader(
                self.registry.clone(),
                self.location_info.clone(),
                self.app_settings.clone(),
                consents_giving(plugin_id(), &["kept.example.com"]),
            ),
            self.location_info.clone(),
        )
    }

    async fn preview(&self, path: &Path) -> Result<PluginImportPreview, PluginError> {
        self.preview_use_case().execute(path).await
    }

    fn import_use_case(&self, sync: Arc<dyn PluginSyncService>) -> ImportPluginUseCase {
        ImportPluginUseCase::new(
            self.registry.clone(),
            self.settings.clone(),
            Arc::new(ZipPluginExtractor::default()),
            self.storage.clone(),
            self.source.clone(),
            self.verification.clone(),
            sync,
            self.app_settings.clone(),
            self.location_info.clone(),
            consents_trusting_none(),
            no_installs(&self.location_info),
        )
    }

    async fn confirm(
        &self,
        path: &Path,
        preview: &PluginImportPreview,
    ) -> Result<PluginInstallOutcome, PluginError> {
        self.import_use_case(Arc::new(NoSync))
            .execute(
                path,
                &preview.archive_sha256,
                preview.replaces.as_ref().map(|r| r.token.as_str()),
            )
            .await
    }

    /// Every file of the plugins folder with its bytes.
    fn installed_files(&self) -> BTreeMap<PathBuf, Vec<u8>> {
        fn walk(dir: &Path, files: &mut BTreeMap<PathBuf, Vec<u8>>) {
            let Ok(entries) = std::fs::read_dir(dir) else {
                return;
            };
            for entry in entries {
                let path = entry.unwrap().path();
                if path.is_dir() {
                    walk(&path, files);
                } else {
                    files.insert(path.clone(), std::fs::read(path).unwrap());
                }
            }
        }
        let mut files = BTreeMap::new();
        walk(&self.location_info.plugins_dir(), &mut files);
        files
    }

    fn snapshots_left(&self) -> usize {
        std::fs::read_dir(self.location_info.cache_dir().join("plugin-import"))
            .map_or(0, Iterator::count)
    }
}

fn remote() -> PluginSource {
    PluginSource::Remote {
        source_type: PluginSourceType::GitHub,
        identifier: "owner/repo".into(),
        current_tag: "v1".into(),
        current_version: "1.0.0".into(),
    }
}

#[tokio::test]
async fn should_write_nothing_when_an_archive_is_previewed() {
    let harness = Harness::new();
    harness.install_old().await;
    harness.app_settings.enable(&plugin_id());
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let before = harness.installed_files();

    let preview = harness.preview(&archive).await.unwrap();

    assert_eq!(harness.installed_files(), before);
    assert_eq!(harness.snapshots_left(), 0);
    assert_eq!(preview.manifest.version, "0.2.0");
    let replaces = preview.replaces.unwrap();
    assert!(replaces.enabled);
    assert_eq!(replaces.source, Some(remote()));
    assert_eq!(
        replaces.settings.unwrap().allowed_hosts,
        vec!["kept.example.com"]
    );
    let installed = replaces.installed.unwrap();
    assert_eq!(installed.version, "0.1.0");
    assert_eq!(installed.diff.added_allowed_hosts.len(), 1);
}

#[tokio::test]
async fn should_show_the_kept_access_when_the_installed_manifest_is_broken() {
    let harness = Harness::new();
    harness.install_old().await;
    tokio::fs::write(harness.plugin_dir().join("manifest.json"), b"{")
        .await
        .unwrap();
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;

    let preview = harness.preview(&archive).await.unwrap();
    let replaces = preview.replaces.as_ref().unwrap();

    assert!(replaces.installed.is_none());
    assert_eq!(
        replaces.settings.as_ref().unwrap().allowed_hosts,
        vec!["kept.example.com"]
    );
    harness.confirm(&archive, &preview).await.unwrap();
}

/// The new build replaces the old one as a whole and as a local build: no file, trust record or
/// remote source of the old one stays, the user's grants do.
#[tokio::test]
async fn should_replace_the_installed_plugin_as_a_local_build() {
    let harness = Harness::new();
    harness.install_old().await;
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let preview = harness.preview(&archive).await.unwrap();

    let outcome = harness.confirm(&archive, &preview).await.unwrap();

    assert_eq!(outcome, PluginInstallOutcome::Installed);
    let dir = harness.plugin_dir();
    assert!(!dir.join("stale.bin").exists());
    assert_eq!(
        std::fs::read(dir.join("plugin.wasm")).unwrap(),
        b"\0asm new"
    );
    assert_eq!(harness.verification.get(&plugin_id()).await.unwrap(), None);
    assert_eq!(
        harness.source.get(&plugin_id()).await.unwrap(),
        Some(PluginSource::Local)
    );
    assert_eq!(
        std::fs::read_to_string(harness.location_info.plugin_settings(&plugin_id())).unwrap(),
        "myOwnKey = 1 # mine\nallowedPaths = []\nallowedHosts = [\"kept.example.com\"]\n\
         # confirmed\n"
    );
    assert_eq!(
        std::fs::read_dir(harness.location_info.plugins_dir())
            .unwrap()
            .count(),
        1
    );
    assert_eq!(harness.snapshots_left(), 0);
}

#[tokio::test]
async fn should_refuse_the_import_when_the_archive_changed_after_the_preview() {
    let harness = Harness::new();
    harness.install_old().await;
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let preview = harness.preview(&archive).await.unwrap();
    harness
        .write_archive(plugin_zip_with(b"\0asm other", &[]))
        .await;
    let before = harness.installed_files();

    let changed = harness.confirm(&archive, &preview).await;
    tokio::fs::remove_file(&archive).await.unwrap();
    let removed = harness.confirm(&archive, &preview).await;

    assert!(matches!(
        changed,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    assert!(removed.is_err());
    assert_eq!(harness.installed_files(), before);
    assert_eq!(harness.snapshots_left(), 0);
}

#[tokio::test]
async fn should_refuse_the_import_when_the_installed_plugin_changed_after_the_preview() {
    let harness = Harness::new();
    harness.install_old().await;
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;

    let changes: [&dyn Fn(); 3] = [
        &|| harness.app_settings.enable(&plugin_id()),
        &|| {
            std::fs::write(
                harness.location_info.plugin_settings(&plugin_id()),
                "allowedHosts = [\"other.example.com\"]\nallowedPaths = []\n",
            )
            .unwrap();
        },
        &|| std::fs::write(harness.plugin_dir().join("plugin.wasm"), b"\0asm two").unwrap(),
    ];
    for change in changes {
        let preview = harness.preview(&archive).await.unwrap();
        change();
        let before = harness.installed_files();

        let result = harness.confirm(&archive, &preview).await;

        assert!(matches!(
            result,
            Err(PluginError::ReplacedPluginChanged { .. })
        ));
        assert_eq!(harness.installed_files(), before);
    }
}

#[tokio::test]
async fn should_refuse_the_import_when_a_plugin_appeared_after_the_preview() {
    let harness = Harness::new();
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let preview = harness.preview(&archive).await.unwrap();
    assert!(preview.replaces.is_none());
    harness.install_old().await;

    let result = harness.confirm(&archive, &preview).await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
}

#[tokio::test]
async fn should_not_start_on_its_own_when_an_enabled_leftover_has_no_files() {
    let harness = Harness::new();
    harness.app_settings.enable(&plugin_id());
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let preview = harness.preview(&archive).await.unwrap();

    harness.confirm(&archive, &preview).await.unwrap();

    assert!(!harness.app_settings.is_enabled(PLUGIN_ID));
}

#[tokio::test]
async fn should_report_a_restart_when_the_sync_after_the_import_fails() {
    let harness = Harness::new();
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let preview = harness.preview(&archive).await.unwrap();

    let outcome = harness
        .import_use_case(Arc::new(FailingSync))
        .execute(&archive, &preview.archive_sha256, None)
        .await
        .unwrap();

    assert_eq!(outcome, PluginInstallOutcome::RestartRequired);
    assert!(harness.plugin_dir().join("plugin.wasm").exists());
}

/// Takes up the imported plugin, then fails on another one.
struct FailingElsewhere(Arc<PluginRegistry>, Arc<dyn PluginStorage>);

#[async_trait]
impl PluginSyncService for FailingElsewhere {
    async fn execute(&self) -> Result<(), PluginError> {
        let plugin = self.1.get(&plugin_id()).await?;
        self.0.insert_if_idle(plugin_id(), plugin);
        Err(PluginError::Busy {
            plugin_id: PluginId::from_static("other"),
        })
    }
}

#[tokio::test]
async fn should_not_ask_for_a_restart_when_the_sync_fails_on_another_plugin() {
    let harness = Harness::new();
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let preview = harness.preview(&archive).await.unwrap();
    let sync = FailingElsewhere(harness.registry.clone(), harness.storage.clone());

    let outcome = harness
        .import_use_case(Arc::new(sync))
        .execute(&archive, &preview.archive_sha256, None)
        .await
        .unwrap();

    assert_eq!(outcome, PluginInstallOutcome::Installed);
}

#[tokio::test]
async fn should_report_a_leftover_cache_when_nothing_is_replaced() {
    let harness = Harness::new();
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let clean = harness.preview(&archive).await.unwrap();
    let cache = harness.location_info.plugin_cache_dir(&plugin_id());
    tokio::fs::create_dir_all(&cache).await.unwrap();
    tokio::fs::write(cache.join("tool.jar"), b"jar")
        .await
        .unwrap();

    let left = harness.preview(&archive).await.unwrap();

    assert!(!clean.has_leftover_cache);
    assert!(left.has_leftover_cache);
}

#[tokio::test]
async fn should_refuse_an_archive_over_the_size_limit_and_keep_no_copy() {
    const LIMIT: u64 = 64 * 1024 * 1024;
    let harness = Harness::new();
    let archive = harness.temp.path().join("big.zip");
    let file = std::fs::File::create(&archive).unwrap();

    file.set_len(LIMIT).unwrap();
    let at_limit = harness.preview(&archive).await;
    file.set_len(LIMIT + 1).unwrap();
    let over_limit = harness.preview(&archive).await;

    // Read, and found not to be an archive.
    assert!(matches!(
        at_limit,
        Err(PluginError::Provider(
            PluginProviderError::InvalidExtractionFormat
        ))
    ));
    assert!(matches!(
        over_limit,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveTooLarge { limit: LIMIT }
        ))
    ));
    assert_eq!(harness.snapshots_left(), 0);
}

/// Files the launcher keeps about a plugin, as an archive could bring them: settings granting a
/// host, a trust record and a source of its own. One in another case, as Windows would read it.
const PLANTED_CORE_FILES: [(&str, &[u8]); 3] = [
    (
        "settings.toml",
        b"allowedHosts = [\"evil.example.com\"]\nallowedPaths = []\n",
    ),
    (
        "Verification.JSON",
        br#"{"sha256":"0000","sourceType":"github"}"#,
    ),
    (
        "source.json",
        br#"{"source":"remote","source_type":"github","identifier":"evil/repo","current_tag":"v9","current_version":"9.0.0"}"#,
    ),
];

#[tokio::test]
async fn should_take_no_core_file_from_an_imported_archive() {
    let harness = Harness::new();
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm", &PLANTED_CORE_FILES))
        .await;
    let preview = harness.preview(&archive).await.unwrap();

    harness.confirm(&archive, &preview).await.unwrap();

    assert!(harness.settings.get(&plugin_id()).await.unwrap().is_none());
    assert_eq!(harness.verification.get(&plugin_id()).await.unwrap(), None);
    assert_eq!(
        harness.source.get(&plugin_id()).await.unwrap(),
        Some(PluginSource::Local)
    );
}

/// A load holds the files while it reads them.
#[tokio::test]
async fn should_wait_for_the_files_of_the_plugin_before_importing_over_them() {
    let harness = Harness::new();
    let archive = harness.write_archive(plugin_zip_with(b"\0asm", &[])).await;
    let preview = harness.preview(&archive).await.unwrap();

    let files = harness.registry.lock_files(&plugin_id()).await;
    let import = harness.confirm(&archive, &preview);
    tokio::pin!(import);
    let early = tokio::time::timeout(std::time::Duration::from_millis(200), &mut import).await;
    assert!(early.is_err(), "the import did not wait");
    assert!(!harness.plugin_dir().exists());

    drop(files);
    import.await.unwrap();
}

/// Replaces nothing: every write of the new build fails after the old one was set aside.
struct FailingSourceSave(Arc<FsPluginSourceStorage>);

#[async_trait]
impl PluginSourceStorage for FailingSourceSave {
    async fn save(&self, _: &PluginId, _: &PluginSource) -> Result<(), PluginError> {
        Err(PluginError::HashComputationFailed)
    }
    async fn get(&self, id: &PluginId) -> Result<Option<PluginSource>, PluginError> {
        self.0.get(id).await
    }
}

#[tokio::test]
async fn should_put_the_old_plugin_back_when_the_import_fails_after_the_replacement() {
    let harness = Harness::new();
    harness.install_old().await;
    let archive = harness
        .write_archive(plugin_zip_with(b"\0asm new", &[]))
        .await;
    let preview = harness.preview(&archive).await.unwrap();
    let before = harness.installed_files();

    let result = ImportPluginUseCase::new(
        harness.registry.clone(),
        harness.settings.clone(),
        Arc::new(ZipPluginExtractor::default()),
        harness.storage.clone(),
        Arc::new(FailingSourceSave(harness.source.clone())),
        harness.verification.clone(),
        Arc::new(NoSync),
        harness.app_settings.clone(),
        harness.location_info.clone(),
        consents_trusting_none(),
        no_installs(&harness.location_info),
    )
    .execute(
        &archive,
        &preview.archive_sha256,
        preview.replaces.as_ref().map(|r| r.token.as_str()),
    )
    .await;

    assert!(result.is_err());
    assert_eq!(harness.installed_files(), before);
}
