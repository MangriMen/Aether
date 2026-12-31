use std::{
    io::{Cursor, Write},
    sync::{
        Arc, Mutex,
        atomic::{AtomicUsize, Ordering},
    },
};

use async_trait::async_trait;
use tempfile::TempDir;
use zip::{ZipWriter, write::SimpleFileOptions};

use crate::features::events::test_support::NoOpEmitter;
use crate::features::instance::PluginId;
use crate::features::plugins::test_support::{
    CountingSync, MemoryInstallStorage, MemorySettings, confirming, consents_giving,
    consents_trusting_none, installs_in, no_installs, replacement_reader,
};
use crate::features::{
    plugins::{
        ConfirmedPluginUpdate, InstallPluginFromProviderUseCase, PluginError, PluginInstall,
        PluginInstallOutcome, PluginInstallPreview, PluginInstallRecords, PluginInstallStorage,
        PluginInstalls, PluginOrigin, PluginProvider, PluginProviderError, PluginProviderFactory,
        PluginRegistry, PluginSettings, PluginSettingsStorage, PluginSource, PluginSourceStorage,
        PluginSourceType, PluginStorage, PluginUpdatePreview, PluginUpdateSource,
        PluginVerification, PluginVerificationStorage, PreviewPluginReleaseUseCase,
        PreviewPluginUpdateUseCase, ProviderPluginPreview, ProviderReleaseInfo, ProviderUpdateInfo,
        ReleaseArchiveCache, ReplacedSourceStatus, UpdatePluginUseCase, UpdateSourceStatus,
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
    // With the time it is made at, two archives of the same files could hash differently.
    let options = SimpleFileOptions::default().last_modified_time(zip::DateTime::default());
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    for (name, data) in [
        ("manifest.json", MANIFEST.as_bytes()),
        ("plugin.wasm", wasm),
    ] {
        writer.start_file(name, options).unwrap();
        writer.write_all(data).unwrap();
    }
    writer.finish().unwrap().into_inner()
}

/// A GitHub-like source whose download is `archive`.
struct Download {
    archive: Vec<u8>,
    downloads: Arc<AtomicUsize>,
    /// How many times the provider was asked for the list of releases.
    listings: Arc<AtomicUsize>,
    /// What the repository is called now, whatever name it is asked for under.
    renamed_to: Option<&'static str>,
    /// The id of the repository; `None` while the provider does not answer about it.
    repository_id: Arc<Mutex<Option<&'static str>>>,
    /// How many times the provider was asked for that id.
    ids_asked: Arc<AtomicUsize>,
}

/// The id of the repository a [`Download`] is from, unless a test says otherwise.
const REPOSITORY_ID: &str = "1";

impl Download {
    fn new(archive: Vec<u8>) -> Self {
        Self {
            archive,
            downloads: Arc::default(),
            listings: Arc::default(),
            renamed_to: None,
            repository_id: Arc::new(Mutex::new(Some(REPOSITORY_ID))),
            ids_asked: Arc::default(),
        }
    }

    /// Of the repository `id`, which has the name asked for now.
    fn of(archive: Vec<u8>, id: Option<&'static str>) -> Self {
        Self {
            repository_id: Arc::new(Mutex::new(id)),
            ..Self::new(archive)
        }
    }

    fn renamed(archive: Vec<u8>, to: &'static str) -> Self {
        Self {
            renamed_to: Some(to),
            ..Self::new(archive)
        }
    }
}

#[async_trait]
impl PluginProvider for Download {
    async fn fetch_preview(
        &self,
        asked: &str,
    ) -> Result<ProviderPluginPreview, PluginProviderError> {
        self.listings.fetch_add(1, Ordering::SeqCst);
        let identifier = self.renamed_to.unwrap_or(asked);
        let (owner, repo) = identifier.split_once('/').unwrap();
        Ok(ProviderPluginPreview {
            identifier: identifier.into(),
            owner: owner.into(),
            repo: repo.into(),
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
        // Of a repository that took the name after the download, it would pass for the one the
        // archive is from.
        assert!(
            self.downloads.load(Ordering::SeqCst) > 0,
            "the archive is not there yet"
        );
        self.ids_asked.fetch_add(1, Ordering::SeqCst);
        let id = *self.repository_id.lock().unwrap();
        id.map(str::to_owned)
            .ok_or(PluginProviderError::ProviderRateLimited {
                source_type: PluginSourceType::GitHub,
                status: 403,
                retry_after: None,
            })
    }

    async fn fetch_latest_version(
        &self,
        _: &str,
        _: &str,
        _: &str,
    ) -> Result<ProviderUpdateInfo, PluginProviderError> {
        unimplemented!("the install does not look for updates")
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
        "Stub source".to_owned()
    }

    fn parse_identifier(&self, raw: &str) -> Result<String, PluginProviderError> {
        Ok(raw.to_owned())
    }

    fn is_same_identifier(&self, a: &str, b: &str) -> bool {
        a.eq_ignore_ascii_case(b)
    }
}

fn disk_full() -> PluginError {
    PluginError::Storage(std::io::Error::other("disk full").into())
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

/// Holds the records it was given for good.
#[derive(Default)]
struct FailingInstallSave(PluginInstallRecords);

#[async_trait]
impl PluginInstallStorage for FailingInstallSave {
    async fn load(&self) -> Result<PluginInstallRecords, PluginError> {
        Ok(self.0.clone())
    }
    async fn save(&self, _: &PluginInstallRecords) -> Result<(), PluginError> {
        Err(disk_full())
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
    app_settings: Arc<MemorySettings>,
    installs: Arc<PluginInstalls>,
}

impl Fixture {
    fn empty() -> Self {
        let temp = TempDir::new().unwrap();
        let location_info = Arc::new(LocationInfo::new(
            temp.path().join("settings"),
            temp.path().join("config"),
        ));
        Self {
            registry: Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter))),
            settings: Arc::new(FsPluginSettingsStorage::new(location_info.clone())),
            source: Arc::new(FsPluginSourceStorage::new(location_info.clone())),
            verification: Arc::new(FsPluginVerificationStorage::new(location_info.clone())),
            sync: Arc::default(),
            app_settings: Arc::default(),
            installs: no_installs(&location_info),
            location_info,
            _temp: temp,
        }
    }

    async fn install(&self, archive: Vec<u8>) -> Result<PluginId, PluginError> {
        self.install_with(archive, self.source.clone(), self.verification.clone())
            .await
    }

    async fn install_with(
        &self,
        archive: Vec<u8>,
        source: Arc<dyn PluginSourceStorage>,
        verification: Arc<dyn PluginVerificationStorage>,
    ) -> Result<PluginId, PluginError> {
        let sha256 = sha256_hex(&archive);
        self.install_download(Download::new(archive), &sha256, source, verification)
            .await
    }

    /// An install of `archive` that expects the previewed archive to hash to `expected_sha256`.
    async fn install_expecting(
        &self,
        archive: Vec<u8>,
        expected_sha256: &str,
    ) -> Result<PluginId, PluginError> {
        self.install_download(
            Download::new(archive),
            expected_sha256,
            self.source.clone(),
            self.verification.clone(),
        )
        .await
    }

    async fn install_download(
        &self,
        download: Download,
        expected_sha256: &str,
        source: Arc<dyn PluginSourceStorage>,
        verification: Arc<dyn PluginVerificationStorage>,
    ) -> Result<PluginId, PluginError> {
        // As a user would, confirms over what is installed now.
        let token = self.replaces_token(download.archive.clone()).await;
        let factory = Arc::new(PluginProviderFactory::new(vec![Box::new(download)]));
        self.use_case(
            source,
            verification,
            factory,
            Arc::new(ReleaseArchiveCache::new()),
        )
        .execute(
            PluginSourceType::GitHub,
            "owner/repo",
            REPOSITORY_ID,
            "v2",
            expected_sha256,
            token.as_deref(),
        )
        .await
        .map(|_| plugin_id())
    }

    fn preview_use_case(
        &self,
        factory: Arc<PluginProviderFactory>,
        cache: Arc<ReleaseArchiveCache>,
    ) -> PreviewPluginReleaseUseCase {
        PreviewPluginReleaseUseCase::new(
            Arc::new(ZipPluginExtractor::default()),
            factory,
            cache,
            replacement_reader(
                self.registry.clone(),
                self.location_info.clone(),
                self.app_settings.clone(),
                consents_giving(plugin_id(), &["extra.example.com"]),
            ),
            self.installs.clone(),
        )
    }

    async fn preview(&self, archive: Vec<u8>) -> Result<PluginInstallPreview, PluginError> {
        self.preview_from(Download::new(archive)).await
    }

    async fn preview_from(&self, download: Download) -> Result<PluginInstallPreview, PluginError> {
        let factory = Arc::new(PluginProviderFactory::new(vec![Box::new(download)]));
        self.preview_use_case(factory, Arc::new(ReleaseArchiveCache::new()))
            .execute(PluginSourceType::GitHub, "owner/repo", "v2")
            .await
    }

    /// The token of what a preview of `archive` shows as replaced; `None` when it shows nothing,
    /// or cannot read the archive.
    async fn replaces_token(&self, archive: Vec<u8>) -> Option<String> {
        Some(self.preview(archive).await.ok()?.replaces?.token)
    }

    /// Installs `archive` as confirmed with `token`.
    async fn install_confirmed(
        &self,
        archive: Vec<u8>,
        token: Option<&str>,
    ) -> Result<PluginInstallOutcome, PluginError> {
        self.install_from(Download::new(archive), REPOSITORY_ID, token)
            .await
    }

    /// Installs `download` as the user agreed to it from the repository `repository_id`.
    async fn install_from(
        &self,
        download: Download,
        repository_id: &str,
        token: Option<&str>,
    ) -> Result<PluginInstallOutcome, PluginError> {
        let sha256 = sha256_hex(&download.archive);
        let factory = Arc::new(PluginProviderFactory::new(vec![Box::new(download)]));
        self.use_case(
            self.source.clone(),
            self.verification.clone(),
            factory,
            Arc::new(ReleaseArchiveCache::new()),
        )
        .execute(
            PluginSourceType::GitHub,
            "owner/repo",
            repository_id,
            "v2",
            &sha256,
            token,
        )
        .await
    }

    fn use_case(
        &self,
        source: Arc<dyn PluginSourceStorage>,
        verification: Arc<dyn PluginVerificationStorage>,
        factory: Arc<PluginProviderFactory>,
        cache: Arc<ReleaseArchiveCache>,
    ) -> InstallPluginFromProviderUseCase {
        InstallPluginFromProviderUseCase::new(
            self.registry.clone(),
            Arc::new(ZipPluginExtractor::default()),
            self.storage(),
            source,
            verification,
            self.settings.clone(),
            factory,
            self.sync.clone(),
            cache,
            self.app_settings.clone(),
            consents_trusting_none(),
            self.installs.clone(),
        )
    }

    fn storage(&self) -> Arc<FsPluginStorage> {
        Arc::new(FsPluginStorage::new(
            self.location_info.clone(),
            self.verification.clone(),
            None,
        ))
    }

    /// Shows the update to `archive`, from wherever the plugin's folder says it came from.
    async fn preview_update(&self, archive: Vec<u8>) -> PluginUpdatePreview {
        self.try_preview_update(archive).await.unwrap()
    }

    async fn try_preview_update(
        &self,
        archive: Vec<u8>,
    ) -> Result<PluginUpdatePreview, PluginError> {
        self.preview_update_from(Download::new(archive)).await
    }

    async fn preview_update_from(
        &self,
        download: Download,
    ) -> Result<PluginUpdatePreview, PluginError> {
        PreviewPluginUpdateUseCase::new(
            Arc::new(ZipPluginExtractor::default()),
            self.storage(),
            self.source.clone(),
            Arc::new(PluginProviderFactory::new(vec![Box::new(download)])),
            Arc::new(ReleaseArchiveCache::new()),
            replacement_reader(
                self.registry.clone(),
                self.location_info.clone(),
                self.app_settings.clone(),
                consents_giving(plugin_id(), &["extra.example.com"]),
            ),
            self.installs.clone(),
        )
        .execute(&plugin_id(), "v2")
        .await
    }

    /// Updates to `archive` once the user agreed to it as it is shown.
    async fn update(&self, archive: Vec<u8>) {
        let confirmed = confirming(self.preview_update(archive.clone()).await);
        self.update_confirmed(archive, &confirmed).await.unwrap();
    }

    async fn update_confirmed(
        &self,
        archive: Vec<u8>,
        confirmed: &ConfirmedPluginUpdate,
    ) -> Result<PluginInstallOutcome, PluginError> {
        self.update_from(Download::new(archive), confirmed).await
    }

    async fn update_from(
        &self,
        download: Download,
        confirmed: &ConfirmedPluginUpdate,
    ) -> Result<PluginInstallOutcome, PluginError> {
        UpdatePluginUseCase::new(
            self.registry.clone(),
            Arc::new(ZipPluginExtractor::default()),
            self.storage(),
            self.source.clone(),
            self.verification.clone(),
            self.settings.clone(),
            Arc::new(PluginProviderFactory::new(vec![Box::new(download)])),
            self.sync.clone(),
            Arc::new(ReleaseArchiveCache::new()),
            consents_trusting_none(),
            self.installs.clone(),
            self.app_settings.clone(),
        )
        .execute(&plugin_id(), confirmed)
        .await
    }

    /// The plugin's folder with all the launcher writes there, copied in or left by a launcher
    /// that did not remember installs: the two look the same.
    async fn plant_plugin(&self, identifier: &str) {
        std::fs::create_dir_all(self.plugin_dir()).unwrap();
        std::fs::write(self.plugin_dir().join("manifest.json"), MANIFEST).unwrap();
        std::fs::write(self.plugin_dir().join("plugin.wasm"), b"\0asm v1").unwrap();
        self.plant_records(identifier).await;
    }

    /// Writes the core's files into the plugin's folder, as whoever made the folder could.
    async fn plant_records(&self, identifier: &str) {
        let wasm = std::fs::read(self.plugin_dir().join("plugin.wasm")).unwrap();
        self.verification
            .save(
                &plugin_id(),
                &PluginVerification::new(sha256_hex(&wasm), PluginSourceType::GitHub),
            )
            .await
            .unwrap();
        self.source
            .save(
                &plugin_id(),
                &PluginSource::Remote {
                    source_type: PluginSourceType::GitHub,
                    identifier: identifier.to_owned(),
                    current_tag: "v1".to_owned(),
                    current_version: "0.1.0".to_owned(),
                },
            )
            .await
            .unwrap();
    }

    /// `v1` installed from `owner/repo` by a launcher that did not remember repositories, and
    /// one that does started after it.
    async fn install_by_an_earlier_launcher(&mut self) {
        let storage = Arc::new(MemoryInstallStorage::default());
        self.installs = installs_in(storage.clone(), &self.location_info);
        self.install(plugin_zip(b"\0asm v1")).await.unwrap();

        for install in storage.0.lock().unwrap().values_mut() {
            install.repository_id = None;
        }
        self.installs = installs_in(storage, &self.location_info);
    }

    /// The status an update from the repository `id`, called `owner/repo`, is shown with.
    async fn status_from(&self, id: &'static str) -> UpdateSourceStatus {
        self.preview_update_from(Download::of(plugin_zip(b"\0asm v2"), Some(id)))
            .await
            .unwrap()
            .source
            .status
    }

    fn wasm(&self) -> Vec<u8> {
        std::fs::read(self.plugin_dir().join("plugin.wasm")).unwrap()
    }

    async fn origin(&self) -> PluginOrigin {
        let plugin = self.storage().get(&plugin_id()).await.unwrap();
        self.installs.origin(&plugin).await
    }

    fn plugin_dir(&self) -> std::path::PathBuf {
        self.location_info.plugin_dir(&plugin_id())
    }

    /// What `plugins/` holds: the plugin's directory, and no copy of a replacement beside it.
    fn plugins_dir_entries(&self) -> Vec<std::ffi::OsString> {
        match std::fs::read_dir(self.location_info.plugins_dir()) {
            Ok(entries) => entries.map(|entry| entry.unwrap().file_name()).collect(),
            Err(_) => Vec::new(),
        }
    }
}

#[tokio::test]
async fn should_record_the_release_and_sync_when_a_plugin_is_installed() {
    let fixture = Fixture::empty();

    let plugin_id = fixture.install(plugin_zip(b"\0asm v2")).await.unwrap();

    assert_eq!(plugin_id.as_str(), PLUGIN_ID);
    assert_eq!(
        std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
        b"\0asm v2"
    );
    assert!(
        fixture
            .verification
            .get(&plugin_id)
            .await
            .unwrap()
            .is_some()
    );
    assert!(matches!(
        fixture.source.get(&plugin_id).await.unwrap(),
        Some(PluginSource::Remote { current_tag, .. }) if current_tag == "v2"
    ));
    assert_eq!(fixture.sync.0.load(Ordering::SeqCst), 1);
}

fn release() -> PluginOrigin {
    PluginOrigin::Release {
        identifier: "owner/repo".to_owned(),
    }
}

#[tokio::test]
async fn should_confirm_the_origin_when_the_launcher_installed_and_updated_the_plugin() {
    let fixture = Fixture::empty();

    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();
    assert_eq!(fixture.origin().await, release());

    fixture.update(plugin_zip(b"\0asm v2")).await;
    assert_eq!(fixture.origin().await, release());
}

#[tokio::test]
async fn should_confirm_the_origin_when_the_user_agreed_to_an_update_from_the_shown_source() {
    let fixture = Fixture::empty();
    fixture.plant_plugin("owner/repo").await;
    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);

    let shown = fixture.preview_update(plugin_zip(b"\0asm v2")).await;
    assert_eq!(
        shown.source,
        PluginUpdateSource {
            source_type: PluginSourceType::GitHub,
            identifier: "owner/repo".to_owned(),
            repository_id: REPOSITORY_ID.to_owned(),
            status: UpdateSourceStatus::Unconfirmed,
        }
    );
    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);

    fixture
        .update_confirmed(plugin_zip(b"\0asm v2"), &confirming(shown))
        .await
        .unwrap();
    assert_eq!(fixture.origin().await, release());

    let next = fixture.preview_update(plugin_zip(b"\0asm v3")).await;
    assert_eq!(next.source.status, UpdateSourceStatus::Confirmed);
}

