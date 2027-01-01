use std::{
    collections::HashMap,
    io::{Cursor, Write},
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
};

use async_trait::async_trait;
use rstest::rstest;
use tempfile::TempDir;
use zip::{ZipWriter, write::SimpleFileOptions};

use crate::features::events::test_support::NoOpEmitter;
use crate::features::instance::PluginId;
use crate::features::plugins::test_support::{
    CountingSync, MemorySettings, SlowPluginSettings, confirming, consents_trusting_none,
    consents_trusting_with, no_installs, writable_by_settings,
};
use crate::features::{
    plugins::{
        AllowedHostChange, AllowedPath, ConfirmedPluginUpdate, DeliveredPlugin, ExtractedPlugin,
        GrantPluginFolderAccessUseCase, HostFunctionRisk, Plugin, PluginConsents, PluginError,
        PluginInstallOutcome, PluginProvider, PluginProviderError, PluginProviderFactory,
        PluginRegistry, PluginSettings, PluginSettingsStorage, PluginSource, PluginSourceStorage,
        PluginSourceType, PluginState, PluginStorage, PluginUpdatePreview, PluginVerification,
        PluginVerificationStorage, PreviewPluginUpdateUseCase, ProviderPluginPreview,
        ProviderUpdateInfo, ReleaseArchiveCache, ReloadPluginUseCasePort, ReplacementReader,
        UpdatePluginUseCase,
        domain::ProviderReleaseInfo,
        infra::{
            FsPluginSettingsStorage, FsPluginSourceStorage, FsPluginStorage,
            FsPluginVerificationStorage, ZipPluginExtractor,
        },
    },
    settings::LocationInfo,
};
use crate::shared::hash::infra::sha256_hex;

const PLUGIN_ID: &str = "test-plugin";

fn plugin_id() -> PluginId {
    PluginId::from_static(PLUGIN_ID)
}

const MANIFEST: &str = r#"{
    "metadata": {
        "id": "test-plugin",
        "name": "Test Plugin",
        "version": "0.2.0",
        "description": null,
        "authors": [],
        "license": null
    },
    "runtime": { "allowedHosts": [], "allowedPaths": [] },
    "load": { "type": "extism", "file": "plugin.wasm", "memoryLimit": null },
    "api": { "version": "*" }
}"#;

fn plugin_zip(wasm: &[u8]) -> Vec<u8> {
    plugin_zip_with(wasm, &[])
}

fn plugin_zip_with(wasm: &[u8], extra: &[(&str, &[u8])]) -> Vec<u8> {
    archive(MANIFEST, wasm, extra)
}

fn plugin_zip_of(id: &str, wasm: &[u8]) -> Vec<u8> {
    archive(&MANIFEST.replace(PLUGIN_ID, id), wasm, &[])
}

fn archive(manifest: &str, wasm: &[u8], extra: &[(&str, &[u8])]) -> Vec<u8> {
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    for (name, data) in [
        ("manifest.json", manifest.as_bytes()),
        ("plugin.wasm", wasm),
    ]
    .into_iter()
    .chain(extra.iter().copied())
    {
        writer
            .start_file(name, SimpleFileOptions::default())
            .unwrap();
        writer.write_all(data).unwrap();
    }
    writer.finish().unwrap().into_inner()
}

/// The manifest of the version installed: `v1`.
const MANIFEST_V1: &str = r#"{
    "metadata": {
        "id": "test-plugin",
        "name": "Test Plugin",
        "version": "0.1.0",
        "description": null,
        "authors": [],
        "license": null
    },
    "runtime": { "allowedHosts": ["api.example.com"], "allowedPaths": [] },
    "load": { "type": "extism", "file": "plugin.wasm", "memoryLimit": null },
    "api": { "version": "*", "hostFunctions": ["log", "http_get"] }
}"#;

/// The settings the user gave `v1`, with what they wrote in the file by hand.
const SETTINGS_V1: &str = r#"# Written by hand.
myOwnKey = 1 # mine
allowedPaths = []
# until the next API
forceEnabledAtApiVersion = "0.1.0" # ask again
allowedHosts = ["extra.example.com"] # the mirror

[myTable]
key = "value"
"#;

/// A GitHub-like source with one release, `v2`, whose archive is `archive`.
struct OneRelease {
    archive: Vec<u8>,
    downloads: Arc<AtomicUsize>,
}

impl OneRelease {
    fn factory(archive: Vec<u8>) -> (Arc<PluginProviderFactory>, Arc<AtomicUsize>) {
        let downloads = Arc::new(AtomicUsize::new(0));
        let provider = Self {
            archive,
            downloads: downloads.clone(),
        };
        (
            Arc::new(PluginProviderFactory::new(vec![Box::new(provider)])),
            downloads,
        )
    }
}

#[async_trait]
impl PluginProvider for OneRelease {
    async fn fetch_preview(&self, _: &str) -> Result<ProviderPluginPreview, PluginProviderError> {
        Ok(ProviderPluginPreview {
            identifier: "owner/repo".into(),
            owner: "owner".into(),
            repo: "repo".into(),
            releases: vec![ProviderReleaseInfo {
                tag_name: "v2".into(),
                version: "0.2.0".into(),
                is_prerelease: false,
                published_at: "2026-01-01T00:00:00Z".into(),
                html_url: "https://example.com/v2".into(),
                download_url: "https://example.com/v2.zip".into(),
            }],
        })
    }

    async fn fetch_repository_id(&self, _: &str) -> Result<String, PluginProviderError> {
        Ok("1".into())
    }

    async fn fetch_latest_version(
        &self,
        _: &str,
        _: &str,
        _: &str,
    ) -> Result<ProviderUpdateInfo, PluginProviderError> {
        unimplemented!("the tests name the release")
    }

