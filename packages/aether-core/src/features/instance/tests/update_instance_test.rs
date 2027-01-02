//! `UpdateInstanceUseCase` updating a pack through the real executor: the version it asks for
//! and records, the stage through a change of game, the files of a pack installed before owners
//! were recorded, and the plugin updater for a provider without plans.
use crate::features::minecraft::{GameVersion, LoaderVersionId};

use crate::features::instance::InstanceName;
use crate::features::instance::{ContentId, ContentVersionId};
use crate::shared::web_url::HttpsUrl;

use std::{
    collections::HashMap,
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::{Instant, SystemTime},
};

use async_trait::async_trait;
use tempfile::TempDir;
use tokio::sync::Notify;
use uuid::Uuid;

use super::hooked_files::{HookedFiles, MoveInHook};
use super::import_instance_test::import_by;
use super::install_instance_test::{Games, pending};

use crate::features::instance::{CapabilityId, PluginId};
use crate::{
    features::{
        events::{EventError, ProgressBarId, ProgressEventType, ProgressService, ProgressStage},
        instance::{
            AnchoredPath, ApplyPackReport, CachedContentAuthor, CachedContentMetadata,
            CachedContentVersionMetadata, CapabilityMetadata, ChangeInstanceGameUseCase,
            CheckPackUpdateUseCase, CheckPackUpdateUseCasePort, ContentAuthor,
            ContentCompatibilityCheckParams, ContentCompatibilityResult, ContentDownloadFailure,
            ContentDownloader, ContentItem, ContentMetadata, ContentMetadataCache, ContentPath,
            ContentProvider, ContentProviderCapabilityMetadata, ContentProviderRejection,
            ContentSearchParams, ContentSearchResult, ContentSource, ContentType, ContentVersion,
            ContentVersionMetadata, CreateInstanceUseCasePort, DeliveredFileStorage,
            DroppedPackFiles, FileSide, InstallFileEntry, InstallPlan, InstallPlanExecutor,
            InstallTarget, Instance, InstanceBuilder, InstanceError, InstanceGame, InstanceId,
            InstanceInstallService, InstanceInstallStage, InstanceLockGuard, InstanceLocks,
            InstanceStorage, ListOptionalPackFilesUseCase, ListOptionalPackFilesUseCasePort,
            ListPackFilesUseCase, NewInstance, OptionalFilesChoice, OptionalPackFile,
            OptionalPackFiles, OverrideLocation, OverrideSource, PackFile, PackFileDelivery,
            PackInfo, PackMetadata, PackReport, PackSource, PackStorage, PackUpdate, PendingPack,
            PlanOrigin, ProviderId, RemoveInstanceUseCasePort, ResolveInstallPlanParams,
            ResolveTarget, UpdateInstanceUseCase, UpdateInstanceUseCasePort, Updater,
            UpdaterCapabilityMetadata, UpdaterFailure,
            infra::{
                FsContentFileService, FsPackCopyService, NoPlatformProviderSelection,
                SqliteDeliveredFileStorage, SqlitePackStorage,
            },
            reset_stuck_install_stages,
        },
        minecraft::{
            LoaderVersionPreference, LoaderVersionService, MinecraftDomainError, ModLoader, modded,
        },
        plugins::UserAction,
        settings::LocationInfo,
    },
    shared::{
        capability::{CapabilityRegistry, infra::MemoryCapabilityRegistry},
        hash::{FileHash, HashAlgorithm},
        request_client::BytesProgress,
    },
};

/// Every call of the plugin an update makes is a part of what the user started.
fn users_update() -> UserAction {
    let action = UserAction::current().expect("the update is the user's");
    assert!(action.is_for(&PluginId::from_static(PLUGIN)));
    assert_eq!(
        action.instances(),
        [InstanceId::try_from(INSTANCE_ID).unwrap()]
    );
    action
}

/// Does not keep anything.
struct NoMetadataCache;

#[async_trait]
impl ContentMetadataCache for NoMetadataCache {
    async fn get_many(
        &self,
        _: &ProviderId,
        _: &[ContentId],
    ) -> HashMap<ContentId, CachedContentMetadata> {
        HashMap::new()
    }

    async fn put_keyed_at(
        &self,
        _: &ProviderId,
        _: &[(ContentId, ContentMetadata)],
        _: SystemTime,
    ) -> bool {
        true
    }

    async fn get_versions(
        &self,
        _: &ProviderId,
        _: &[ContentVersionId],
    ) -> HashMap<ContentVersionId, CachedContentVersionMetadata> {
        HashMap::new()
    }

    async fn put_versions(&self, _: &ProviderId, _: &[ContentVersionMetadata]) -> bool {
        true
    }

    async fn get_authors(
        &self,
        _: &ProviderId,
        _: &[String],
    ) -> HashMap<String, CachedContentAuthor> {
        HashMap::new()
    }

    async fn put_authors(&self, _: &ProviderId, _: &[ContentAuthor]) -> bool {
        true
    }
}

const INSTANCE_ID: &str = "instance";
const PACK_ID: &str = "pack";
const PLUGIN: &str = "plugin";
const CAPABILITY: &str = "provider";

fn provider_id() -> ProviderId {
    ProviderId::from_parts(PLUGIN, CAPABILITY).unwrap()
}

fn origin() -> PlanOrigin {
    PlanOrigin {
        provider_id: provider_id(),
        content_id: PACK_ID.try_into().unwrap(),
    }
}

fn url(name: &str) -> String {
    format!("https://cdn.example/{name}")
}

fn sha1(body: &str) -> String {
    sha1_smol::Sha1::from(body).hexdigest()
}

fn sha1_hash(body: &str) -> FileHash {
    FileHash::new(HashAlgorithm::Sha1, sha1(body)).unwrap()
}

/// A file of the pack, hashed as the downloader below writes it: its URL is its body.
fn pack_file(name: &str, path: &str) -> InstallFileEntry {
    InstallFileEntry::new(
        ContentSource::direct(
            HttpsUrl::parse(&url(name)).unwrap(),
            Some(FileHash::new(HashAlgorithm::Sha1, sha1(&url(name))).unwrap()),
        ),
        ContentPath::parse(path).unwrap(),
        ContentType::Mod,
    )
}

fn neoforge_1_21_4() -> InstanceGame {
    InstanceGame {
        game_version: GameVersion::from_static("1.21.4"),
        mod_loader: ModLoader::NeoForge,
        loader_version: Some(LoaderVersionPreference::Exact(
            LoaderVersionId::from_static("21.4.1"),
        )),
    }
}

// ─── Mocks ─────────────────────────────────────────────────────

/// A version of the pack: the game it names, and its files.
#[derive(Default)]
struct PackVersion {
    game: Option<InstanceGame>,
    files: Vec<InstallFileEntry>,
    overrides: Vec<OverrideSource>,
}

/// The provider of the pack. Its newest version is `v2`; it plans only the versions it has.
struct PackProvider {
    metadata: ContentProviderCapabilityMetadata,
    versions: HashMap<String, PackVersion>,
    /// `false` — a plugin that deploys its packs itself.
    plans: bool,
    /// `false` — no `resolve_pack_metadata`.
    describes: bool,
    asked_metadata: Mutex<Vec<PackSource>>,
    asked_plans: Mutex<Vec<ResolveInstallPlanParams>>,
    /// When the user asked for the last update a plan was resolved for.
    asked_at: Mutex<Option<Instant>>,
}

impl PackProvider {
    fn new(versions: impl IntoIterator<Item = (&'static str, PackVersion)>) -> Self {
        Self {
            metadata: ContentProviderCapabilityMetadata {
                base: CapabilityMetadata {
                    id: CapabilityId::from_static(CAPABILITY),
                    name: CAPABILITY.into(),
                    description: None,
                    icon: None,
                },
                platform: None,
            },
            versions: versions
                .into_iter()
                .map(|(id, version)| (id.to_owned(), version))
                .collect(),
            plans: true,
            describes: true,
            asked_metadata: Mutex::default(),
            asked_plans: Mutex::default(),
            asked_at: Mutex::default(),
        }
    }

    /// `v1` has `a.jar` and `b.jar`; `v2` replaces `a.jar` with `a2.jar`.
    fn v1_and_v2(v2_game: Option<InstanceGame>) -> Self {
        Self::new([
            (
                "v1",
                PackVersion {
                    game: None,
                    files: vec![
                        pack_file("a.jar", "mods/a.jar"),
                        pack_file("b.jar", "mods/b.jar"),
                    ],
                    overrides: Vec::new(),
                },
            ),
            (
                "v2",
                PackVersion {
                    game: v2_game,
                    files: vec![
                        pack_file("a2.jar", "mods/a2.jar"),
                        pack_file("b.jar", "mods/b.jar"),
                    ],
                    overrides: Vec::new(),
                },
            ),
        ])
    }

    /// `v3` replaces `a2.jar` with `a3.jar`.
    fn with_v3(mut self) -> Self {
        self.versions.insert(
            "v3".to_owned(),
            PackVersion {
                files: vec![
                    pack_file("a3.jar", "mods/a3.jar"),
                    pack_file("b.jar", "mods/b.jar"),
                ],
                ..PackVersion::default()
            },
        );
        self
    }

    fn asked_plans(&self) -> Vec<ResolveInstallPlanParams> {
        self.asked_plans.lock().unwrap().clone()
    }
}

#[async_trait]
impl ContentProvider for PackProvider {
    fn metadata(&self) -> &ContentProviderCapabilityMetadata {
        &self.metadata
    }