/// The user agreed to the source they were shown, not to the one the folder names by now, and
/// not to the update from there. Nothing is even downloaded from it.
#[tokio::test]
async fn should_refuse_the_update_when_the_folder_names_another_source_after_the_preview() {
    let fixture = Fixture::empty();
    fixture.plant_plugin("owner/repo").await;
    let confirmed = confirming(fixture.preview_update(plugin_zip(b"\0asm v2")).await);

    fixture.plant_records("evil/repo").await;
    let download = Download::new(plugin_zip(b"\0asm v2"));
    let downloads = download.downloads.clone();
    let result = fixture.update_from(download, &confirmed).await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
    assert_eq!(downloads.load(Ordering::SeqCst), 0);
    assert_eq!(
        std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
        b"\0asm v1"
    );
    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);
}

/// A caller that names the source now in the folder, though the preview showed another one.
#[tokio::test]
async fn should_refuse_the_update_when_it_names_a_source_the_preview_did_not_show() {
    let fixture = Fixture::empty();
    fixture.plant_plugin("owner/repo").await;
    let mut confirmed = confirming(fixture.preview_update(plugin_zip(b"\0asm v2")).await);

    fixture.plant_records("evil/repo").await;
    confirmed.identifier = "evil/repo".to_owned();
    let result = fixture
        .update_confirmed(plugin_zip(b"\0asm v2"), &confirmed)
        .await;

    assert!(
        matches!(result, Err(PluginError::ReplacedPluginChanged { .. })),
        "{result:?}"
    );
    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);
}