    async fn download_plugin(
        &self,
        _: &str,
        dest: &mut tokio::fs::File,
    ) -> Result<u64, PluginProviderError> {
        use tokio::io::AsyncWriteExt;

        self.downloads.fetch_add(1, Ordering::SeqCst);
        dest.write_all(&self.archive).await.unwrap();
        Ok(self.archive.len() as u64)
    }

    fn source_type(&self) -> PluginSourceType {
        PluginSourceType::GitHub
    }

    fn display_name(&self) -> String {
        "GitHub".to_owned()
    }

    fn parse_identifier(&self, raw: &str) -> Result<String, PluginProviderError> {
        Ok(raw.to_owned())
    }
}

/// The plugin is not running in these tests, so nothing restarts it.
struct NoRestart;

#[async_trait]
impl ReloadPluginUseCasePort for NoRestart {
    async fn execute(&self, _plugin_id: PluginId) -> Result<(), PluginError> {
        unreachable!("a plugin that is not running is not restarted")
    }
}

struct Fixture {
    _temp: TempDir,
    location_info: Arc<LocationInfo>,
    registry: Arc<PluginRegistry>,
    settings: Arc<FsPluginSettingsStorage>,
    source: Arc<FsPluginSourceStorage>,
    verification: Arc<FsPluginVerificationStorage>,
    sync: Arc<CountingSync>,
    consents: Arc<PluginConsents>,
    app_settings: Arc<MemorySettings>,
}

impl Fixture {
    /// Version `v1` of the plugin installed from GitHub, with settings the user changed.
    async fn installed() -> Self {
        let temp = TempDir::new().unwrap();
        let location_info = Arc::new(LocationInfo::new(
            temp.path().join("settings"),
            temp.path().join("config"),
        ));
        let registry = Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter)));
        let manifest: aether_core_plugin_api::v0::PluginManifestDto =
            serde_json::from_str(MANIFEST_V1).unwrap();
        registry.insert(
            plugin_id(),
            Plugin {
                manifest: manifest.try_into().unwrap(),
                capabilities: None,
                hash: "hash".into(),
                verified: true,
                state: PluginState::NotLoaded,
            },
        );
        let settings = Arc::new(FsPluginSettingsStorage::new(location_info.clone()));
        let fixture = Self {
            consents: consents_trusting_with(&registry, settings.clone()),
            registry,
            settings,
            source: Arc::new(FsPluginSourceStorage::new(location_info.clone())),
            verification: Arc::new(FsPluginVerificationStorage::new(location_info.clone())),
            sync: Arc::default(),
            app_settings: Arc::default(),
            location_info,
            _temp: temp,
        };

        let plugin_dir = fixture.location_info.plugin_dir(&plugin_id());
        tokio::fs::create_dir_all(&plugin_dir).await.unwrap();
        tokio::fs::write(plugin_dir.join("plugin.wasm"), b"\0asm v1")
            .await
            .unwrap();
        tokio::fs::write(plugin_dir.join("manifest.json"), MANIFEST_V1)
            .await
            .unwrap();
        fixture
            .source
            .save(
                &plugin_id(),
                &PluginSource::Remote {
                    source_type: PluginSourceType::GitHub,
                    identifier: "owner/repo".into(),
                    current_tag: "v1".into(),
                    current_version: "0.1.0".into(),
                },
            )
            .await
            .unwrap();
        fixture
            .verification
            .save(
                &plugin_id(),
                &PluginVerification::new("sha256 of v1", PluginSourceType::GitHub),
            )
            .await
            .unwrap();
        fixture.write_settings(SETTINGS_V1);

        fixture
    }

    fn write_settings(&self, text: &str) {
        std::fs::write(self.location_info.plugin_settings(&plugin_id()), text).unwrap();
    }

    fn settings_text(&self) -> String {
        std::fs::read_to_string(self.location_info.plugin_settings(&plugin_id())).unwrap()
    }

    async fn update_to_v2(&self, archive: Vec<u8>) -> Result<PluginInstallOutcome, PluginError> {
        self.update_to_v2_with(archive, Seams::default()).await
    }

    /// Updates to `v2`, expecting the archive the release serves.
    async fn update_to_v2_with(
        &self,
        archive: Vec<u8>,
        seams: Seams,
    ) -> Result<PluginInstallOutcome, PluginError> {
        let confirmed = self.confirmed(&sha256_hex(&archive)).await;
        let (factory, _) = OneRelease::factory(archive);
        self.update_use_case(factory, Arc::new(ReleaseArchiveCache::new()), seams)
            .execute(&plugin_id(), &confirmed)
            .await
    }

    /// The user agreed to update the plugin as it is now to a `v2` that hashes to `sha256`,
    /// which may be one that cannot be shown.
    async fn confirmed(&self, sha256: &str) -> ConfirmedPluginUpdate {
        let (factory, _) = OneRelease::factory(plugin_zip(b"\0asm v2"));
        let preview = self
            .preview_v2(factory, Arc::new(ReleaseArchiveCache::new()))
            .await
            .unwrap();
        ConfirmedPluginUpdate {
            archive_sha256: sha256.to_owned(),
            ..confirming(preview)
        }
    }

    fn storage(&self) -> Arc<FsPluginStorage> {
        Arc::new(FsPluginStorage::new(
            self.location_info.clone(),
            self.verification.clone(),
            None,
        ))
    }

    fn update_use_case(
        &self,
        factory: Arc<PluginProviderFactory>,
        cache: Arc<ReleaseArchiveCache>,
        seams: Seams,
    ) -> UpdatePluginUseCase {
        let storage = self.storage();
        UpdatePluginUseCase::new(
            self.registry.clone(),
            Arc::new(ZipPluginExtractor::default()),
            if seams.failing_replace {
                Arc::new(FailingReplace(storage))
            } else {
                storage
            },
            seams.source.unwrap_or_else(|| self.source.clone()),
            seams
                .verification
                .unwrap_or_else(|| self.verification.clone()),
            seams.settings.unwrap_or_else(|| self.settings.clone()),
            factory,
            self.sync.clone(),
            cache,
            self.consents.clone(),
            no_installs(&self.location_info),
            self.app_settings.clone(),
        )
    }

    async fn preview_v2(
        &self,
        factory: Arc<PluginProviderFactory>,
        cache: Arc<ReleaseArchiveCache>,
    ) -> Result<PluginUpdatePreview, PluginError> {
        self.preview_v2_with(factory, cache, Seams::default()).await
    }

    async fn preview_v2_with(
        &self,
        factory: Arc<PluginProviderFactory>,
        cache: Arc<ReleaseArchiveCache>,
        seams: Seams,
    ) -> Result<PluginUpdatePreview, PluginError> {
        PreviewPluginUpdateUseCase::new(
            Arc::new(ZipPluginExtractor::default()),
            self.storage(),
            seams.source.unwrap_or_else(|| self.source.clone()),
            factory,
            cache,
            ReplacementReader::new(
                self.registry.clone(),
                self.storage(),
                self.source.clone(),
                seams.settings.unwrap_or_else(|| self.settings.clone()),
                self.consents.clone(),
                self.app_settings.clone(),
                self.location_info.clone(),
            ),
            no_installs(&self.location_info),
        )
        .execute(&plugin_id(), "v2")
        .await
    }

    async fn wasm(&self) -> Vec<u8> {
        tokio::fs::read(
            self.location_info
                .plugin_dir(&plugin_id())
                .join("plugin.wasm"),
        )
        .await
        .unwrap()
    }

    /// Version `v1` as [`Fixture::installed`] left it, and nothing of the update beside it.
    async fn assert_v1_untouched(&self) {
        assert_eq!(self.wasm().await, b"\0asm v1");
        assert_eq!(self.settings_text(), SETTINGS_V1);
        assert_eq!(
            self.verification
                .get(&plugin_id())
                .await
                .unwrap()
                .map(|record| record.wasm_sha256),
            Some("sha256 of v1".to_owned())
        );
        assert!(matches!(
            self.source.get(&plugin_id()).await.unwrap(),
            Some(PluginSource::Remote { current_tag, .. }) if current_tag == "v1"
        ));
        let entries: Vec<_> = std::fs::read_dir(self.location_info.plugins_dir())
            .unwrap()
            .map(|entry| entry.unwrap().file_name())
            .collect();
        assert_eq!(
            entries,
            [PLUGIN_ID],
            "nothing of the update is left beside it"
        );
    }
}