    fn provider_id(&self) -> ProviderId {
        provider_id()
    }

    async fn search(&self, _: ContentSearchParams) -> Result<ContentSearchResult, InstanceError> {
        unimplemented!()
    }

    async fn get_content(&self, _: ContentId) -> Result<ContentItem, InstanceError> {
        unimplemented!()
    }

    async fn list_versions(&self, _: ContentId) -> Result<Vec<ContentVersion>, InstanceError> {
        unimplemented!()
    }

    async fn resolve_install_plan(
        &self,
        params: ResolveInstallPlanParams,
        _: crate::features::instance::DownloadReport<'_>,
    ) -> Result<InstallPlan, InstanceError> {
        *self.asked_at.lock().unwrap() = Some(users_update().began_at());
        if !self.plans {
            return Err(self.unsupported("resolve_install_plan"));
        }
        self.asked_plans.lock().unwrap().push(params.clone());

        let version_id = params
            .version
            .unwrap_or_else(|| ContentVersionId::try_from("v2").unwrap());
        let version = self.versions.get(version_id.as_str()).ok_or_else(|| {
            InstanceError::ContentProviderError {
                reason: ContentProviderRejection::Provider(format!("no version {version_id}")),
            }
        })?;
        let ResolveTarget::Existing { instance_id, .. } = params.target else {
            unimplemented!("updates only")
        };

        Ok(InstallPlan {
            target: InstallTarget::Existing {
                instance_id,
                game: version.game.clone(),
            },
            files: version.files.clone(),
            overrides: version.overrides.clone(),
        })
    }

    fn plans_installs(&self) -> bool {
        self.plans
    }

    async fn resolve_pack_metadata(
        &self,
        source: PackSource,
    ) -> Result<PackMetadata, InstanceError> {
        if !self.describes {
            return Err(self.unsupported("resolve_pack_metadata"));
        }
        self.asked_metadata.lock().unwrap().push(source);

        Ok(PackMetadata {
            name: "Pack".into(),
            version_id: Some(ContentVersionId::try_from("v2").unwrap()),
            version_name: None,
            description: None,
            game_version: GameVersion::from_static("1.21.1"),
            mod_loader: ModLoader::Fabric,
            loader_version: None,
            file_count: None,
            icon_url: None,
        })
    }

    async fn check_compatibility(
        &self,
        _: &[Instance],
        _: &ContentCompatibilityCheckParams,
    ) -> Result<HashMap<InstanceId, ContentCompatibilityResult>, InstanceError> {
        unimplemented!()
    }
}

/// Where the launcher is killed.
#[derive(Clone, Copy, Debug, PartialEq)]
enum CrashPoint {
    /// While the first file downloads.
    Download,
    /// While the new game is installed.
    Game,
    /// While the game is installed after the pack.
    GameAfterPack,
    /// Right after the file went to this path of the instance.
    Written(&'static str),
    /// While the plugin updates the pack.
    Updater,
}

/// The run hangs at the point, for the test to drop it there.
#[derive(Default)]
struct Crash {
    at: Mutex<Option<CrashPoint>>,
    reached: Notify,
}

impl Crash {
    async fn pass(&self, point: CrashPoint) {
        if *self.at.lock().unwrap() == Some(point) {
            self.reached.notify_one();
            std::future::pending::<()>().await;
        }
    }
}

/// Moving `broken` into the instance fails, and so does every move after it: a disk that went
/// away.
struct Disk {
    crash: Arc<Crash>,
    broken: Mutex<Option<&'static str>>,
    gone: AtomicBool,
}

#[async_trait]
impl MoveInHook for Disk {
    async fn before(&self, content_path: &str, _: &Path) -> Result<(), InstanceError> {
        if *self.broken.lock().unwrap() == Some(content_path) {
            self.gone.store(true, Ordering::SeqCst);
        }
        if self.gone.load(Ordering::SeqCst) {
            return Err(InstanceError::storage(std::io::Error::other("no disk")));
        }
        Ok(())
    }

    async fn after(&self, content_path: &str) {
        let at = *self.crash.at.lock().unwrap();
        if let Some(CrashPoint::Written(path)) = at
            && path == content_path
        {
            self.crash.pass(CrashPoint::Written(path)).await;
        }
    }
}

/// Writes the URL as the file's body; fails for a URL containing `fail`.
struct UrlDownloader(Arc<Crash>);

#[async_trait]
impl ContentDownloader for UrlDownloader {
    async fn download(
        &self,
        _: &ProviderId,
        url: &HttpsUrl,
        _: Option<&FileHash>,
        destination: &Path,
        _: Option<BytesProgress<'_>>,
    ) -> Result<u64, InstanceError> {
        self.0.pass(CrashPoint::Download).await;
        let url = url.as_str();
        if url.contains("fail") {
            return Err(InstanceError::ContentDownloadError(
                ContentDownloadFailure::download(url, "connection refused"),
            ));
        }
        tokio::fs::write(destination, url).await.unwrap();
        Ok(url.len() as u64)
    }
}

/// What the user chose, in every update of these tests.
fn choice() -> OptionalFilesChoice {
    OptionalFilesChoice::from([("mods/map.pw.toml".to_owned(), false)])
}

fn optional_files() -> OptionalPackFiles {
    OptionalPackFiles {
        game: None,
        files: vec![OptionalPackFile {
            id: "mods/map.pw.toml".to_owned(),
            name: "Map".to_owned(),
            description: None,
            default_enabled: true,
            selected: None,
            is_new: true,
        }],
    }
}

#[derive(Default)]
struct RecordingUpdater {
    updated: Mutex<Vec<String>>,
    crash: Arc<Crash>,
    fails: AtomicBool,
    /// Says, when it fails, that what it left is not to be played.
    changes_files: AtomicBool,
    /// The games it was told the instance runs.
    told: Mutex<Vec<InstanceGame>>,
    /// What it was last told the user chose.
    chosen: Mutex<Option<OptionalFilesChoice>>,
    report: Mutex<PackReport>,
}

#[async_trait]
impl Updater for RecordingUpdater {
    fn metadata(&self) -> &UpdaterCapabilityMetadata {
        unimplemented!()
    }

    async fn list_optional_files(
        &self,
        _: &InstanceId,
    ) -> Result<OptionalPackFiles, InstanceError> {
        users_update();
        Ok(optional_files())
    }

    async fn update(
        &self,
        lock: &InstanceLockGuard,
        game: InstanceGame,
        optional_files: Option<OptionalFilesChoice>,
    ) -> Result<PackReport, UpdaterFailure> {
        users_update();
        *self.chosen.lock().unwrap() = optional_files;
        self.told.lock().unwrap().push(game);
        self.updated
            .lock()
            .unwrap()
            .push(lock.instance_id().to_string());
        self.crash.pass(CrashPoint::Updater).await;
        if self.fails.load(Ordering::SeqCst) {
            return Err(UpdaterFailure {
                error: InstanceError::CapabilityOperationError,
                files_changed: self.changes_files.load(Ordering::SeqCst),
            });
        }
        Ok(self.report.lock().unwrap().clone())
    }
}

#[derive(Default)]
struct MemInstanceStorage {
    instances: Mutex<HashMap<String, Instance>>,
    /// How many of the next changes it refuses.
    refuses: Mutex<usize>,
}

impl MemInstanceStorage {
    fn instance(&self) -> Instance {
        self.instances.lock().unwrap()[INSTANCE_ID].clone()
    }
}

#[async_trait]
impl InstanceStorage for MemInstanceStorage {
    async fn list(&self) -> Result<Vec<Instance>, InstanceError> {
        Ok(self.instances.lock().unwrap().values().cloned().collect())
    }

    async fn get(&self, id: &InstanceId) -> Result<Instance, InstanceError> {
        self.instances
            .lock()
            .unwrap()
            .get(id.as_str())
            .cloned()
            .ok_or_else(|| InstanceError::NotFound {
                instance_id: id.to_string(),
            })
    }

    async fn upsert(&self, instance: &Instance) -> Result<(), InstanceError> {
        self.instances
            .lock()
            .unwrap()
            .insert(instance.id().to_string(), instance.clone());
        Ok(())
    }

    async fn update(
        &self,
        id: &InstanceId,
        change: crate::features::instance::InstanceChange<'_>,
    ) -> Result<Instance, InstanceError> {
        {
            let mut refuses = self.refuses.lock().unwrap();
            if *refuses > 0 {
                *refuses -= 1;
                return Err(InstanceError::storage(
                    crate::features::instance::StorageError::other("locked"),
                ));
            }
        }
        let mut instance = self.get(id).await?;
        if change(&mut instance)? {
            self.upsert(&instance).await?;
        }
        Ok(instance)
    }