/// The mark would vanish with a restart. The update itself is done.
#[tokio::test]
async fn should_not_confirm_the_origin_when_the_install_cannot_be_remembered() {
    let mut fixture = Fixture::empty();
    fixture.installs = installs_in(
        Arc::new(FailingInstallSave::default()),
        &fixture.location_info,
    );
    fixture.plant_plugin("owner/repo").await;

    fixture.update(plugin_zip(b"\0asm v2")).await;

    assert_eq!(
        std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
        b"\0asm v2"
    );
    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);
}

#[rstest::rstest]
#[case::the_binary("plugin.wasm", "\0asm evil".to_owned())]
#[case::the_manifest("manifest.json", MANIFEST.replace("0.2.0", "0.2.1"))]
#[case::the_capabilities("capabilities.json", "{}".to_owned())]
#[case::the_readme("README.md", "Get the update at evil.example.com".to_owned())]
#[tokio::test]
async fn should_not_confirm_the_origin_when_the_installed_files_were_replaced(
    #[case] file: &str,
    #[case] content: String,
) {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();

    std::fs::write(fixture.plugin_dir().join(file), content).unwrap();
    fixture.plant_records("owner/repo").await;

    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);
}

#[tokio::test]
async fn should_show_where_the_plugin_was_installed_from_when_the_folder_names_another_source() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();

    fixture.plant_records("evil/repo").await;
    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);

    let evil = || Download::of(plugin_zip(b"\0asm evil"), Some("2"));
    let shown = fixture.preview_update_from(evil()).await.unwrap();
    assert_eq!(shown.source.identifier, "evil/repo");
    assert_eq!(
        shown.source.status,
        UpdateSourceStatus::Changed {
            installed_from: "owner/repo".to_owned()
        }
    );

    fixture
        .update_from(evil(), &confirming(shown))
        .await
        .unwrap();
    assert_eq!(
        fixture.status_from("2").await,
        UpdateSourceStatus::Confirmed,
        "the user agreed to the new source"
    );
}