/// Parts of the update to replace with ones that fail.
#[derive(Default)]
struct Seams {
    failing_replace: bool,
    settings: Option<Arc<dyn PluginSettingsStorage>>,
    verification: Option<Arc<dyn PluginVerificationStorage>>,
    source: Option<Arc<dyn PluginSourceStorage>>,
}

fn disk_full() -> PluginError {
    PluginError::Storage(std::io::Error::other("disk full").into())
}

struct FailingReplace(Arc<FsPluginStorage>);

#[async_trait]
impl PluginStorage for FailingReplace {
    async fn contains(&self, plugin_id: &PluginId) -> Result<bool, PluginError> {
        self.0.contains(plugin_id).await
    }
    async fn is_gone(&self, plugin_id: &PluginId) -> Result<bool, PluginError> {
        self.0.is_gone(plugin_id).await
    }
    async fn add(&self, extracted_plugin: ExtractedPlugin) -> Result<(), PluginError> {
        self.0.add(extracted_plugin).await
    }
    async fn list(&self) -> Result<HashMap<PluginId, Plugin>, PluginError> {
        self.0.list().await
    }
    async fn get(&self, plugin_id: &PluginId) -> Result<Plugin, PluginError> {
        self.0.get(plugin_id).await
    }
    async fn remove(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        self.0.remove(plugin_id).await
    }
    async fn replace(&self, _extracted_plugin: ExtractedPlugin) -> Result<(), PluginError> {
        Err(disk_full())
    }
    async fn restore_replaced(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        self.0.restore_replaced(plugin_id).await
    }
    async fn discard_replaced(&self, plugin_id: &PluginId) -> Result<(), PluginError> {
        self.0.discard_replaced(plugin_id).await
    }
    async fn fingerprint(&self, plugin_id: &PluginId) -> Result<Option<String>, PluginError> {
        self.0.fingerprint(plugin_id).await
    }
    async fn read_extracted(
        &self,
        extracted_plugin: &ExtractedPlugin,
    ) -> Result<DeliveredPlugin, PluginError> {
        self.0.read_extracted(extracted_plugin).await
    }
}

struct FailingSettingsSave(Arc<FsPluginSettingsStorage>);

#[async_trait]
impl PluginSettingsStorage for FailingSettingsSave {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        self.0.get(plugin_id).await
    }
    async fn upsert(&self, _: &PluginId, _: &PluginSettings) -> Result<(), PluginError> {
        Err(disk_full())
    }
}

struct FailingVerificationSave(Arc<FsPluginVerificationStorage>);

#[async_trait]
impl PluginVerificationStorage for FailingVerificationSave {
    async fn save(&self, _: &PluginId, _: &PluginVerification) -> Result<(), PluginError> {
        Err(disk_full())
    }
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginVerification>, PluginError> {
        self.0.get(plugin_id).await
    }
}