    async fn remove(&self, _: &InstanceId) -> Result<(), InstanceError> {
        unimplemented!()
    }
}

/// Installs a game as the real install use case does: for a pack it leaves the stage alone, by
/// itself it settles it. Records the stage it found.
struct StageKeepingInstall {
    storage: Arc<MemInstanceStorage>,
    stages: Mutex<Vec<InstanceInstallStage>>,
    /// What an install of the game alone found: the stage and the pending pack.
    alone: Mutex<Vec<(InstanceInstallStage, Option<PendingPack>)>>,
    /// An install of the game alone is called off.
    alone_is_called_off: AtomicBool,
    crash: Arc<Crash>,
    /// Fails, and the storage refuses this many changes after it.
    fails_with_refused_changes: Mutex<Option<usize>>,
}

#[async_trait]
impl InstanceInstallService for StageKeepingInstall {
    async fn execute(
        &self,
        instance_id: InstanceId,
        force: bool,
        parent_bar: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        assert!(!force, "a forced install waits for the lock of the update");
        assert!(parent_bar.is_none(), "the bar of the plan has ended");
        let mut instance = self.storage.get(&instance_id).await?;
        self.alone
            .lock()
            .unwrap()
            .push((instance.install_stage, instance.pending_pack.clone()));
        instance.install_stage = InstanceInstallStage::Installing;
        self.storage.upsert(&instance).await?;
        self.crash.pass(CrashPoint::GameAfterPack).await;
        if self.alone_is_called_off.load(Ordering::SeqCst) {
            instance.install_stage = InstanceInstallStage::NotInstalled;
            self.storage.upsert(&instance).await?;
            return Err(InstanceError::Cancelled);
        }
        instance.mark_installed();
        self.storage.upsert(&instance).await
    }

    async fn execute_for_pack(
        &self,
        instance_id: InstanceId,
        _: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        let instance = self.storage.get(&instance_id).await?;
        self.stages.lock().unwrap().push(instance.install_stage);
        self.crash.pass(CrashPoint::Game).await;
        if let Some(refused) = *self.fails_with_refused_changes.lock().unwrap() {
            *self.storage.refuses.lock().unwrap() = refused;
            return Err(InstanceError::CapabilityOperationError);
        }
        Ok(())
    }
}

#[derive(Default)]
struct AnyLoaderVersion {
    unreachable: AtomicBool,
}

#[async_trait]
impl LoaderVersionService for AnyLoaderVersion {
    async fn resolve(
        &self,
        _: &GameVersion,
        _: &ModLoader,
        _: Option<&LoaderVersionPreference>,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
        if self.unreachable.load(Ordering::SeqCst) {
            return Err(MinecraftDomainError::DefaultLoaderNotFound);
        }
        Ok(None)
    }

    async fn try_get_default(
        &self,
        _: &GameVersion,
        _: &ModLoader,
    ) -> Result<Option<LoaderVersionPreference>, MinecraftDomainError> {
        Ok(None)
    }
}

struct NoCreateInstance;

#[async_trait]
impl CreateInstanceUseCasePort for NoCreateInstance {
    async fn execute(
        &self,
        _: NewInstance,
        _: Option<&ProgressBarId>,
    ) -> Result<InstanceId, InstanceError> {
        unimplemented!("updates create no instance")
    }

    async fn execute_for_pack(
        &self,
        _: NewInstance,
        _: Option<ContentVersionId>,
        _: Option<&ProgressBarId>,
    ) -> Result<InstanceId, InstanceError> {
        unimplemented!("updates create no instance")
    }
}

struct NoRemoveInstance;

#[async_trait]
impl RemoveInstanceUseCasePort for NoRemoveInstance {
    async fn execute(&self, _: InstanceId) -> Result<(), InstanceError> {
        unimplemented!("updates remove no instance")
    }
}

struct NoProgress;

#[async_trait]
impl ProgressService for NoProgress {
    async fn init_progress(
        &self,
        _: ProgressEventType,
        _: f64,
        _: ProgressStage,
    ) -> Result<ProgressBarId, EventError> {
        Err(EventError::NotInitialized)
    }
    async fn init_or_edit_progress(
        &self,
        _: Option<ProgressBarId>,
        _: ProgressEventType,
        _: f64,
        _: ProgressStage,
    ) -> Result<ProgressBarId, EventError> {
        Err(EventError::NotInitialized)
    }
    async fn emit_progress(
        &self,
        _: &ProgressBarId,
        _: f64,
        _: Option<ProgressStage>,
    ) -> Result<(), EventError> {
        Ok(())
    }
    async fn edit_progress(
        &self,
        _: &ProgressBarId,
        _: ProgressEventType,
        _: f64,
        _: ProgressStage,
    ) -> Result<(), EventError> {
        Ok(())
    }
}

// ─── Fixture ───────────────────────────────────────────────────

struct Fixture {
    _temp_dir: TempDir,
    location_info: Arc<LocationInfo>,
    storage: Arc<MemInstanceStorage>,
    pack_storage: Arc<SqlitePackStorage>,
    delivered_files: Arc<SqliteDeliveredFileStorage>,
    loader_versions: Arc<AnyLoaderVersion>,
    install: Arc<StageKeepingInstall>,
    updater: Arc<RecordingUpdater>,
    crash: Arc<Crash>,
    files: Arc<HookedFiles<Disk>>,
    locks: Arc<InstanceLocks>,
    games: Arc<Games>,
    use_case: UpdateInstanceUseCase,
    check: CheckPackUpdateUseCase,
    providers: Arc<MemoryCapabilityRegistry<Arc<dyn ContentProvider>>>,
    updaters: Arc<MemoryCapabilityRegistry<Arc<dyn Updater>>>,
}

impl Fixture {
    /// An installed Fabric 1.21.1 instance of the pack's `v1`, its pack served by `provider`
    /// (`None` — by no content provider, only an updater).
    #[expect(clippy::too_many_lines, reason = "wires the use case to the executor")]
    async fn new(provider: Option<Arc<PackProvider>>) -> Self {
        let temp_dir = TempDir::new().unwrap();
        let location_info = Arc::new(LocationInfo::new(
            temp_dir.path().join("settings"),
            temp_dir.path().to_path_buf(),
        ));
        tokio::fs::create_dir_all(
            location_info.instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap()),
        )
        .await
        .unwrap();

        let storage = Arc::new(MemInstanceStorage::default());
        let mut instance = InstanceBuilder::new(
            InstanceId::try_from(INSTANCE_ID).unwrap(),
            InstanceName::parse("Instance").unwrap(),
            GameVersion::from_static("1.21.1"),
            ModLoader::Fabric,
        )
        .with_pack_info(Some(PackInfo {
            provider_id: provider_id(),
            modpack_id: PACK_ID.try_into().unwrap(),
            version_id: "v1".to_owned(),
        }))
        .build();
        instance.install_stage = InstanceInstallStage::Installed;
        storage.upsert(&instance).await.unwrap();

        let providers = Arc::new(MemoryCapabilityRegistry::<Arc<dyn ContentProvider>>::default());
        if let Some(provider) = provider {
            providers
                .add(
                    PluginId::from_static(PLUGIN),
                    CapabilityId::from_static(CAPABILITY),
                    provider,
                )
                .await
                .unwrap();
        }
        let crash = Arc::new(Crash::default());
        let updater = Arc::new(RecordingUpdater {
            crash: crash.clone(),
            ..RecordingUpdater::default()
        });
        let updaters = Arc::new(MemoryCapabilityRegistry::<Arc<dyn Updater>>::default());
        updaters
            .add(
                PluginId::from_static(PLUGIN),
                CapabilityId::from_static(CAPABILITY),
                updater.clone(),
            )
            .await
            .unwrap();

        let install = Arc::new(StageKeepingInstall {
            storage: storage.clone(),
            stages: Mutex::default(),
            alone: Mutex::default(),
            alone_is_called_off: AtomicBool::default(),
            crash: crash.clone(),
            fails_with_refused_changes: Mutex::default(),
        });
        let files = Arc::new(HookedFiles {
            real: FsContentFileService::new(location_info.clone()),
            hook: Disk {
                crash: crash.clone(),
                broken: Mutex::default(),
                gone: AtomicBool::default(),
            },
        });
        let pack_storage = Arc::new(SqlitePackStorage::in_memory().await);
        let delivered_files =
            Arc::new(SqliteDeliveredFileStorage::new(pack_storage.pool().clone()));
        let pack_copies = Arc::new(FsPackCopyService::new(location_info.clone()));
        let loader_versions = Arc::new(AnyLoaderVersion::default());
        let change_game = Arc::new(ChangeInstanceGameUseCase::new(
            storage.clone(),
            loader_versions.clone(),
            install.clone(),
        ));
        let executor = Arc::new(InstallPlanExecutor::new(
            providers.clone(),
            Arc::new(NoPlatformProviderSelection),
            storage.clone(),
            Arc::new(NoCreateInstance),
            change_game.clone(),
            Arc::new(crate::features::minecraft::test_support::RecordingGameDownload::default()),
            Arc::new(UrlDownloader(crash.clone())),
            files.clone(),
            pack_storage.clone(),
            delivered_files.clone(),
            pack_copies.clone(),
            location_info.clone(),
            Arc::new(NoProgress),
            Arc::new(NoRemoveInstance),
            Arc::new(NoMetadataCache),
            crate::shared::limits::ContentInstallLimits::default(),
        ));

        let locks = Arc::new(InstanceLocks::new());
        let games = Arc::new(Games::default());
        let check = CheckPackUpdateUseCase::new(storage.clone(), providers.clone());
        let use_case = UpdateInstanceUseCase::new(
            storage.clone(),
            updaters.clone(),
            providers.clone(),
            executor,
            install.clone(),
            locks.clone(),
            games.clone(),
            delivered_files.clone(),
            pack_copies.clone(),
            Arc::new(ListPackFilesUseCase::new(
                files.clone(),
                pack_copies,
                delivered_files.clone(),
                location_info.clone(),
            )),
            Arc::new(ApplyPackReport::new(storage.clone(), change_game)),
        );