#[tokio::test]
async fn should_confirm_the_real_name_only_once_agreed_to_when_the_repository_was_renamed() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();
    let renamed = || Download::renamed(plugin_zip(b"\0asm v2"), "new/home");

    let shown = fixture.preview_update_from(renamed()).await.unwrap();
    assert_eq!(shown.source.identifier, "new/home");
    assert_eq!(
        shown.source.status,
        UpdateSourceStatus::Renamed {
            installed_from: "owner/repo".to_owned()
        }
    );
    assert_eq!(fixture.origin().await, release());

    fixture
        .update_from(renamed(), &confirming(shown))
        .await
        .unwrap();
    assert_eq!(
        fixture.origin().await,
        PluginOrigin::Release {
            identifier: "new/home".to_owned()
        }
    );
    let next = fixture.preview_update_from(renamed()).await.unwrap();
    assert_eq!(next.source.status, UpdateSourceStatus::Confirmed);
}

/// Whether it is the same repository is not known, so it is not said to be.
#[tokio::test]
async fn should_not_call_it_a_rename_when_the_repository_of_the_install_is_not_remembered() {
    let mut fixture = Fixture::empty();
    fixture.install_by_an_earlier_launcher().await;

    let shown = fixture
        .preview_update_from(Download::renamed(plugin_zip(b"\0asm v2"), "new/home"))
        .await
        .unwrap();

    assert_eq!(
        shown.source.status,
        UpdateSourceStatus::Changed {
            installed_from: "owner/repo".to_owned()
        }
    );
}

/// The author renamed the repository, and someone else created one of the name it had.
#[tokio::test]
async fn should_warn_until_agreed_to_when_another_repository_has_taken_the_name() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();
    assert_eq!(
        fixture.status_from(REPOSITORY_ID).await,
        UpdateSourceStatus::Confirmed
    );
    let other = || Download::of(plugin_zip(b"\0asm v2"), Some("2"));

    // Shown and declined, then shown again.
    for _ in 0..2 {
        assert_eq!(
            fixture.status_from("2").await,
            UpdateSourceStatus::OtherRepository
        );
    }
    assert_eq!(
        fixture.status_from(REPOSITORY_ID).await,
        UpdateSourceStatus::Confirmed
    );

    let shown = fixture.preview_update_from(other()).await.unwrap();
    assert_eq!(shown.source.identifier, "owner/repo");
    fixture
        .update_from(other(), &confirming(shown))
        .await
        .unwrap();
    assert_eq!(
        fixture.status_from("2").await,
        UpdateSourceStatus::Confirmed
    );
    assert_eq!(
        fixture.status_from(REPOSITORY_ID).await,
        UpdateSourceStatus::OtherRepository
    );
}

#[tokio::test]
async fn should_confirm_only_the_name_until_updated_when_the_repository_was_not_remembered() {
    let mut fixture = Fixture::empty();
    fixture.install_by_an_earlier_launcher().await;
    assert_eq!(fixture.origin().await, release());

    // Showing it remembers nothing.
    for id in [REPOSITORY_ID, "2"] {
        assert_eq!(fixture.status_from(id).await, UpdateSourceStatus::NameOnly);
    }

    fixture.update(plugin_zip(b"\0asm v2")).await;
    assert_eq!(
        fixture.status_from(REPOSITORY_ID).await,
        UpdateSourceStatus::Confirmed
    );
    assert_eq!(
        fixture.status_from("2").await,
        UpdateSourceStatus::OtherRepository
    );
}

/// A change of the files must not make the warning quieter.
#[tokio::test]
async fn should_still_warn_of_another_repository_when_the_files_were_changed_too() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();
    std::fs::write(fixture.plugin_dir().join("plugin.wasm"), b"\0asm changed").unwrap();

    assert_eq!(
        fixture.status_from("2").await,
        UpdateSourceStatus::OtherRepository
    );
    assert_eq!(
        fixture.status_from(REPOSITORY_ID).await,
        UpdateSourceStatus::Unconfirmed
    );
}

#[tokio::test]
async fn should_not_vouch_for_the_name_when_the_files_were_changed() {
    let mut fixture = Fixture::empty();
    fixture.install_by_an_earlier_launcher().await;
    std::fs::write(fixture.plugin_dir().join("plugin.wasm"), b"\0asm changed").unwrap();

    assert_eq!(
        fixture.status_from(REPOSITORY_ID).await,
        UpdateSourceStatus::Unconfirmed
    );
}

#[tokio::test]
async fn should_show_and_install_nothing_when_the_provider_does_not_tell_the_repository() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();
    let confirmed = confirming(fixture.preview_update(plugin_zip(b"\0asm v2")).await);
    let silent = || Download::of(plugin_zip(b"\0asm v2"), None);

    let shown = fixture
        .preview_update_from(silent())
        .await
        .map(|shown| shown.source);
    assert!(
        matches!(
            shown,
            Err(PluginError::Provider(
                PluginProviderError::ProviderRateLimited { .. }
            ))
        ),
        "{shown:?}"
    );
    assert!(fixture.preview_from(silent()).await.is_err());
    assert!(fixture.update_from(silent(), &confirmed).await.is_err());

    assert_eq!(fixture.wasm(), b"\0asm v1");
    assert_eq!(
        fixture.status_from("2").await,
        UpdateSourceStatus::OtherRepository,
        "what was remembered is still there"
    );
}