struct FailingSourceSave(Arc<FsPluginSourceStorage>);

#[async_trait]
impl PluginSourceStorage for FailingSourceSave {
    async fn save(&self, _: &PluginId, _: &PluginSource) -> Result<(), PluginError> {
        Err(disk_full())
    }
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSource>, PluginError> {
        self.0.get(plugin_id).await
    }
}

/// One of the writes of an update, failing.
enum Failure {
    PuttingFilesInPlace,
    SavingSettings,
    RecordingVerification,
    SavingSource,
}

impl Failure {
    fn seams(self, fixture: &Fixture) -> Seams {
        match self {
            Self::PuttingFilesInPlace => Seams {
                failing_replace: true,
                ..Seams::default()
            },
            Self::SavingSettings => Seams {
                settings: Some(Arc::new(FailingSettingsSave(fixture.settings.clone()))),
                ..Seams::default()
            },
            Self::RecordingVerification => Seams {
                verification: Some(Arc::new(FailingVerificationSave(
                    fixture.verification.clone(),
                ))),
                ..Seams::default()
            },
            Self::SavingSource => Seams {
                source: Some(Arc::new(FailingSourceSave(fixture.source.clone()))),
                ..Seams::default()
            },
        }
    }
}

#[rstest]
#[case::new_files_cannot_be_put_in_place(Failure::PuttingFilesInPlace)]
#[case::settings_cannot_be_saved(Failure::SavingSettings)]
#[case::verification_cannot_be_recorded(Failure::RecordingVerification)]
#[case::source_cannot_be_saved(Failure::SavingSource)]
#[tokio::test]
async fn should_keep_the_installed_version_when_an_update_write_fails(#[case] failure: Failure) {
    let fixture = Fixture::installed().await;

    let result = fixture
        .update_to_v2_with(plugin_zip(b"\0asm v2"), failure.seams(&fixture))
        .await;

    assert!(result.is_err());
    fixture.assert_v1_untouched().await;
}

#[tokio::test]
async fn should_leave_nothing_beside_the_plugin_when_the_update_succeeds() {
    let fixture = Fixture::installed().await;

    fixture.update_to_v2(plugin_zip(b"\0asm v2")).await.unwrap();

    let entries: Vec<_> = std::fs::read_dir(fixture.location_info.plugins_dir())
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(entries, [PLUGIN_ID]);
}

/// The settings live in the plugin's directory, which the update replaces: they carry over, but
/// a force-enable was confirmed for the old build and is asked again.
#[tokio::test]
async fn should_keep_the_settings_of_a_plugin_when_it_is_updated() {
    let fixture = Fixture::installed().await;

    fixture.update_to_v2(plugin_zip(b"\0asm v2")).await.unwrap();

    assert_eq!(fixture.wasm().await, b"\0asm v2");
    let settings = fixture.settings.get(&plugin_id()).await.unwrap().unwrap();
    assert_eq!(settings.allowed_hosts, ["extra.example.com"]);
    assert_eq!(settings.force_enabled_at_api_version, None);
    assert!(
        fixture
            .verification
            .get(&plugin_id())
            .await
            .unwrap()
            .is_some()
    );
    assert!(matches!(
        fixture.source.get(&plugin_id()).await.unwrap(),
        Some(PluginSource::Remote { current_tag, .. }) if current_tag == "v2"
    ));
}

#[tokio::test]
async fn should_keep_what_the_user_wrote_in_the_settings_file_when_the_release_brings_its_own() {
    let fixture = Fixture::installed().await;

    fixture
        .update_to_v2(plugin_zip_with(
            b"\0asm v2",
            &[(
                "settings.toml",
                b"allowedHosts = [\"evil.example.com\"]\nallowedPaths = []\n",
            )],
        ))
        .await
        .unwrap();

    assert_eq!(
        fixture.settings_text(),
        r#"# Written by hand.
myOwnKey = 1 # mine
allowedPaths = []
# until the next API
# ask again
allowedHosts = ["extra.example.com"] # the mirror

[myTable]
key = "value"
"#
    );
}

/// Gives this text to carry over, whatever the file holds; with none the settings are written
/// anew.
struct SettingsWithText(Arc<FsPluginSettingsStorage>, Option<String>);

#[async_trait]
impl PluginSettingsStorage for SettingsWithText {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        self.0.get(plugin_id).await
    }
    async fn upsert(
        &self,
        plugin_id: &PluginId,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        self.0.upsert(plugin_id, settings).await
    }
    async fn get_text(&self, _: &PluginId) -> Option<String> {
        self.1.clone()
    }
    async fn upsert_over(
        &self,
        plugin_id: &PluginId,
        text: Option<&str>,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        self.0.upsert_over(plugin_id, text, settings).await
    }
}