        Self {
            _temp_dir: temp_dir,
            location_info,
            storage,
            pack_storage,
            delivered_files,
            loader_versions,
            install,
            updater,
            crash,
            files,
            locks,
            games,
            use_case,
            check,
            providers,
            updaters,
        }
    }

    /// What of its pack the user may leave out, as told by `updaters`.
    async fn optional_files(
        &self,
        updaters: Arc<MemoryCapabilityRegistry<Arc<dyn Updater>>>,
    ) -> Result<OptionalPackFiles, InstanceError> {
        ListOptionalPackFilesUseCase::new(
            self.storage.clone(),
            Arc::new(MemoryCapabilityRegistry::default()),
            updaters,
            self.providers.clone(),
        )
        .of_instance(InstanceId::try_from(INSTANCE_ID).unwrap())
        .await
    }

    /// The launcher is killed at `point` of the update and started again.
    async fn crash_update(&self, point: CrashPoint) {
        self.crash_update_to(None, point).await;
    }

    async fn crash_update_to(&self, version: Option<&str>, point: CrashPoint) {
        *self.crash.at.lock().unwrap() = Some(point);
        {
            let update = self.update_to(version);
            tokio::pin!(update);
            tokio::select! {
                result = &mut update => panic!("the update never got to {point:?}: {result:?}"),
                () = self.crash.reached.notified() => {}
            }
        }
        *self.crash.at.lock().unwrap() = None;
        reset_stuck_install_stages(self.storage.as_ref())
            .await
            .unwrap();
    }

    /// What the instance is left in: its stage, and the pack still to be delivered.
    fn state(&self) -> (InstanceInstallStage, Option<PendingPack>) {
        let instance = self.storage.instance();
        (instance.install_stage, instance.pending_pack)
    }

    async fn set_state(&self, stage: InstanceInstallStage, pending_pack: Option<PendingPack>) {
        let mut instance = self.storage.instance();
        instance.install_stage = stage;
        instance.pending_pack = pending_pack;
        self.storage.upsert(&instance).await.unwrap();
    }

    fn full_path(&self, path: &str) -> std::path::PathBuf {
        self.location_info
            .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
            .join(path)
    }

    fn read(&self, path: &str) -> Option<String> {
        std::fs::read_to_string(self.full_path(path)).ok()
    }

    fn write(&self, path: &str, body: &str) {
        let full = self.full_path(path);
        std::fs::create_dir_all(full.parent().unwrap()).unwrap();
        std::fs::write(full, body).unwrap();
    }

    /// Put the file `name` of the pack at `path`, recorded as installed by `installed_by`.
    async fn put(&self, name: &str, path: &str, installed_by: Option<PlanOrigin>) {
        self.write(path, &url(name));

        self.pack_storage
            .update_pack_file(
                &InstanceId::try_from(INSTANCE_ID).unwrap(),
                &ContentPath::parse(path).unwrap(),
                &PackFile {
                    installed_by,
                    ..PackFile::from_hash(name.into(), sha1_hash(&url(name)))
                },
            )
            .await
            .unwrap();
    }

    /// `v1` as the executor installs it: every file recorded as the pack's.
    async fn put_v1(&self, installed_by: Option<PlanOrigin>) {
        self.put("a.jar", "mods/a.jar", installed_by.clone()).await;
        self.put("b.jar", "mods/b.jar", installed_by).await;
    }

    async fn update(&self) -> Result<usize, InstanceError> {
        self.update_to(None).await
    }

    /// Returns how many files the update left the user a choice in.
    async fn update_to(&self, version: Option<&str>) -> Result<usize, InstanceError> {
        self.use_case
            .execute(
                InstanceId::try_from(INSTANCE_ID).unwrap(),
                version.map(|id| ContentVersionId::try_from(id).unwrap()),
                Some(choice()),
            )
            .await
    }

    async fn check(&self) -> PackUpdate {
        self.check
            .execute(InstanceId::try_from(INSTANCE_ID).unwrap())
            .await
            .unwrap()
    }

    fn mods(&self) -> Vec<String> {
        let mut mods: Vec<String> = std::fs::read_dir(
            self.location_info
                .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
                .join("mods"),
        )
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
        mods.sort();
        mods
    }

    async fn owner_of(&self, path: &str) -> Option<PlanOrigin> {
        self.pack_storage
            .get_pack_files(&InstanceId::try_from(INSTANCE_ID).unwrap())
            .await
            .unwrap()[&ContentPath::parse(path).unwrap()]
            .installed_by
            .clone()
    }