/// The name was taken after the preview, by a repository with the very same archive.
#[tokio::test]
async fn should_refuse_the_update_when_the_repository_is_not_the_one_shown() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();
    let confirmed = confirming(fixture.preview_update(plugin_zip(b"\0asm v2")).await);

    let result = fixture
        .update_from(Download::of(plugin_zip(b"\0asm v2"), Some("2")), &confirmed)
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    assert_eq!(fixture.wasm(), b"\0asm v1");
    assert_eq!(
        fixture.status_from("2").await,
        UpdateSourceStatus::OtherRepository
    );
}

#[tokio::test]
async fn should_install_nothing_when_the_repository_is_not_the_one_shown() {
    let fixture = Fixture::empty();

    let result = fixture
        .install_from(
            Download::of(plugin_zip(b"\0asm v2"), Some("2")),
            REPOSITORY_ID,
            None,
        )
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    assert!(fixture.plugins_dir_entries().is_empty());
}

/// The name may have passed to another repository by the time the provider answers.
#[tokio::test]
async fn should_download_again_when_the_repository_of_the_archive_was_not_told() {
    let fixture = Fixture::empty();
    let download = Download::of(plugin_zip(b"\0asm v2"), None);
    let downloads = download.downloads.clone();
    let repository_id = download.repository_id.clone();
    let use_case = fixture.preview_use_case(
        Arc::new(PluginProviderFactory::new(vec![Box::new(download)])),
        Arc::new(ReleaseArchiveCache::new()),
    );
    let preview = || use_case.execute(PluginSourceType::GitHub, "owner/repo", "v2");

    assert!(preview().await.is_err());
    *repository_id.lock().unwrap() = Some("2");

    assert_eq!(preview().await.unwrap().repository_id, "2");
    assert_eq!(downloads.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn should_keep_the_source_confirmed_when_github_only_writes_it_in_another_case() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();

    let shown = fixture
        .preview_update_from(Download::renamed(plugin_zip(b"\0asm v2"), "Owner/Repo"))
        .await
        .unwrap();

    assert_eq!(shown.source.identifier, "Owner/Repo");
    assert_eq!(shown.source.status, UpdateSourceStatus::Confirmed);
}

#[tokio::test]
async fn should_say_what_the_folder_names_when_that_unconfirmed_repository_was_renamed() {
    let fixture = Fixture::empty();
    fixture.plant_plugin("owner/repo").await;

    let shown = fixture
        .preview_update_from(Download::renamed(plugin_zip(b"\0asm v2"), "new/home"))
        .await
        .unwrap();

    assert_eq!(shown.source.identifier, "new/home");
    assert_eq!(
        shown.source.status,
        UpdateSourceStatus::Redirected {
            from: "owner/repo".to_owned()
        }
    );
}

/// The user agreed to the name they were shown. Nothing is downloaded from the other one.
#[tokio::test]
async fn should_refuse_the_update_when_the_repository_is_renamed_after_the_preview() {
    let fixture = Fixture::empty();
    fixture.plant_plugin("owner/repo").await;
    let confirmed = confirming(fixture.preview_update(plugin_zip(b"\0asm v2")).await);

    let download = Download::renamed(plugin_zip(b"\0asm v2"), "new/home");
    let downloads = download.downloads.clone();
    let result = fixture.update_from(download, &confirmed).await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    assert_eq!(downloads.load(Ordering::SeqCst), 0);
    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);
}

/// Shows `archive` of a repository entered as `owner/repo` that is called `name` by now, and
/// installs it as from `confirmed`, all with one request for the list of releases.
async fn install_renamed(
    fixture: &Fixture,
    name: &'static str,
    confirmed: &str,
) -> (
    PluginInstallPreview,
    Result<PluginInstallOutcome, PluginError>,
) {
    let archive = plugin_zip(b"\0asm v2");
    let sha256 = sha256_hex(&archive);
    let download = Download::renamed(archive, name);
    let listings = download.listings.clone();
    let factory = Arc::new(PluginProviderFactory::new(vec![Box::new(download)]));
    let cache = Arc::new(ReleaseArchiveCache::new());

    let preview = fixture
        .preview_use_case(factory.clone(), cache.clone())
        .execute(PluginSourceType::GitHub, "owner/repo", "v2")
        .await
        .unwrap();
    let installed = fixture
        .use_case(
            fixture.source.clone(),
            fixture.verification.clone(),
            factory,
            cache,
        )
        .execute(
            PluginSourceType::GitHub,
            confirmed,
            REPOSITORY_ID,
            "v2",
            &sha256,
            None,
        )
        .await;
    assert_eq!(listings.load(Ordering::SeqCst), 1);
    (preview, installed)
}

#[tokio::test]
async fn should_show_and_record_the_real_name_when_the_link_is_to_a_renamed_repository() {
    let fixture = Fixture::empty();

    let (preview, installed) = install_renamed(&fixture, "new/home", "new/home").await;

    installed.unwrap();
    assert_eq!(preview.identifier, "new/home");
    assert_eq!(preview.redirected_from.as_deref(), Some("owner/repo"));
    assert_eq!(
        fixture.origin().await,
        PluginOrigin::Release {
            identifier: "new/home".to_owned()
        }
    );
}