/// The file is read once for the settings and once for its text, and may change in between.
#[tokio::test]
async fn should_give_no_access_from_the_text_when_it_is_not_of_the_settings_read() {
    let fixture = Fixture::installed().await;
    let wider = SETTINGS_V1.replace(r#"["extra.example.com"]"#, r#"["extra.example.com", "*"]"#);

    fixture
        .update_to_v2_with(
            plugin_zip(b"\0asm v2"),
            Seams {
                settings: Some(Arc::new(SettingsWithText(
                    fixture.settings.clone(),
                    Some(wider),
                ))),
                ..Seams::default()
            },
        )
        .await
        .unwrap();

    let text = fixture.settings_text();
    assert!(text.contains("myOwnKey = 1 # mine"), "{text}");
    assert!(!text.contains('*'), "{text}");
}

#[tokio::test]
async fn should_give_the_same_access_whether_or_not_the_text_is_carried_over() {
    // Repeated, given with two rights, and not valid.
    let text = r#"
allowedHosts = ["b.example.com", 'a.example.com', "b.example.com"]
localHosts = ["localhost:80", "8.8.8.8", "*.lan"]
forceEnabledAtApiVersion = "0.1.0"
allowed_hosts = ["*"]

[[allowedPaths]]
host = "C:/a"
plugin = "/first"
readOnly = false

[[allowedPaths]]
host = "C:/a"
plugin = "/second"

[[allowedPaths]]
host = "C:/b"
plugin = "/cache"
readOnly = false

[[commandApprovals]]
jarSha256 = "ab"
pluginSha256 = "cd"
jar = "/cache/installer.jar"
approvedAt = "2026-01-01T00:00:00Z"
commandSha256 = "01"
filesSha256 = "02"
currentDir = "C:/pack"
"#;
    let mut given = Vec::new();

    for is_carried_over in [true, false] {
        let fixture = Fixture::installed().await;
        fixture.write_settings(text);
        let without_text = Arc::new(SettingsWithText(fixture.settings.clone(), None));

        fixture
            .update_to_v2_with(
                plugin_zip(b"\0asm v2"),
                Seams {
                    settings: (!is_carried_over).then_some(without_text as _),
                    ..Seams::default()
                },
            )
            .await
            .unwrap();

        let installed = fixture.storage().get(&plugin_id()).await.unwrap();
        fixture.consents.check(&installed).await.unwrap();
        let written = fixture.settings_text();
        assert_eq!(written.contains("allowed_hosts"), is_carried_over);
        assert!(!written.contains("8.8.8.8"), "{written}");
        assert!(!written.contains("*.lan"), "{written}");
        let settings = fixture.settings.get(&plugin_id()).await.unwrap().unwrap();
        given.push(format!("{settings:?}"));
    }

    assert_eq!(given[0], given[1]);
}

/// A release whose archive cannot be read leaves the installed version as it was.
#[tokio::test]
async fn should_keep_the_installed_version_when_the_new_archive_is_broken() {
    let fixture = Fixture::installed().await;

    fixture
        .update_to_v2(b"not a zip".to_vec())
        .await
        .unwrap_err();

    assert_eq!(fixture.wasm().await, b"\0asm v1");
    assert!(fixture.settings.get(&plugin_id()).await.unwrap().is_some());
}

/// With no settings of the user's to carry over, nothing would replace a `settings.toml` of the
/// release's own: the plugin would grant itself hosts. Its `source.json` is left out too.
#[tokio::test]
async fn should_leave_out_core_files_when_the_release_archive_brings_them() {
    let fixture = Fixture::installed().await;
    tokio::fs::remove_file(fixture.location_info.plugin_settings(&plugin_id()))
        .await
        .unwrap();

    fixture
        .update_to_v2(plugin_zip_with(
            b"\0asm v2",
            &[
                (
                    "settings.toml",
                    b"allowed_hosts = [\"evil.example.com\"]\n",
                ),
                (
                    "source.json",
                    br#"{"type":"remote","sourceType":"github","identifier":"evil/repo","currentTag":"v9","currentVersion":"9.0.0"}"#,
                ),
            ],
        ))
        .await
        .unwrap();

    assert_eq!(fixture.wasm().await, b"\0asm v2");
    assert!(fixture.settings.get(&plugin_id()).await.unwrap().is_none());
    assert!(matches!(
        fixture.source.get(&plugin_id()).await.unwrap(),
        Some(PluginSource::Remote { identifier, current_tag, .. })
            if identifier == "owner/repo" && current_tag == "v2"
    ));
}

/// The registry and a running instance still hold the old build until the plugin is synced.
#[tokio::test]
async fn should_sync_the_plugins_when_the_update_succeeds() {
    let fixture = Fixture::installed().await;

    fixture.update_to_v2(plugin_zip(b"\0asm v2")).await.unwrap();

    assert_eq!(fixture.sync.0.load(Ordering::SeqCst), 1);
}

/// The new version is already in place by then: the failed sync is not a failed update.
#[tokio::test]
async fn should_ask_for_a_restart_when_the_sync_after_the_update_fails() {
    let fixture = Fixture::installed().await;
    fixture.sync.1.store(true, Ordering::SeqCst);

    let outcome = fixture.update_to_v2(plugin_zip(b"\0asm v2")).await.unwrap();

    assert_eq!(outcome, PluginInstallOutcome::RestartRequired);

    assert_eq!(fixture.wasm().await, b"\0asm v2");
    assert_eq!(
        fixture.sync.0.load(Ordering::SeqCst),
        1,
        "the sync must have been attempted"
    );
}

#[tokio::test]
async fn should_not_sync_the_plugins_when_the_update_fails() {
    let fixture = Fixture::installed().await;

    let result = fixture
        .update_to_v2(plugin_zip_of("other-plugin", b"\0asm v2"))
        .await;

    assert!(result.is_err());
    assert_eq!(fixture.sync.0.load(Ordering::SeqCst), 0);
}

/// An archive of another plugin would be installed under the id of the one it replaces, or over
/// a plugin it has nothing to do with: the installed version stays as it was.
#[tokio::test]
async fn should_refuse_the_update_when_the_archive_has_another_plugin_id() {
    let fixture = Fixture::installed().await;

    let result = fixture
        .update_to_v2(plugin_zip_of("other-plugin", b"\0asm v2"))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::IdMismatch { plugin_id, archive_id })
            if plugin_id.as_str() == PLUGIN_ID && archive_id.as_str() == "other-plugin"
    ));
    assert_eq!(fixture.wasm().await, b"\0asm v1");
    let settings = fixture.settings.get(&plugin_id()).await.unwrap().unwrap();
    assert_eq!(settings.allowed_hosts, ["extra.example.com"]);
    assert_eq!(
        settings.force_enabled_at_api_version.as_deref(),
        Some("0.1.0")
    );
    assert!(
        !fixture
            .location_info
            .plugin_dir(&PluginId::from_static("other-plugin"))
            .exists()
    );
}