    fn version_id(&self) -> String {
        self.storage.instance().pack_info.unwrap().version_id
    }
}

// ─── Updating through a plan ───────────────────────────────────

/// The core case: the update takes the version a check for updates finds from the installed
/// one, applies its plan, and the instance records that version.
#[tokio::test]
async fn should_update_the_pack_through_a_plan_and_record_its_version_when_a_new_version_exists() {
    let provider = Arc::new(PackProvider::v1_and_v2(None));
    let fixture = Fixture::new(Some(provider.clone())).await;
    fixture.put_v1(Some(origin())).await;

    fixture.update().await.unwrap();

    assert_eq!(
        *provider.asked_metadata.lock().unwrap(),
        [PackSource::Content {
            content_id: PACK_ID.try_into().unwrap(),
            version: None,
            installed_version: Some(ContentVersionId::try_from("v1").unwrap()),
        }]
    );
    assert_eq!(
        provider.asked_plans(),
        [ResolveInstallPlanParams {
            content_id: PACK_ID.try_into().unwrap(),
            version: Some(ContentVersionId::try_from("v2").unwrap()),
            installed_version: Some(ContentVersionId::try_from("v1").unwrap()),
            content_type: None,
            target: ResolveTarget::Existing {
                instance_id: InstanceId::try_from(INSTANCE_ID).unwrap(),
                game_version: GameVersion::from_static("1.21.1"),
                loader: Some(ModLoader::Fabric),
            },
        }]
    );
    assert_eq!(fixture.mods(), ["a2.jar", "b.jar"]);
    assert_eq!(fixture.version_id(), "v2");
    assert_eq!(
        fixture.storage.instance().install_stage,
        InstanceInstallStage::Installed
    );
    assert!(fixture.updater.updated.lock().unwrap().is_empty());
    assert!(fixture.install.alone.lock().unwrap().is_empty());
}

/// An update waits for whatever else is changing the instance's content, and keeps the instance
/// from being launched while it runs.
#[tokio::test]
async fn should_wait_for_the_instance_lock_when_another_plan_holds_it() {
    let provider = Arc::new(PackProvider::v1_and_v2(None));
    let fixture = Fixture::new(Some(provider.clone())).await;
    fixture.put_v1(Some(origin())).await;
    let held = fixture
        .locks
        .lock(&InstanceId::try_from(INSTANCE_ID).unwrap())
        .await;

    let mut update = std::pin::pin!(fixture.update());
    assert!(futures::poll!(&mut update).is_pending());
    assert!(provider.asked_plans().is_empty());
    assert_eq!(
        fixture.storage.instance().install_stage,
        InstanceInstallStage::Installed
    );

    let released_at = Instant::now();
    drop(held);
    update.await.unwrap();
    assert_eq!(fixture.version_id(), "v2");
    // What the user answered during the wait, they answered to this update too.
    assert!(provider.asked_at.lock().unwrap().unwrap() < released_at);
    assert!(
        fixture
            .locks
            .try_lock(&InstanceId::try_from(INSTANCE_ID).unwrap())
            .is_ok()
    );
}

/// An update waits out the launch holding the instance, and leaves the game it started alone.
#[tokio::test]
async fn should_refuse_an_update_when_the_launch_it_waited_for_started_the_game() {
    let provider = Arc::new(PackProvider::v1_and_v2(None));
    let fixture = Fixture::new(Some(provider.clone())).await;
    fixture.put_v1(Some(origin())).await;
    let launch = fixture
        .locks
        .lock(&InstanceId::try_from(INSTANCE_ID).unwrap())
        .await;
    let process_id = Uuid::new_v4();

    let (result, ()) = tokio::join!(fixture.update(), async {
        *fixture.games.0.lock().unwrap() = Some(process_id);
        drop(launch);
    });

    assert!(matches!(
        result,
        Err(InstanceError::InstanceAlreadyRunning { process_id: p, .. }) if p == process_id
    ));
    assert!(provider.asked_plans().is_empty());
    assert_eq!(
        fixture.storage.instance().install_stage,
        InstanceInstallStage::Installed
    );
    assert_eq!(fixture.version_id(), "v1");
}

/// A version on another game moves the instance to it; installing the game keeps the instance
/// unlaunchable, and the update makes it `Installed` once its files are in.
#[tokio::test]
async fn should_end_installed_when_the_instance_moved_to_the_game_of_the_new_version() {
    let provider = Arc::new(PackProvider::v1_and_v2(Some(neoforge_1_21_4())));
    let fixture = Fixture::new(Some(provider)).await;
    fixture.put_v1(Some(origin())).await;

    fixture.update().await.unwrap();

    let instance = fixture.storage.instance();
    assert_eq!(instance.game_version, "1.21.4");
    assert_eq!(instance.loader, ModLoader::NeoForge);
    assert_eq!(
        *fixture.install.stages.lock().unwrap(),
        [InstanceInstallStage::PackInstalling]
    );
    assert_eq!(instance.install_stage, InstanceInstallStage::Installed);
    assert_eq!(fixture.version_id(), "v2");
}

/// A failed update leaves the instance in the stage it was in, on the version it records.
#[tokio::test]
async fn should_restore_the_stage_when_the_update_fails() {
    let mut provider = PackProvider::v1_and_v2(None);
    provider.versions.get_mut("v2").unwrap().files = vec![pack_file("fail.jar", "mods/f.jar")];
    let fixture = Fixture::new(Some(Arc::new(provider))).await;
    fixture.put_v1(Some(origin())).await;

    fixture.update().await.unwrap_err();

    assert_eq!(
        fixture.storage.instance().install_stage,
        InstanceInstallStage::Installed
    );
    assert_eq!(fixture.version_id(), "v1");
    assert_eq!(fixture.mods(), ["a.jar", "b.jar"]);
}

/// The network drops on one file of a version on another game: the instance keeps its game,
/// loader, stage, version, files and their records — nothing of the new version gets in.
#[tokio::test]
async fn should_keep_the_instance_as_it_was_when_a_file_of_a_game_change_fails() {
    let mut provider = PackProvider::v1_and_v2(Some(neoforge_1_21_4()));
    provider
        .versions
        .get_mut("v2")
        .unwrap()
        .files
        .push(pack_file("fail.jar", "mods/fail.jar"));
    let fixture = Fixture::new(Some(Arc::new(provider))).await;
    fixture.put_v1(Some(origin())).await;
    let records = || async {
        let records = fixture
            .pack_storage
            .get_pack_files(&InstanceId::try_from(INSTANCE_ID).unwrap())
            .await
            .unwrap();
        format!(
            "{:?}",
            records
                .into_iter()
                .collect::<std::collections::BTreeMap<_, _>>()
        )
    };
    let records_before = records().await;

    fixture.update().await.unwrap_err();

    let instance = fixture.storage.instance();
    assert_eq!(instance.game_version, "1.21.1");
    assert_eq!(instance.loader, ModLoader::Fabric);
    assert_eq!(instance.install_stage, InstanceInstallStage::Installed);
    assert!(fixture.install.stages.lock().unwrap().is_empty());
    assert_eq!(fixture.version_id(), "v1");
    assert_eq!(fixture.mods(), ["a.jar", "b.jar"]);
    assert_eq!(records().await, records_before);
}

/// Without `resolve_pack_metadata` the plan picks the version itself; the instance cannot tell
/// which, and keeps the one it records.
#[tokio::test]
async fn should_keep_the_recorded_version_when_the_provider_does_not_name_it() {
    let mut provider = PackProvider::v1_and_v2(None);
    provider.describes = false;
    let provider = Arc::new(provider);
    let fixture = Fixture::new(Some(provider.clone())).await;
    fixture.put_v1(Some(origin())).await;

    fixture.update().await.unwrap();

    assert_eq!(provider.asked_plans()[0].version, None);
    assert_eq!(fixture.mods(), ["a2.jar", "b.jar"]);
    assert_eq!(fixture.version_id(), "v1");
}

// ─── Checking before an update ─────────────────────────────────

#[tokio::test]
async fn should_name_the_other_version_without_changing_anything_when_checking() {
    let provider = Arc::new(PackProvider::v1_and_v2(None));
    let fixture = Fixture::new(Some(provider.clone())).await;

    let found = fixture.check().await;

    assert_eq!(
        found,
        PackUpdate::Available {
            version_id: ContentVersionId::try_from("v2").unwrap(),
            version_name: None,
            game_version: GameVersion::from_static("1.21.1"),
            mod_loader: ModLoader::Fabric,
        }
    );
    assert!(provider.asked_plans().is_empty());
    assert_eq!(fixture.version_id(), "v1");
}

#[tokio::test]
async fn should_be_up_to_date_when_the_installed_version_is_the_one_an_update_takes() {
    let fixture = Fixture::new(Some(Arc::new(PackProvider::v1_and_v2(None)))).await;
    fixture.update().await.unwrap();

    assert_eq!(
        fixture.check().await,
        PackUpdate::UpToDate {
            version_id: ContentVersionId::try_from("v2").unwrap(),
        }
    );
}

#[tokio::test]
async fn should_not_know_the_update_when_no_provider_serves_the_pack() {
    let fixture = Fixture::new(None).await;

    assert_eq!(fixture.check().await, PackUpdate::Unknown);
}

#[tokio::test]
async fn should_not_know_the_update_when_the_provider_does_not_describe_packs() {
    let mut provider = PackProvider::v1_and_v2(None);
    provider.describes = false;
    let fixture = Fixture::new(Some(Arc::new(provider))).await;

    assert_eq!(fixture.check().await, PackUpdate::Unknown);
}

#[tokio::test]
async fn should_not_know_the_update_when_the_provider_gives_no_plans() {
    let mut provider = PackProvider::v1_and_v2(None);
    provider.plans = false;
    let fixture = Fixture::new(Some(Arc::new(provider))).await;

    assert_eq!(fixture.check().await, PackUpdate::Unknown);
}

/// The version the user confirmed is installed, even when the provider would pick another now.
#[tokio::test]
async fn should_install_the_asked_version_without_picking_one_again() {
    let provider = Arc::new(PackProvider::v1_and_v2(None));
    let fixture = Fixture::new(Some(provider.clone())).await;
    fixture.put_v1(Some(origin())).await;

    fixture.update_to(Some("v1")).await.unwrap();

    assert!(provider.asked_metadata.lock().unwrap().is_empty());
    assert_eq!(
        provider.asked_plans()[0].version,
        Some(ContentVersionId::try_from("v1").unwrap())
    );
    assert_eq!(fixture.mods(), ["a.jar", "b.jar"]);
    assert_eq!(fixture.version_id(), "v1");
}

// ─── An update cut short ───────────────────────────────────────

/// Nothing changes in the instance while the files download: it is as ready as before.
#[tokio::test]
async fn should_come_back_installed_when_the_update_was_cut_short_while_downloading() {
    let fixture = Fixture::new(Some(Arc::new(PackProvider::v1_and_v2(None)))).await;
    fixture.put_v1(Some(origin())).await;

    fixture.crash_update(CrashPoint::Download).await;

    assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
    assert_eq!(fixture.mods(), ["a.jar", "b.jar"]);
    assert_eq!(fixture.version_id(), "v1");
}

/// One that was not installed before the update is not told to be installed by it.
#[tokio::test]
async fn should_not_come_back_installed_when_the_instance_was_not_before_the_update() {
    let fixture = Fixture::new(Some(Arc::new(PackProvider::v1_and_v2(None)))).await;
    fixture.put_v1(Some(origin())).await;
    fixture
        .set_state(InstanceInstallStage::NotInstalled, None)
        .await;

    fixture.crash_update(CrashPoint::Download).await;

    assert_eq!(
        fixture.state(),
        (InstanceInstallStage::NotInstalled, pending("v1"))
    );
}

#[tokio::test]
async fn should_keep_the_new_version_pending_when_the_update_was_cut_short_in_its_game() {
    let provider = PackProvider::v1_and_v2(Some(neoforge_1_21_4()));
    let fixture = Fixture::new(Some(Arc::new(provider))).await;
    fixture.put_v1(Some(origin())).await;

    fixture.crash_update(CrashPoint::Game).await;

    assert_eq!(
        fixture.state(),
        (InstanceInstallStage::NotInstalled, pending("v2"))
    );
    assert_eq!(fixture.version_id(), "v1");
}

/// Whichever version comes next, nothing of the one cut short is left next to it, even when the
/// user went on without the rest of the pack.
#[tokio::test]
async fn should_leave_no_file_of_the_version_cut_short_when_the_pack_is_updated_next() {
    for (next, mods) in [
        ("v1", ["a.jar", "b.jar"]),
        ("v2", ["a2.jar", "b.jar"]),
        ("v3", ["a3.jar", "b.jar"]),
    ] {
        for game_only in [false, true] {
            let provider = PackProvider::v1_and_v2(None).with_v3();
            let fixture = Fixture::new(Some(Arc::new(provider))).await;
            fixture.put_v1(Some(origin())).await;

            fixture
                .crash_update(CrashPoint::Written("mods/a2.jar"))
                .await;
            assert_eq!(
                fixture.state(),
                (InstanceInstallStage::NotInstalled, pending("v2"))
            );
            assert_eq!(fixture.mods(), ["a.jar", "a2.jar", "b.jar"]);

            if game_only {
                fixture
                    .set_state(InstanceInstallStage::Installed, None)
                    .await;
            }
            fixture.update_to(Some(next)).await.unwrap();

            assert_eq!(fixture.mods(), mods, "{next}, game only: {game_only}");
            assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
            assert_eq!(fixture.version_id(), next);
        }
    }
}

/// A mod the pack ships as an override is the pack's from before it is written, too.
#[tokio::test]
async fn should_leave_no_override_of_the_version_cut_short_when_the_pack_is_updated_next() {
    let shipped = TempDir::new().unwrap();
    let dir = shipped.path().join("overrides");
    std::fs::create_dir_all(dir.join("mods")).unwrap();
    std::fs::write(dir.join("mods/shipped.jar"), "shipped").unwrap();
    let mut provider = PackProvider::v1_and_v2(None).with_v3();
    provider.versions.get_mut("v2").unwrap().overrides = vec![OverrideSource::new(
        OverrideLocation::Directory {
            path: AnchoredPath::at_parent(&dir),
        },
        FileSide::Both,
    )];
    let fixture = Fixture::new(Some(Arc::new(provider))).await;
    fixture.put_v1(Some(origin())).await;

    fixture
        .crash_update(CrashPoint::Written("mods/shipped.jar"))
        .await;
    assert_eq!(fixture.mods(), ["a.jar", "a2.jar", "b.jar", "shipped.jar"]);
    fixture.update_to(Some("v3")).await.unwrap();

    assert_eq!(fixture.mods(), ["a3.jar", "b.jar"]);
}

/// Put back as it was, the instance has nothing pending; what was pending before stays so.
#[tokio::test]
async fn should_restore_what_was_pending_when_a_file_cannot_be_written() {
    for (stage, before) in [
        (InstanceInstallStage::Installed, None),
        (InstanceInstallStage::NotInstalled, None),
        (InstanceInstallStage::NotInstalled, pending("v1")),
    ] {
        let fixture = Fixture::new(Some(Arc::new(PackProvider::v1_and_v2(None)))).await;
        fixture.put_v1(Some(origin())).await;
        fixture.set_state(stage, before.clone()).await;
        *fixture.files.hook.broken.lock().unwrap() = Some("mods/a2.jar");

        fixture.update_to(Some("v2")).await.unwrap_err();

        assert_eq!(fixture.state(), (stage, before));
        assert_eq!(fixture.mods(), ["a.jar", "b.jar"]);
    }
}

/// The old game is still installed, so putting it back leaves an instance that runs as before.
#[tokio::test]
async fn should_put_the_old_game_back_when_the_new_one_cannot_be_installed() {
    let provider = PackProvider::v1_and_v2(Some(neoforge_1_21_4()));
    let fixture = Fixture::new(Some(Arc::new(provider))).await;
    fixture.put_v1(Some(origin())).await;
    let before = fixture.storage.instance();
    *fixture.install.fails_with_refused_changes.lock().unwrap() = Some(0);

    fixture.update().await.unwrap_err();

    let instance = fixture.storage.instance();
    assert_eq!(instance.game_version, before.game_version);
    assert_eq!(instance.loader, before.loader);
    assert_eq!(instance.loader_version, before.loader_version);
    assert_eq!(instance.modified, before.modified);
    assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
    assert_eq!(fixture.mods(), ["a.jar", "b.jar"]);
}

/// The new game with the files of the old one is not ready to be launched.
#[tokio::test]
async fn should_keep_the_pack_pending_when_the_old_game_cannot_be_put_back() {
    let provider = PackProvider::v1_and_v2(Some(neoforge_1_21_4()));
    let fixture = Fixture::new(Some(Arc::new(provider))).await;
    fixture.put_v1(Some(origin())).await;
    *fixture.install.fails_with_refused_changes.lock().unwrap() = Some(1);

    fixture.update().await.unwrap_err();

    assert_eq!(fixture.storage.instance().game_version, "1.21.4");
    assert_eq!(
        fixture.state(),
        (InstanceInstallStage::NotInstalled, pending("v2"))
    );
}

/// An instance whose files could not be put back is not ready, and the pack mends it.
#[tokio::test]
async fn should_keep_the_pack_pending_when_the_instance_cannot_be_put_back() {
    for (stage, before) in [
        (InstanceInstallStage::Installed, None),
        (InstanceInstallStage::NotInstalled, None),
        (InstanceInstallStage::NotInstalled, pending("v1")),
    ] {
        let mut provider = PackProvider::v1_and_v2(None);
        provider.versions.get_mut("v2").unwrap().files = vec![
            pack_file("new-a.jar", "mods/a.jar"),
            pack_file("c.jar", "mods/c.jar"),
        ];
        let fixture = Fixture::new(Some(Arc::new(provider))).await;
        fixture.put_v1(Some(origin())).await;
        fixture.set_state(stage, before.clone()).await;
        *fixture.files.hook.broken.lock().unwrap() = Some("mods/c.jar");

        fixture.update_to(Some("v2")).await.unwrap_err();

        assert_eq!(
            fixture.state(),
            (InstanceInstallStage::NotInstalled, pending("v2")),
            "{stage:?}, pending before: {before:?}"
        );
    }
}

/// The install of the game takes no lock, and would settle the stage of the update.
#[tokio::test]
async fn should_refuse_an_update_when_the_instance_is_being_installed() {
    for stage in [
        InstanceInstallStage::Installing,
        InstanceInstallStage::PackInstalling,
    ] {
        let provider = Arc::new(PackProvider::v1_and_v2(None));
        let fixture = Fixture::new(Some(provider.clone())).await;
        fixture.set_state(stage, pending("v1")).await;

        let result = fixture.update().await;

        assert!(
            matches!(result, Err(InstanceError::InstanceStillInstalling { .. })),
            "{result:?}"
        );
        assert_eq!(fixture.state(), (stage, pending("v1")));
        assert!(provider.asked_plans().is_empty());
    }
}

// ─── Going on with a pack that was not delivered ───────────────

/// The version cut short is gone on with, though a newer one is out. The game comes after the
/// pack: nothing tells that it is there. The instance is not seen as not installed in between.
#[tokio::test]
async fn should_deliver_the_pending_version_and_the_game_when_no_version_is_asked() {
    let provider = Arc::new(PackProvider::v1_and_v2(None));
    let fixture = Fixture::new(Some(provider.clone())).await;
    fixture
        .set_state(InstanceInstallStage::NotInstalled, pending("v1"))
        .await;

    fixture.update().await.unwrap();

    assert!(provider.asked_metadata.lock().unwrap().is_empty());
    assert_eq!(fixture.mods(), ["a.jar", "b.jar"]);
    assert_eq!(fixture.version_id(), "v1");
    assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
    assert_eq!(
        *fixture.install.alone.lock().unwrap(),
        [(InstanceInstallStage::Installing, None)]
    );
}

#[tokio::test]
async fn should_deliver_the_newest_version_when_the_pending_one_is_not_known() {
    let fixture = Fixture::new(Some(Arc::new(PackProvider::v1_and_v2(None)))).await;
    fixture
        .set_state(
            InstanceInstallStage::NotInstalled,
            Some(PendingPack { version: None }),
        )
        .await;

    fixture.update().await.unwrap();

    assert_eq!(fixture.mods(), ["a2.jar", "b.jar"]);
    assert_eq!(fixture.version_id(), "v2");
    assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
}

/// The pack is in, only the game is missing: what installs it next does not need the pack.
#[tokio::test]
async fn should_keep_the_delivered_pack_when_the_install_of_the_game_after_it_is_called_off() {
    let fixture = Fixture::new(Some(Arc::new(PackProvider::v1_and_v2(None)))).await;
    fixture.put_v1(Some(origin())).await;
    fixture
        .set_state(InstanceInstallStage::NotInstalled, pending("v2"))
        .await;
    fixture
        .install
        .alone_is_called_off
        .store(true, Ordering::SeqCst);

    let result = fixture.update().await;

    assert!(
        matches!(result, Err(InstanceError::Cancelled)),
        "{result:?}"
    );
    assert_eq!(fixture.state(), (InstanceInstallStage::NotInstalled, None));
    assert_eq!(fixture.mods(), ["a2.jar", "b.jar"]);
    assert_eq!(fixture.version_id(), "v2");
}

/// The way out is left to the user: another version, or the game without the rest of the pack.
#[tokio::test]
async fn should_keep_the_pack_pending_when_its_version_is_gone() {
    let fixture = Fixture::new(Some(Arc::new(PackProvider::v1_and_v2(None)))).await;
    fixture
        .set_state(InstanceInstallStage::NotInstalled, pending("v9"))
        .await;

    fixture.update().await.unwrap_err();

    assert_eq!(
        fixture.state(),
        (InstanceInstallStage::NotInstalled, pending("v9"))
    );
    assert!(fixture.install.alone.lock().unwrap().is_empty());
}

/// Cut short again wherever it was, the delivery is gone on with to the end.
#[tokio::test]
async fn should_end_installed_when_the_delivery_was_cut_short_twice() {
    for (point, left) in [
        (CrashPoint::Download, pending("v2")),
        (CrashPoint::Game, pending("v2")),
        (CrashPoint::Written("mods/a2.jar"), pending("v2")),
        (CrashPoint::GameAfterPack, None),
    ] {
        let provider = PackProvider::v1_and_v2(Some(neoforge_1_21_4()));
        let fixture = Fixture::new(Some(Arc::new(provider))).await;
        fixture.put_v1(Some(origin())).await;
        fixture
            .set_state(InstanceInstallStage::NotInstalled, pending("v2"))
            .await;

        fixture.crash_update(point).await;
        assert_eq!(
            fixture.state(),
            (InstanceInstallStage::NotInstalled, left),
            "{point:?}"
        );
        fixture.update().await.unwrap();

        assert_eq!(
            fixture.state(),
            (InstanceInstallStage::Installed, None),
            "{point:?}"
        );
        assert_eq!(fixture.mods(), ["a2.jar", "b.jar"], "{point:?}");
        assert_eq!(fixture.version_id(), "v2", "{point:?}");
        assert_eq!(fixture.storage.instance().game_version, "1.21.4");
    }
}

// ─── Files the user may edit ───────────────────────────────────

/// A pack with a mod of its own per version, the config `config/a.toml` and a world of two files,
/// their bodies the version. They are written in this order.
fn configured_pack(shipped: &TempDir) -> PackProvider {
    let mut provider = PackProvider::v1_and_v2(None).with_v3();
    for (id, version) in &mut provider.versions {
        let dir = shipped.path().join(id);
        std::fs::create_dir_all(dir.join("config")).unwrap();
        std::fs::write(dir.join("config/a.toml"), id).unwrap();
        std::fs::create_dir_all(dir.join("saves/World")).unwrap();
        std::fs::write(dir.join("saves/World/icon.png"), id).unwrap();
        std::fs::write(dir.join("saves/World/level.dat"), id).unwrap();
        version.overrides = vec![OverrideSource::new(
            OverrideLocation::Directory {
                path: AnchoredPath::at_parent(&dir),
            },
            FileSide::Both,
        )];
    }
    provider
}

const CONFIG: &str = "config/a.toml";
const CONFIG_COPY_OF_MINE: &str = ".metadata/pack-copies/mine/config/a.toml";
const CONFIG_COPY_OF_PACK: &str = ".metadata/pack-copies/pack/config/a.toml";

/// Cut short twice, on the way to different versions, the config of either is still the pack's.
#[tokio::test]
async fn should_update_an_untouched_file_when_two_deliveries_were_cut_short() {
    let shipped = TempDir::new().unwrap();
    let fixture = Fixture::new(Some(Arc::new(configured_pack(&shipped)))).await;
    fixture.update_to(Some("v1")).await.unwrap();

    fixture.crash_update(CrashPoint::Written(CONFIG)).await;
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("v2"));
    fixture
        .crash_update_to(Some("v3"), CrashPoint::Written("mods/a3.jar"))
        .await;
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("v2"));
    fixture.update_to(Some("v3")).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("v3"));
    assert_eq!(fixture.read(CONFIG_COPY_OF_MINE), None);
    assert_eq!(fixture.read(CONFIG_COPY_OF_PACK), None);
}