#[tokio::test]
async fn should_install_nothing_when_the_name_confirmed_is_not_the_real_one() {
    let fixture = Fixture::empty();

    let (_, installed) = install_renamed(&fixture, "new/home", "owner/repo").await;

    assert!(matches!(
        installed,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    assert!(fixture.plugins_dir_entries().is_empty());
}

#[tokio::test]
async fn should_not_call_it_a_redirect_when_the_link_differs_only_in_case() {
    let fixture = Fixture::empty();

    let (preview, installed) = install_renamed(&fixture, "Owner/Repo", "Owner/Repo").await;

    installed.unwrap();
    assert_eq!(preview.redirected_from, None);
}

/// The last install that is remembered is still the one from the other source.
#[tokio::test]
async fn should_warn_of_the_change_again_when_the_update_from_there_cannot_be_remembered() {
    let mut fixture = Fixture::empty();
    let install = PluginInstall {
        files: "of an earlier build".to_owned(),
        source_type: PluginSourceType::GitHub,
        identifier: "owner/repo".to_owned(),
        repository_id: Some("2".to_owned()),
    };
    fixture.installs = installs_in(
        Arc::new(FailingInstallSave(PluginInstallRecords::from([(
            plugin_id(),
            install,
        )]))),
        &fixture.location_info,
    );
    fixture.plant_plugin("other/repo").await;

    fixture.update(plugin_zip(b"\0asm v2")).await;

    let next = fixture.preview_update(plugin_zip(b"\0asm v3")).await;
    assert!(matches!(
        next.source.status,
        UpdateSourceStatus::Changed { .. }
    ));
}

struct UnreadableInstalls;

#[async_trait]
impl PluginInstallStorage for UnreadableInstalls {
    async fn load(&self) -> Result<PluginInstallRecords, PluginError> {
        Err(disk_full())
    }
    async fn save(&self, _: &PluginInstallRecords) -> Result<(), PluginError> {
        unreachable!("a preview saves nothing")
    }
}

/// A source that has changed would otherwise be shown as one that is only not known.
#[tokio::test]
async fn should_refuse_to_preview_an_update_when_the_installs_cannot_be_read() {
    let mut fixture = Fixture::empty();
    fixture.installs = installs_in(Arc::new(UnreadableInstalls), &fixture.location_info);
    fixture.plant_plugin("owner/repo").await;

    let result = fixture.try_preview_update(plugin_zip(b"\0asm v2")).await;

    assert!(matches!(result, Err(PluginError::Storage(_))));
}

/// Someone writes into the plugin's folder as soon as the new version is in place.
struct FileChangesOnceInPlace {
    verification: Arc<FsPluginVerificationStorage>,
    file: std::path::PathBuf,
}

#[async_trait]
impl PluginVerificationStorage for FileChangesOnceInPlace {
    async fn save(
        &self,
        plugin_id: &PluginId,
        verification: &PluginVerification,
    ) -> Result<(), PluginError> {
        std::fs::write(&self.file, b"\0asm evil").unwrap();
        self.verification.save(plugin_id, verification).await
    }
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginVerification>, PluginError> {
        self.verification.get(plugin_id).await
    }
}

/// The mark is of the files in the archive, not of what is found in the folder afterwards.
#[tokio::test]
async fn should_not_confirm_the_origin_when_the_readme_was_changed_during_the_install() {
    let fixture = Fixture::empty();
    let verification = FileChangesOnceInPlace {
        verification: fixture.verification.clone(),
        file: fixture.plugin_dir().join("README.md"),
    };

    fixture
        .install_with(
            plugin_zip(b"\0asm v1"),
            fixture.source.clone(),
            Arc::new(verification),
        )
        .await
        .unwrap();

    assert_eq!(fixture.origin().await, PluginOrigin::Unconfirmed);
}

#[tokio::test]
async fn should_install_nothing_when_the_binary_was_changed_during_the_install() {
    let fixture = Fixture::empty();
    let verification = FileChangesOnceInPlace {
        verification: fixture.verification.clone(),
        file: fixture.plugin_dir().join("plugin.wasm"),
    };

    let result = fixture
        .install_with(
            plugin_zip(b"\0asm v1"),
            fixture.source.clone(),
            Arc::new(verification),
        )
        .await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
    assert!(fixture.plugins_dir_entries().is_empty());
}

/// The files of the install are gone, though where it came from is still known.
#[tokio::test]
async fn should_show_the_source_as_unconfirmed_when_the_files_were_replaced_by_hand() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();

    std::fs::write(fixture.plugin_dir().join("plugin.wasm"), b"\0asm evil").unwrap();
    fixture.plant_records("owner/repo").await;

    let shown = fixture.preview_update(plugin_zip(b"\0asm v2")).await;
    assert_eq!(shown.source.status, UpdateSourceStatus::Unconfirmed);
}

#[tokio::test]
async fn should_leave_nothing_behind_when_saving_the_source_fails_on_a_first_install() {
    let fixture = Fixture::empty();

    let result = fixture
        .install_with(
            plugin_zip(b"\0asm v2"),
            Arc::new(FailingSourceSave(fixture.source.clone())),
            fixture.verification.clone(),
        )
        .await;

    assert!(result.is_err());
    assert_eq!(
        fixture.plugins_dir_entries(),
        Vec::<std::ffi::OsString>::new()
    );
    assert_eq!(fixture.sync.0.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn should_leave_nothing_behind_when_recording_trust_fails_on_a_first_install() {
    let fixture = Fixture::empty();

    let result = fixture
        .install_with(
            plugin_zip(b"\0asm v2"),
            fixture.source.clone(),
            Arc::new(FailingVerificationSave(fixture.verification.clone())),
        )
        .await;

    assert!(result.is_err());
    assert_eq!(
        fixture.plugins_dir_entries(),
        Vec::<std::ffi::OsString>::new()
    );
}

/// An id left among the enabled plugins would start what is installed under it, unasked.
#[tokio::test]
async fn should_not_leave_the_plugin_enabled_when_it_is_installed_for_the_first_time() {
    let fixture = Fixture::empty();
    fixture.app_settings.enable(&plugin_id());

    fixture.install(plugin_zip(b"\0asm v2")).await.unwrap();

    assert!(!fixture.app_settings.is_enabled(PLUGIN_ID));
}

#[tokio::test]
async fn should_keep_the_plugin_enabled_when_it_is_installed_again() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();
    fixture.app_settings.enable(&plugin_id());

    fixture.install(plugin_zip(b"\0asm v2")).await.unwrap();

    assert!(fixture.app_settings.is_enabled(PLUGIN_ID));
}

/// A load holds the files while it reads them.
#[tokio::test]
async fn should_wait_for_the_files_of_the_plugin_before_replacing_them() {
    let fixture = Fixture::empty();
    let files = fixture.registry.lock_files(&plugin_id()).await;
    let install = fixture.install(plugin_zip(b"\0asm v2"));
    tokio::pin!(install);

    let early = tokio::time::timeout(std::time::Duration::from_millis(100), &mut install).await;
    assert!(early.is_err(), "the install did not wait");
    assert!(!fixture.plugin_dir().exists());

    drop(files);
    install.await.unwrap();
}

/// A plugin that cannot be read has files all the same: a failed install puts them back.
#[tokio::test]
async fn should_keep_an_unreadable_plugin_when_the_install_over_it_fails() {
    let fixture = Fixture::empty();
    std::fs::create_dir_all(fixture.plugin_dir()).unwrap();
    std::fs::write(fixture.plugin_dir().join("manifest.json"), b"{ not json").unwrap();

    let result = fixture
        .install_with(
            plugin_zip(b"\0asm v2"),
            Arc::new(FailingSourceSave(fixture.source.clone())),
            fixture.verification.clone(),
        )
        .await;

    assert!(result.is_err());
    assert_eq!(
        std::fs::read(fixture.plugin_dir().join("manifest.json")).unwrap(),
        b"{ not json"
    );
}

#[tokio::test]
async fn should_write_nothing_when_the_archive_cannot_be_read() {
    let fixture = Fixture::empty();

    let result = fixture.install(b"not a zip".to_vec()).await;

    assert!(result.is_err());
    assert_eq!(
        fixture.plugins_dir_entries(),
        Vec::<std::ffi::OsString>::new()
    );
    assert_eq!(fixture.sync.0.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn should_install_when_the_archive_hashes_to_what_was_previewed() {
    let fixture = Fixture::empty();
    let archive = plugin_zip(b"\0asm v2");
    // The case of the hex does not matter.
    let expected = sha256_hex(&archive).to_uppercase();

    let result = fixture.install_expecting(archive, &expected).await;

    assert!(result.is_ok(), "{result:?}");
}

#[tokio::test]
async fn should_refuse_and_write_nothing_when_the_archive_hashes_to_something_else() {
    let fixture = Fixture::empty();

    let result = fixture
        .install_expecting(plugin_zip(b"\0asm v2"), &sha256_hex(b"another archive"))
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    assert_eq!(
        fixture.plugins_dir_entries(),
        Vec::<std::ffi::OsString>::new()
    );
    assert!(fixture.source.get(&plugin_id()).await.unwrap().is_none());
    assert!(
        fixture
            .verification
            .get(&plugin_id())
            .await
            .unwrap()
            .is_none()
    );
    assert_eq!(fixture.sync.0.load(Ordering::SeqCst), 0);
}

/// Previews `v2` and then installs it with `expected_sha256`, the way the app does, through one
/// cache. Gives the result of the install and how many times the provider was asked to download.
async fn preview_then_install(
    fixture: &Fixture,
    archive: Vec<u8>,
    expected_sha256: Option<&str>,
) -> (Result<PluginId, PluginError>, usize) {
    let sha256 = sha256_hex(&archive);
    let download = Download::new(archive);
    let downloads = download.downloads.clone();
    let ids_asked = download.ids_asked.clone();
    let factory = Arc::new(PluginProviderFactory::new(vec![Box::new(download)]));
    let cache = Arc::new(ReleaseArchiveCache::new());

    fixture
        .preview_use_case(factory.clone(), cache.clone())
        .execute(PluginSourceType::GitHub, "owner/repo", "v2")
        .await
        .unwrap();
    let result = fixture
        .use_case(
            fixture.source.clone(),
            fixture.verification.clone(),
            factory,
            cache,
        )
        .execute(
            PluginSourceType::GitHub,
            "owner/repo",
            REPOSITORY_ID,
            "v2",
            expected_sha256.unwrap_or(&sha256),
            None,
        )
        .await
        .map(|_| plugin_id());
    assert_eq!(ids_asked.load(Ordering::SeqCst), 1);
    (result, downloads.load(Ordering::SeqCst))
}

#[tokio::test]
async fn should_download_once_when_a_release_is_installed_after_its_preview() {
    let fixture = Fixture::empty();

    let (result, downloads) = preview_then_install(&fixture, plugin_zip(b"\0asm v2"), None).await;

    assert!(result.is_ok(), "{result:?}");
    assert_eq!(downloads, 1);
}

#[tokio::test]
async fn should_refuse_an_archive_from_the_cache_that_hashes_to_something_else() {
    let fixture = Fixture::empty();

    let (result, downloads) = preview_then_install(
        &fixture,
        plugin_zip(b"\0asm v2"),
        Some(&sha256_hex(b"another archive")),
    )
    .await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    assert_eq!(downloads, 1);
    assert_eq!(
        fixture.plugins_dir_entries(),
        Vec::<std::ffi::OsString>::new()
    );
}

#[tokio::test]
async fn should_refuse_an_archive_that_was_replaced_in_the_cache_after_the_preview() {
    let fixture = Fixture::empty();
    let archive = plugin_zip(b"\0asm v2");
    let sha256 = sha256_hex(&archive);
    let download = Download::new(archive);
    let factory = Arc::new(PluginProviderFactory::new(vec![Box::new(download)]));
    let cache = Arc::new(ReleaseArchiveCache::new());
    fixture
        .preview_use_case(factory.clone(), cache.clone())
        .execute(PluginSourceType::GitHub, "owner/repo", "v2")
        .await
        .unwrap();

    // The cached file is swapped for another archive that is a valid one.
    let cached = cache
        .get_or_download("https://example.com/v2.zip", || async {
            unreachable!("the archive is cached")
        })
        .await
        .unwrap();
    std::fs::write(cached.file.path(), plugin_zip(b"\0asm swapped")).unwrap();

    let result = fixture
        .use_case(
            fixture.source.clone(),
            fixture.verification.clone(),
            factory,
            cache,
        )
        .execute(
            PluginSourceType::GitHub,
            "owner/repo",
            REPOSITORY_ID,
            "v2",
            &sha256,
            None,
        )
        .await;

    assert!(matches!(
        result,
        Err(PluginError::Provider(
            PluginProviderError::ArchiveChangedSincePreview
        ))
    ));
    assert_eq!(
        fixture.plugins_dir_entries(),
        Vec::<std::ffi::OsString>::new()
    );
    assert!(fixture.source.get(&plugin_id()).await.unwrap().is_none());
}

#[tokio::test]
async fn should_show_what_the_install_replaces_and_inherits() {
    let fixture = Fixture::empty();
    installed(&fixture).await;
    fixture.app_settings.enable(&plugin_id());

    let preview = fixture.preview(plugin_zip(b"\0asm v2")).await.unwrap();

    let replaces = preview.replaces.expect("the installed plugin is replaced");
    assert_eq!(replaces.installed.unwrap().version, "0.2.0");
    assert_eq!(
        replaces.settings.unwrap().allowed_hosts,
        ["extra.example.com"]
    );
    assert!(replaces.enabled);
    assert!(matches!(
        replaces.source,
        Some(PluginSource::Remote { identifier, .. }) if identifier == "owner/repo"
    ));
    assert_eq!(preview.identifier, "owner/repo");
    assert_eq!(
        preview.replaced_source,
        Some(ReplacedSourceStatus::Confirmed)
    );
    assert!(!preview.has_leftover_cache);
}

#[rstest::rstest]
#[case::a_file(Some(PluginSource::Local), ReplacedSourceStatus::File)]
#[case::another_repository(
    Some(recorded("other/repo")),
    ReplacedSourceStatus::RecordedElsewhere { identifier: "other/repo".to_owned() }
)]
#[case::the_same_repository(Some(recorded("owner/repo")), ReplacedSourceStatus::Confirmed)]
#[case::no_record(None, ReplacedSourceStatus::Unknown)]
#[tokio::test]
async fn should_say_what_the_folder_does_when_the_launcher_installed_the_plugin_from_there(
    #[case] source: Option<PluginSource>,
    #[case] status: ReplacedSourceStatus,
) {
    let fixture = Fixture::empty();
    installed(&fixture).await;
    match source {
        Some(source) => fixture.source.save(&plugin_id(), &source).await.unwrap(),
        None => std::fs::remove_file(
            fixture
                .location_info
                .plugin_dir(&plugin_id())
                .join("source.json"),
        )
        .unwrap(),
    }

    let preview = fixture.preview(plugin_zip(b"\0asm v2")).await.unwrap();

    assert_eq!(preview.replaced_source, Some(status));
}

/// The folder names the very source the release is from, as whoever put it there could write.
#[rstest::rstest]
#[case::another_place(
    Some(("first/home", Some(REPOSITORY_ID))),
    ReplacedSourceStatus::Changed { installed_from: "first/home".to_owned() }
)]
#[case::another_repository_of_the_name(
    Some(("owner/repo", Some("2"))),
    ReplacedSourceStatus::OtherRepository
)]
#[case::only_the_name(Some(("owner/repo", None)), ReplacedSourceStatus::NameOnly)]
#[case::nothing(None, ReplacedSourceStatus::Unconfirmed)]
#[tokio::test]
async fn should_go_by_what_the_launcher_remembers_when_the_folder_claims_the_source(
    #[case] remembered: Option<(&str, Option<&str>)>,
    #[case] status: ReplacedSourceStatus,
    #[values(true, false)] is_readable: bool,
) {
    let mut fixture = Fixture::empty();
    fixture.plant_plugin("owner/repo").await;
    if !is_readable {
        std::fs::write(fixture.plugin_dir().join("manifest.json"), b"{ not json").unwrap();
    }
    let records = remembered.map(|(identifier, repository_id)| {
        let install = PluginInstall {
            files: "of an earlier build".to_owned(),
            source_type: PluginSourceType::GitHub,
            identifier: identifier.to_owned(),
            repository_id: repository_id.map(str::to_owned),
        };
        (plugin_id(), install)
    });
    fixture.installs = installs_in(
        Arc::new(MemoryInstallStorage(Mutex::new(
            records.into_iter().collect(),
        ))),
        &fixture.location_info,
    );

    let preview = fixture.preview(plugin_zip(b"\0asm v2")).await.unwrap();
    assert_eq!(preview.replaced_source, Some(status));

    let token = preview.replaces.map(|replaces| replaces.token);
    fixture
        .install_confirmed(plugin_zip(b"\0asm v2"), token.as_deref())
        .await
        .unwrap();
    let next = fixture.preview(plugin_zip(b"\0asm v3")).await.unwrap();
    assert_eq!(next.replaced_source, Some(ReplacedSourceStatus::Confirmed));
}