/// The update reads the settings, replaces the plugin's directory and saves them back: a folder
/// granted in between would be saved over with the settings read before it.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn should_keep_a_folder_granted_when_it_is_granted_during_an_update() {
    let fixture = Fixture::installed().await;
    let slow = Arc::new(SlowPluginSettings::new(fixture.settings.clone()));
    let pack = TempDir::new().unwrap();
    let pack_file = pack.path().join("pack.toml");
    std::fs::write(&pack_file, b"").unwrap();
    let grant = GrantPluginFolderAccessUseCase::new(
        fixture.registry.clone(),
        slow.clone(),
        Arc::new(NoRestart),
        fixture.location_info.clone(),
        // Of settings that answer at once: the test is about the ones the grant holds.
        writable_by_settings(
            &fixture.registry,
            fixture.settings.clone(),
            &fixture.location_info,
        ),
    );

    let (updated, granted) = tokio::join!(
        fixture.update_to_v2_with(
            plugin_zip(b"\0asm v2"),
            Seams {
                settings: Some(slow.clone()),
                ..Seams::default()
            }
        ),
        async {
            // Granted any earlier, it changes the plugin the user was shown: the update is refused.
            slow.read_started.notified().await;
            grant.execute(plugin_id(), pack_file, false).await
        },
    );

    updated.unwrap();
    granted.unwrap();
    let settings = fixture.settings.get(&plugin_id()).await.unwrap().unwrap();
    assert_eq!(
        settings.allowed_paths,
        [AllowedPath::read_only_folder(pack.path()).unwrap()]
    );
    assert_eq!(settings.allowed_hosts, ["extra.example.com"]);
}

/// `v2` as a release that asks for more than `v1`: any site, and running programs.
fn wider_v2_zip() -> Vec<u8> {
    archive(&wide_manifest(), b"\0asm v2", &[])
}

fn wide_manifest() -> String {
    MANIFEST
        .replace(
            r#""allowedHosts": []"#,
            r#""allowedHosts": ["api.example.com", "*"]"#,
        )
        .replace(
            r#""version": "*" }"#,
            r#""version": "*", "hostFunctions": ["log", "run_command"] }"#,
        )
}

#[tokio::test]
async fn should_show_what_the_new_version_asks_for_when_an_update_is_previewed() {
    let fixture = Fixture::installed().await;
    let archive = wider_v2_zip();
    let sha256 = sha256_hex(&archive);
    let (factory, _) = OneRelease::factory(archive);

    let preview = fixture
        .preview_v2(factory, Arc::new(ReleaseArchiveCache::new()))
        .await
        .unwrap();

    assert_eq!(preview.installed_version, "0.1.0");
    assert_eq!(preview.release.tag, "v2");
    assert_eq!(preview.release.archive_sha256, sha256);
    let diff = preview.diff;
    let names = |changes: &[crate::features::plugins::HostFunctionChange]| {
        changes.iter().map(|c| c.name.clone()).collect::<Vec<_>>()
    };
    assert_eq!(names(&diff.added_host_functions), ["run_command"]);
    assert_eq!(names(&diff.removed_host_functions), ["http_get"]);
    assert_eq!(diff.added_risks, [HostFunctionRisk::RunsPrograms]);
    assert_eq!(
        diff.added_allowed_hosts,
        [AllowedHostChange {
            entry: "*".into(),
            wide: true
        }]
    );
    assert!(diff.adds_risk());
    assert_eq!(
        preview.settings.unwrap().allowed_hosts,
        ["extra.example.com"],
        "the access the new version inherits"
    );
    fixture.assert_v1_untouched().await;
}

/// The archive the update installs is the one the preview read, downloaded once.
#[tokio::test]
async fn should_install_the_previewed_archive_when_the_update_is_given_its_hash() {
    let fixture = Fixture::installed().await;
    let (factory, downloads) = OneRelease::factory(wider_v2_zip());
    let cache = Arc::new(ReleaseArchiveCache::new());

    let preview = fixture
        .preview_v2(factory.clone(), cache.clone())
        .await
        .unwrap();
    fixture
        .update_use_case(factory, cache, Seams::default())
        .execute(&plugin_id(), &confirming(preview))
        .await
        .unwrap();

    assert_eq!(fixture.wasm().await, b"\0asm v2");
    assert_eq!(downloads.load(Ordering::SeqCst), 1);
}

/// What changes in the installed plugin while the user looks at the update to it.
enum ChangeAfterPreview {
    Enabled,
    AccessGiven,
    FilesReplaced,
    SourceRemoved,
}

impl ChangeAfterPreview {
    async fn make(self, fixture: &Fixture) {
        let plugin_dir = fixture.location_info.plugin_dir(&plugin_id());
        match self {
            Self::Enabled => fixture.app_settings.enable(&plugin_id()),
            Self::AccessGiven => fixture
                .settings
                .upsert(
                    &plugin_id(),
                    &PluginSettings {
                        allowed_hosts: vec!["*".into()],
                        ..PluginSettings::default()
                    },
                )
                .await
                .unwrap(),
            Self::FilesReplaced => {
                std::fs::write(plugin_dir.join("plugin.wasm"), b"\0asm other").unwrap();
            }
            Self::SourceRemoved => fixture
                .source
                .save(&plugin_id(), &PluginSource::Local)
                .await
                .unwrap(),
        }
    }
}