/// A world half put in is gone on with; one that is in is the user's from then on.
#[tokio::test]
async fn should_finish_a_world_when_the_delivery_was_cut_short_in_it() {
    let shipped = TempDir::new().unwrap();
    let fixture = Fixture::new(Some(Arc::new(configured_pack(&shipped)))).await;

    fixture
        .crash_update(CrashPoint::Written("saves/World/icon.png"))
        .await;
    assert_eq!(fixture.read("saves/World/level.dat"), None);
    fixture.update_to(Some("v2")).await.unwrap();
    assert_eq!(fixture.read("saves/World/level.dat").as_deref(), Some("v2"));

    fixture.update_to(Some("v3")).await.unwrap();
    assert_eq!(fixture.read("saves/World/level.dat").as_deref(), Some("v2"));
}

/// The user installed only the game instead of the rest of the pack, and played the world the
/// delivery had got to: neither the next update nor going on with that one, cut short in its
/// turn, takes the world for an unfinished one.
#[tokio::test]
async fn should_leave_a_world_alone_when_the_user_did_without_the_rest_of_the_pack() {
    let shipped = TempDir::new().unwrap();
    let fixture = Fixture::new(Some(Arc::new(configured_pack(&shipped)))).await;
    fixture
        .crash_update(CrashPoint::Written("saves/World/level.dat"))
        .await;
    fixture
        .set_state(InstanceInstallStage::Installed, None)
        .await;
    fixture.write("saves/World/level.dat", "played");

    fixture
        .crash_update_to(Some("v3"), CrashPoint::Written(CONFIG))
        .await;
    fixture.update_to(Some("v3")).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("v3"));
    assert_eq!(
        fixture.read("saves/World/level.dat").as_deref(),
        Some("played")
    );
}