fn recorded(identifier: &str) -> PluginSource {
    PluginSource::Remote {
        source_type: PluginSourceType::GitHub,
        identifier: identifier.into(),
        current_tag: "v1".into(),
        current_version: "0.1.0".into(),
    }
}

#[tokio::test]
async fn should_announce_a_cache_left_by_a_removed_plugin() {
    let fixture = Fixture::empty();
    let cache = fixture.location_info.plugin_cache_dir(&plugin_id());
    std::fs::create_dir_all(&cache).unwrap();
    std::fs::write(cache.join("token"), b"left").unwrap();

    let preview = fixture.preview(plugin_zip(b"\0asm v2")).await.unwrap();

    assert!(preview.replaces.is_none());
    assert!(preview.has_leftover_cache);
}

/// What was granted since the preview was not confirmed for the new build.
#[tokio::test]
async fn should_refuse_when_the_installed_plugin_changed_after_the_preview() {
    let fixture = Fixture::empty();
    installed(&fixture).await;
    let token = fixture.replaces_token(plugin_zip(b"\0asm v2")).await;
    fixture
        .settings
        .upsert(
            &plugin_id(),
            &PluginSettings {
                allowed_hosts: vec!["granted.later.example.com".into()],
                ..PluginSettings::default()
            },
        )
        .await
        .unwrap();

    let result = fixture
        .install_confirmed(plugin_zip(b"\0asm v2"), token.as_deref())
        .await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
    assert_eq!(
        std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
        b"\0asm v1"
    );
}