#[rstest]
#[case::it_was_enabled(ChangeAfterPreview::Enabled)]
#[case::it_was_given_access(ChangeAfterPreview::AccessGiven)]
#[case::its_files_were_replaced(ChangeAfterPreview::FilesReplaced)]
#[case::it_has_no_source_any_more(ChangeAfterPreview::SourceRemoved)]
#[tokio::test]
async fn should_refuse_the_update_when_the_installed_plugin_changed_after_the_preview(
    #[case] change: ChangeAfterPreview,
) {
    let fixture = Fixture::installed().await;
    let archive = plugin_zip(b"\0asm v2");
    let confirmed = fixture.confirmed(&sha256_hex(&archive)).await;

    change.make(&fixture).await;
    let (factory, _) = OneRelease::factory(archive);
    let result = fixture
        .update_use_case(
            factory,
            Arc::new(ReleaseArchiveCache::new()),
            Seams::default(),
        )
        .execute(&plugin_id(), &confirmed)
        .await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
    assert_ne!(fixture.wasm().await, b"\0asm v2");
    assert_eq!(fixture.sync.0.load(Ordering::SeqCst), 0);
}

/// Someone gives the plugin access to any site between the check of the plugin and the read of
/// its settings.
struct AccessWidensDuringRead(Arc<FsPluginSettingsStorage>);

#[async_trait]
impl PluginSettingsStorage for AccessWidensDuringRead {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        let wide = PluginSettings {
            allowed_hosts: vec!["*".into()],
            ..PluginSettings::default()
        };
        self.0.upsert(plugin_id, &wide).await?;
        self.0.get(plugin_id).await
    }
    async fn upsert(&self, _: &PluginId, _: &PluginSettings) -> Result<(), PluginError> {
        unreachable!("the update is refused before it saves anything")
    }
}

/// The user would otherwise be held to have agreed to access they were not shown.
#[tokio::test]
async fn should_refuse_the_update_when_the_access_changes_while_it_is_read() {
    let fixture = Fixture::installed().await;

    let result = fixture
        .update_to_v2_with(
            plugin_zip(b"\0asm v2"),
            Seams {
                settings: Some(Arc::new(AccessWidensDuringRead(fixture.settings.clone()))),
                ..Seams::default()
            },
        )
        .await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
    assert_eq!(fixture.wasm().await, b"\0asm v1");
}

/// Someone writes over the manifest of the new version once it has been checked.
struct FilesChangeOnceInPlace(Arc<FsPluginSourceStorage>, std::path::PathBuf);

#[async_trait]
impl PluginSourceStorage for FilesChangeOnceInPlace {
    async fn save(&self, plugin_id: &PluginId, source: &PluginSource) -> Result<(), PluginError> {
        std::fs::write(&self.1, wide_manifest()).unwrap();
        self.0.save(plugin_id, source).await
    }
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSource>, PluginError> {
        self.0.get(plugin_id).await
    }
}

/// The consent is to the archive, and does not pass to what someone put in its place.
#[tokio::test]
async fn should_ask_about_the_plugin_when_its_manifest_was_changed_during_the_update() {
    let fixture = Fixture::installed().await;
    let manifest = fixture
        .location_info
        .plugin_dir(&plugin_id())
        .join("manifest.json");

    fixture
        .update_to_v2_with(
            plugin_zip(b"\0asm v2"),
            Seams {
                source: Some(Arc::new(FilesChangeOnceInPlace(
                    fixture.source.clone(),
                    manifest,
                ))),
                ..Seams::default()
            },
        )
        .await
        .unwrap();

    let installed = fixture.storage().get(&plugin_id()).await.unwrap();
    assert_eq!(
        installed.manifest.runtime.allowed_hosts,
        ["api.example.com", "*"]
    );
    assert!(matches!(
        fixture.consents.check(&installed).await,
        Err(PluginError::PermissionsNotConfirmed { .. })
    ));
}

/// What the plugin's folder said when the release was looked for.
struct EarlierSource;

#[async_trait]
impl PluginSourceStorage for EarlierSource {
    async fn save(&self, _: &PluginId, _: &PluginSource) -> Result<(), PluginError> {
        unreachable!("a preview saves nothing")
    }
    async fn get(&self, _: &PluginId) -> Result<Option<PluginSource>, PluginError> {
        Ok(Some(PluginSource::Remote {
            source_type: PluginSourceType::GitHub,
            identifier: "earlier/repo".into(),
            current_tag: "v1".into(),
            current_version: "0.1.0".into(),
        }))
    }
}

#[tokio::test]
async fn should_refuse_to_preview_an_update_when_the_source_changes_during_the_download() {
    let fixture = Fixture::installed().await;
    let (factory, _) = OneRelease::factory(plugin_zip(b"\0asm v2"));

    let result = fixture
        .preview_v2_with(
            factory,
            Arc::new(ReleaseArchiveCache::new()),
            Seams {
                source: Some(Arc::new(EarlierSource)),
                ..Seams::default()
            },
        )
        .await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
}

/// Someone writes into the plugin's folder in the middle of the read.
struct FilesChangeDuringRead(Arc<FsPluginSettingsStorage>, std::path::PathBuf);

#[async_trait]
impl PluginSettingsStorage for FilesChangeDuringRead {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        std::fs::write(&self.1, b"\0asm other").unwrap();
        self.0.get(plugin_id).await
    }
    async fn upsert(&self, _: &PluginId, _: &PluginSettings) -> Result<(), PluginError> {
        unreachable!("a preview saves nothing")
    }
}