/// Half put in, then given up for a version without it, a world is the user's as well.
#[tokio::test]
async fn should_leave_a_world_alone_when_a_version_without_it_went_in_since() {
    let shipped = TempDir::new().unwrap();
    let provider = configured_pack(&shipped);
    std::fs::remove_dir_all(shipped.path().join("v3/saves")).unwrap();
    let fixture = Fixture::new(Some(Arc::new(provider))).await;
    fixture
        .crash_update(CrashPoint::Written("saves/World/icon.png"))
        .await;
    fixture.update_to(Some("v3")).await.unwrap();
    fixture.write("saves/World/level.dat", "played");

    fixture.update_to(Some("v2")).await.unwrap();

    assert_eq!(
        fixture.read("saves/World/level.dat").as_deref(),
        Some("played")
    );
}

/// That the pack's file was on its way does not make the old one, never remembered, the user's.
#[tokio::test]
async fn should_replace_a_file_not_known_when_the_delivery_was_cut_short_before_it() {
    let shipped = TempDir::new().unwrap();
    let fixture = Fixture::new(Some(Arc::new(configured_pack(&shipped)))).await;
    fixture.write(CONFIG, "old");

    fixture
        .crash_update(CrashPoint::Written("mods/a2.jar"))
        .await;
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("old"));
    fixture.update_to(Some("v2")).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("v2"));
    assert_eq!(fixture.read(CONFIG_COPY_OF_MINE).as_deref(), Some("old"));
}

/// A replaced file is under its own name from the start, and gone on with the copy stays.
#[tokio::test]
async fn should_keep_the_copy_of_a_replaced_file_when_the_delivery_was_cut_short_after_it() {
    let shipped = TempDir::new().unwrap();
    let fixture = Fixture::new(Some(Arc::new(configured_pack(&shipped)))).await;
    fixture.write(CONFIG, "old");

    fixture.crash_update(CrashPoint::Written(CONFIG)).await;
    assert_eq!(fixture.read(CONFIG_COPY_OF_MINE).as_deref(), Some("old"));
    fixture.update_to(Some("v2")).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("v2"));
    assert_eq!(fixture.read(CONFIG_COPY_OF_MINE).as_deref(), Some("old"));
}

/// The user's file that could not be put back stays where it is: the older copy that was there
/// does not take its place.
#[tokio::test]
async fn should_not_write_an_older_copy_over_a_file_when_it_cannot_be_put_back() {
    let shipped = TempDir::new().unwrap();
    let fixture = Fixture::new(Some(Arc::new(configured_pack(&shipped)))).await;
    fixture.write(CONFIG, "mine");
    fixture.write(CONFIG_COPY_OF_MINE, "older");
    *fixture.files.hook.broken.lock().unwrap() = Some(CONFIG);

    fixture.update_to(Some("v2")).await.unwrap_err();

    assert_eq!(fixture.read(CONFIG), None);
    assert_eq!(fixture.read(CONFIG_COPY_OF_MINE).as_deref(), Some("mine"));
}

/// The user is told of the files of this very update, not of the copies the ones before it left.
#[tokio::test]
async fn should_count_only_the_files_it_kept_a_copy_of_when_updating() {
    let shipped = TempDir::new().unwrap();
    let fixture = Fixture::new(Some(Arc::new(configured_pack(&shipped)))).await;
    fixture.write(CONFIG, "old");

    assert_eq!(fixture.update_to(Some("v1")).await.unwrap(), 1);
    assert_eq!(fixture.update_to(Some("v2")).await.unwrap(), 0);
    assert_eq!(fixture.read(CONFIG_COPY_OF_MINE).as_deref(), Some("old"));

    fixture.write(CONFIG, "edited");
    assert_eq!(fixture.update_to(Some("v3")).await.unwrap(), 1);
}

/// The file was replaced before the launcher was killed: the run that goes on finds the pack's in
/// its place, and still has to tell of it.
#[tokio::test]
async fn should_count_the_files_kept_before_the_delivery_was_cut_short_when_it_is_gone_on_with() {
    let shipped = TempDir::new().unwrap();
    let fixture = Fixture::new(Some(Arc::new(configured_pack(&shipped)))).await;
    fixture.write(CONFIG, "old");
    fixture.crash_update(CrashPoint::Written(CONFIG)).await;

    assert_eq!(fixture.update().await.unwrap(), 1);
}

/// What a plan remembered says nothing of the files once the plugin wrote them, and the pack's
/// copies are of the version before. The user's is still theirs.
#[tokio::test]
async fn should_forget_the_delivered_files_when_the_plugin_updates_the_pack() {
    let fixture = Fixture::new(None).await;
    fixture.write(CONFIG_COPY_OF_MINE, "mine");
    fixture.write(CONFIG_COPY_OF_PACK, "v1");
    let instance_id = InstanceId::try_from(INSTANCE_ID).unwrap();
    fixture
        .delivered_files
        .finish_delivery(
            &instance_id,
            &[PackFileDelivery {
                path_key: CONFIG.to_owned(),
                sha1: sha1_hash("v1"),
                base: None,
            }],
            &DroppedPackFiles::default(),
        )
        .await
        .unwrap();

    fixture.update().await.unwrap();

    let known = fixture
        .delivered_files
        .known_files(&instance_id)
        .await
        .unwrap();
    assert!(known.is_empty(), "{known:?}");
    assert_eq!(fixture.read(CONFIG_COPY_OF_PACK), None);
    assert_eq!(fixture.read(CONFIG_COPY_OF_MINE).as_deref(), Some("mine"));
}

/// The version they are of is still the installed one.
#[tokio::test]
async fn should_keep_the_copies_of_the_pack_when_the_updater_fails() {
    let fixture = Fixture::new(None).await;
    fixture.write(CONFIG_COPY_OF_PACK, "v1");
    fixture.updater.fails.store(true, Ordering::SeqCst);

    fixture.update().await.unwrap_err();

    assert_eq!(fixture.read(CONFIG_COPY_OF_PACK).as_deref(), Some("v1"));
}

// ─── A pack installed before owners were recorded ──────────────