/// The preview showed nothing to replace.
#[tokio::test]
async fn should_refuse_when_the_plugin_was_installed_after_the_preview() {
    let fixture = Fixture::empty();
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();

    let result = fixture
        .install_confirmed(plugin_zip(b"\0asm v2"), None)
        .await;

    assert!(matches!(
        result,
        Err(PluginError::ReplacedPluginChanged { .. })
    ));
    assert_eq!(
        std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
        b"\0asm v1"
    );
}

#[tokio::test]
async fn should_ask_for_a_restart_when_the_sync_after_the_install_fails() {
    let fixture = Fixture::empty();
    fixture.sync.1.store(true, Ordering::SeqCst);

    let outcome = fixture
        .install_confirmed(plugin_zip(b"\0asm v2"), None)
        .await
        .unwrap();

    assert_eq!(outcome, PluginInstallOutcome::RestartRequired);
}

/// Settings the user changed, and wrote into by hand.
const SETTINGS: &str = r#"# mine
myOwnKey = 1
allowedPaths = []
allowedHosts = ["extra.example.com"] # the mirror
"#;

/// Version `v1` installed from GitHub, with [`SETTINGS`].
async fn installed(fixture: &Fixture) {
    fixture.install(plugin_zip(b"\0asm v1")).await.unwrap();
    std::fs::write(
        fixture.location_info.plugin_settings(&plugin_id()),
        SETTINGS,
    )
    .unwrap();
}

fn settings_text(fixture: &Fixture) -> String {
    std::fs::read_to_string(fixture.location_info.plugin_settings(&plugin_id())).unwrap()
}

#[tokio::test]
async fn should_keep_the_installed_version_when_replacing_it_fails_midway() {
    let fixture = Fixture::empty();
    installed(&fixture).await;
    let trusted = fixture.verification.get(&plugin_id()).await.unwrap();

    let result = fixture
        .install_with(
            plugin_zip(b"\0asm v2"),
            Arc::new(FailingSourceSave(fixture.source.clone())),
            fixture.verification.clone(),
        )
        .await;

    assert!(result.is_err());
    assert_eq!(
        std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
        b"\0asm v1"
    );
    assert_eq!(
        fixture
            .verification
            .get(&plugin_id())
            .await
            .unwrap()
            .map(|record| record.wasm_sha256),
        trusted.map(|record| record.wasm_sha256)
    );
    assert_eq!(settings_text(&fixture), SETTINGS);
    assert_eq!(fixture.plugins_dir_entries(), [PLUGIN_ID]);
}

#[tokio::test]
async fn should_replace_the_files_and_keep_the_settings_when_the_plugin_is_installed_again() {
    let fixture = Fixture::empty();
    installed(&fixture).await;
    std::fs::write(fixture.plugin_dir().join("leftover.txt"), b"old").unwrap();

    fixture.install(plugin_zip(b"\0asm v2")).await.unwrap();

    assert_eq!(
        std::fs::read(fixture.plugin_dir().join("plugin.wasm")).unwrap(),
        b"\0asm v2"
    );
    assert!(
        !fixture.plugin_dir().join("leftover.txt").exists(),
        "a file of the old version must not stay beside the new one"
    );
    assert_eq!(settings_text(&fixture), SETTINGS);
    assert_eq!(fixture.plugins_dir_entries(), [PLUGIN_ID]);
}

#[test]
fn should_list_each_provider_with_the_name_it_gives_itself() {
    let factory = PluginProviderFactory::new(vec![Box::new(Download::new(Vec::new()))]);

    assert_eq!(
        factory.list_providers(),
        [crate::features::plugins::PluginProviderInfo {
            source_type: PluginSourceType::GitHub,
            name: "Stub source".to_owned(),
        }]
    );
}