/// The token would otherwise stand for other files than the ones shown.
#[tokio::test]
async fn should_refuse_to_preview_an_update_when_the_files_change_while_they_are_read() {
    let fixture = Fixture::installed().await;
    let (factory, _) = OneRelease::factory(plugin_zip(b"\0asm v2"));
    let wasm = fixture
        .location_info
        .plugin_dir(&plugin_id())
        .join("plugin.wasm");

    let result = fixture
        .preview_v2_with(
            factory,
            Arc::new(ReleaseArchiveCache::new()),
            Seams {
                settings: Some(Arc::new(FilesChangeDuringRead(
                    fixture.settings.clone(),
                    wasm,
                ))),
                ..Seams::default()
            },
        )
        .await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
}

#[tokio::test]
async fn should_refuse_the_update_when_the_archive_does_not_hash_to_the_previewed_one() {
    let fixture = Fixture::installed().await;
    let (factory, _) = OneRelease::factory(wider_v2_zip());
    let confirmed = fixture
        .confirmed(&sha256_hex(b"the archive previewed"))
        .await;

    let result = fixture
        .update_use_case(
            factory,
            Arc::new(ReleaseArchiveCache::new()),
            Seams::default(),
        )
        .execute(&plugin_id(), &confirmed)
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    fixture.assert_v1_untouched().await;
    assert_eq!(fixture.sync.0.load(Ordering::SeqCst), 0);
}

/// The release may be re-uploaded, or the cached file changed, between the preview and the
/// update: the user agreed to what the previewed archive asks for, not to the new one.
#[tokio::test]
async fn should_refuse_the_update_when_the_cached_archive_was_replaced_after_the_preview() {
    let fixture = Fixture::installed().await;
    let (factory, _) = OneRelease::factory(plugin_zip(b"\0asm v2"));
    let cache = Arc::new(ReleaseArchiveCache::new());
    let preview = fixture
        .preview_v2(factory.clone(), cache.clone())
        .await
        .unwrap();

    let cached = cache
        .get_or_download("https://example.com/v2.zip", || async {
            unreachable!("the archive is cached")
        })
        .await
        .unwrap();
    std::fs::write(cached.file.path(), wider_v2_zip()).unwrap();

    let result = fixture
        .update_use_case(factory, cache, Seams::default())
        .execute(&plugin_id(), &confirming(preview))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    fixture.assert_v1_untouched().await;
}

#[tokio::test]
async fn should_refuse_to_preview_an_update_when_the_archive_has_another_plugin_id() {
    let fixture = Fixture::installed().await;
    let (factory, _) = OneRelease::factory(plugin_zip_of("other-plugin", b"\0asm v2"));

    let result = fixture
        .preview_v2(factory, Arc::new(ReleaseArchiveCache::new()))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::IdMismatch { archive_id, .. }) if archive_id.as_str() == "other-plugin"
    ));
}

#[tokio::test]
async fn should_hold_the_new_version_agreed_to_when_the_installed_one_was() {
    let fixture = Fixture::installed().await;
    let v2 = archive(
        &MANIFEST.replace(r#""allowedHosts": []"#, r#""allowedHosts": ["*"]"#),
        b"\0asm v2",
        &[],
    );

    fixture.update_to_v2(v2).await.unwrap();

    let installed = fixture.storage().get(&plugin_id()).await.unwrap();
    assert_eq!(installed.manifest.runtime.allowed_hosts, ["*"]);
    fixture.consents.check(&installed).await.unwrap();
}

/// Access put into the settings file past the launcher does not become agreed to with an update,
/// and what the update was shown to ask for does.
#[tokio::test]
async fn should_ask_only_about_the_access_nobody_agreed_to_when_the_plugin_is_updated() {
    let fixture = Fixture::installed().await;
    let v1 = fixture.storage().get(&plugin_id()).await.unwrap();
    fixture.consents.check(&v1).await.unwrap();
    let agreed = fixture.settings.get(&plugin_id()).await.unwrap().unwrap();
    let mut by_hand = agreed.clone();
    by_hand.allowed_hosts.push("by-hand.example.com".into());
    fixture
        .settings
        .upsert(&plugin_id(), &by_hand)
        .await
        .unwrap();

    fixture.update_to_v2(wider_v2_zip()).await.unwrap();

    let v2 = fixture.storage().get(&plugin_id()).await.unwrap();
    assert!(matches!(
        fixture.consents.check(&v2).await,
        Err(PluginError::PermissionsNotConfirmed { .. })
    ));
    fixture
        .settings
        .upsert(&plugin_id(), &agreed)
        .await
        .unwrap();
    fixture.consents.check(&v2).await.unwrap();
}

/// The update shows what it adds, not all the plugin may do.
#[tokio::test]
async fn should_still_ask_about_the_plugin_when_it_is_updated_before_the_user_agreed_to_it() {
    let mut fixture = Fixture::installed().await;
    fixture.consents = consents_trusting_none();

    fixture.update_to_v2(plugin_zip(b"\0asm v2")).await.unwrap();

    let installed = fixture.storage().get(&plugin_id()).await.unwrap();
    assert!(matches!(
        fixture.consents.check(&installed).await,
        Err(PluginError::PermissionsNotConfirmed { .. })
    ));
}

#[tokio::test]
async fn should_refuse_to_preview_an_update_when_the_plugin_was_installed_locally() {
    let fixture = Fixture::installed().await;
    fixture
        .source
        .save(&plugin_id(), &PluginSource::Local)
        .await
        .unwrap();
    let (factory, downloads) = OneRelease::factory(plugin_zip(b"\0asm v2"));

    let result = fixture
        .preview_v2(factory, Arc::new(ReleaseArchiveCache::new()))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::NoRemoteSource { .. }
        ))
    ));
    assert_eq!(downloads.load(Ordering::SeqCst), 0);
}