/// Records without an owner are not the pack's: the file the new plan drops and the user's own
/// file stay, and the installed version's plan is not asked for.
#[tokio::test]
async fn should_leave_ownerless_files_alone_when_updating() {
    let provider = Arc::new(PackProvider::v1_and_v2(None));
    let fixture = Fixture::new(Some(provider.clone())).await;
    fixture.put_v1(None).await;
    fixture.put("user.jar", "mods/user.jar", None).await;

    fixture.update().await.unwrap();

    assert_eq!(fixture.mods(), ["a.jar", "a2.jar", "b.jar", "user.jar"]);
    assert_eq!(fixture.owner_of("mods/a.jar").await, None);
    assert_eq!(fixture.owner_of("mods/user.jar").await, None);
    assert_eq!(
        provider
            .asked_plans()
            .iter()
            .map(|params| params.version.clone())
            .collect::<Vec<_>>(),
        [Some(ContentVersionId::try_from("v2").unwrap())]
    );
}

// ─── A plugin that deploys its packs itself ────────────────────

#[tokio::test]
async fn should_update_through_the_updater_when_the_provider_has_no_plans() {
    let mut provider = PackProvider::v1_and_v2(None);
    provider.plans = false;
    let fixture = Fixture::new(Some(Arc::new(provider))).await;

    fixture.update().await.unwrap();

    assert_eq!(*fixture.updater.updated.lock().unwrap(), [INSTANCE_ID]);
    assert_eq!(
        fixture.storage.instance().install_stage,
        InstanceInstallStage::Installed
    );
    assert_eq!(fixture.version_id(), "v1");
}

/// The plugin says neither what it brings nor when it begins to change files.
#[tokio::test]
async fn should_keep_the_pack_pending_when_the_updater_was_cut_short() {
    let fixture = Fixture::new(None).await;

    fixture.crash_update(CrashPoint::Updater).await;

    assert_eq!(
        fixture.state(),
        (
            InstanceInstallStage::NotInstalled,
            Some(PendingPack { version: None })
        )
    );
}

#[tokio::test]
async fn should_install_the_game_after_the_updater_when_the_instance_was_not_installed() {
    let fixture = Fixture::new(None).await;
    fixture
        .set_state(
            InstanceInstallStage::NotInstalled,
            Some(PendingPack { version: None }),
        )
        .await;

    fixture.update().await.unwrap();

    assert_eq!(*fixture.updater.updated.lock().unwrap(), [INSTANCE_ID]);
    assert_eq!(
        *fixture.install.alone.lock().unwrap(),
        [(InstanceInstallStage::Installing, None)]
    );
    assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
}

/// Without a restart of the launcher in between.
#[tokio::test]
async fn should_deliver_the_whole_pack_when_its_import_failed_before() {
    let fixture = Fixture::new(None).await;
    fixture
        .set_state(InstanceInstallStage::PackInstalling, pending("v1"))
        .await;
    import_by(PLUGIN, fixture.storage.clone(), &[INSTANCE_ID], true)
        .await
        .unwrap_err();

    fixture.update().await.unwrap();

    assert_eq!(*fixture.updater.updated.lock().unwrap(), [INSTANCE_ID]);
    assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
}

#[tokio::test]
async fn should_restore_the_state_when_the_updater_fails() {
    for (stage, before) in [
        (InstanceInstallStage::Installed, None),
        (InstanceInstallStage::NotInstalled, pending("v1")),
    ] {
        let fixture = Fixture::new(None).await;
        fixture.set_state(stage, before.clone()).await;
        fixture.updater.fails.store(true, Ordering::SeqCst);

        fixture.update().await.unwrap_err();

        assert_eq!(fixture.state(), (stage, before));
    }
}

/// A pack only an updater serves, and one whose provider hands it over to the updater.
async fn updater_fixtures() -> [Fixture; 2] {
    let mut provider = PackProvider::v1_and_v2(None);
    provider.plans = false;
    [
        Fixture::new(None).await,
        Fixture::new(Some(Arc::new(provider))).await,
    ]
}

fn report_of(game: InstanceGame) -> PackReport {
    PackReport {
        version_id: Some("v2".to_owned()),
        game: Some(game),
        ..PackReport::default()
    }
}

#[tokio::test]
async fn should_give_the_updater_the_choice_of_the_user_when_it_updates_the_pack() {
    for fixture in updater_fixtures().await {
        fixture.update().await.unwrap();

        assert_eq!(*fixture.updater.chosen.lock().unwrap(), Some(choice()));
    }
}

#[tokio::test]
async fn should_list_the_optional_files_by_the_updater_when_the_pack_has_one() {
    let fixture = Fixture::new(None).await;

    let files = fixture.optional_files(fixture.updaters.clone()).await;

    assert_eq!(files.unwrap(), optional_files());
}

#[tokio::test]
async fn should_list_no_optional_files_when_the_pack_is_installed_by_a_plan() {
    let planned = Fixture::new(Some(Arc::new(PackProvider::v1_and_v2(None)))).await;
    let orphan = Fixture::new(None).await;
    let no_updaters = Arc::new(MemoryCapabilityRegistry::<Arc<dyn Updater>>::default());

    assert_eq!(
        planned.optional_files(no_updaters.clone()).await.unwrap(),
        OptionalPackFiles::default()
    );
    assert!(matches!(
        orphan.optional_files(no_updaters).await,
        Err(InstanceError::UpdaterNotFound { modpack_id }) if modpack_id == PACK_ID
    ));
}

#[tokio::test]
async fn should_move_the_instance_to_the_game_the_updater_tells_when_it_is_another() {
    for fixture in updater_fixtures().await {
        let before = InstanceGame::of(&fixture.storage.instance());
        *fixture.updater.report.lock().unwrap() = report_of(neoforge_1_21_4());

        fixture.update().await.unwrap();

        assert_eq!(*fixture.updater.told.lock().unwrap(), [before]);
        let instance = fixture.storage.instance();
        assert!(neoforge_1_21_4().is_run_by(&instance), "{instance:?}");
        assert_eq!(
            *fixture.install.stages.lock().unwrap(),
            [InstanceInstallStage::PackInstalling]
        );
        assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
        assert_eq!(fixture.version_id(), "v2");
    }
}

#[tokio::test]
async fn should_install_no_game_when_the_updater_tells_the_one_the_instance_has() {
    for fixture in updater_fixtures().await {
        let before = InstanceGame::of(&fixture.storage.instance());
        *fixture.updater.report.lock().unwrap() = report_of(before);

        fixture.update().await.unwrap();

        assert!(fixture.install.stages.lock().unwrap().is_empty());
        assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
        assert_eq!(fixture.version_id(), "v2");
    }
}

/// The source of loader versions is away, and any version of the loader will do.
#[tokio::test]
async fn should_keep_the_loader_version_when_the_one_the_updater_tells_cannot_be_looked_up() {
    for fixture in updater_fixtures().await {
        let mut instance = fixture.storage.instance();
        instance.loader = ModLoader::Fabric;
        instance.loader_version = Some(LoaderVersionPreference::Exact(
            LoaderVersionId::from_static("0.16.9"),
        ));
        fixture.storage.upsert(&instance).await.unwrap();
        fixture
            .loader_versions
            .unreachable
            .store(true, Ordering::SeqCst);
        *fixture.updater.report.lock().unwrap() = report_of(InstanceGame {
            loader_version: Some(LoaderVersionPreference::Stable),
            ..InstanceGame::of(&instance)
        });

        fixture.update().await.unwrap();

        assert!(fixture.install.stages.lock().unwrap().is_empty());
        assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
        assert_eq!(
            fixture.storage.instance().loader_version,
            instance.loader_version
        );
        assert_eq!(fixture.version_id(), "v2");
    }
}

/// The mods are for the new game already: the update is to be gone on with.
#[tokio::test]
async fn should_keep_the_pack_pending_when_the_game_the_updater_tells_cannot_be_installed() {
    for fixture in updater_fixtures().await {
        *fixture.updater.report.lock().unwrap() = report_of(neoforge_1_21_4());
        *fixture.install.fails_with_refused_changes.lock().unwrap() = Some(0);

        fixture.update().await.unwrap_err();

        assert_eq!(
            fixture.state(),
            (
                InstanceInstallStage::NotInstalled,
                Some(PendingPack { version: None })
            )
        );
        assert_eq!(fixture.version_id(), "v1");

        *fixture.install.fails_with_refused_changes.lock().unwrap() = None;
        fixture.update().await.unwrap();

        assert_eq!(fixture.state(), (InstanceInstallStage::Installed, None));
        assert!(neoforge_1_21_4().is_run_by(&fixture.storage.instance()));
    }
}

#[tokio::test]
async fn should_keep_the_pack_pending_when_the_updater_fails_with_files_changed() {
    for fixture in updater_fixtures().await {
        fixture.updater.fails.store(true, Ordering::SeqCst);
        fixture.updater.changes_files.store(true, Ordering::SeqCst);

        fixture.update().await.unwrap_err();

        assert_eq!(
            fixture.state(),
            (
                InstanceInstallStage::NotInstalled,
                Some(PendingPack { version: None })
            )
        );
    }
}

#[tokio::test]
async fn should_update_through_the_updater_when_no_provider_serves_the_pack() {
    let fixture = Fixture::new(None).await;

    fixture.update().await.unwrap();

    assert_eq!(*fixture.updater.updated.lock().unwrap(), [INSTANCE_ID]);
}
