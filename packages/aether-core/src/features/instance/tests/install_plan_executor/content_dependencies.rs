//! A mod installed with what it needs: `InstallContentUseCase` over the real executor, against a
//! provider that answers from a catalog in memory.

use std::{
    collections::HashMap,
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicUsize, Ordering},
    },
    time::Duration,
};

use async_trait::async_trait;
use rstest::rstest;
use tokio::sync::mpsc;

use super::{
    cancel::{Bars, plan_end},
    common::*,
};
use crate::{
    features::{
        events::{
            ContentInstallEvent, Event, ProgressBarId, ProgressEventType, ProgressService,
            ProgressStatus, test_support::ChannelEmitter,
        },
        instance::{
            AtomicInstallParams, BaseContentParams, CapabilityMetadata,
            ContentCompatibilityCheckParams, ContentCompatibilityResult, ContentDependencies,
            ContentDependency, ContentDependencyStatus, ContentId, ContentIdentity,
            ContentInstallOutcome, ContentInstallParams, ContentInstallPreview, ContentItem,
            ContentPath, ContentProvider, ContentProviderCapabilityMetadata,
            ContentProviderRejection, ContentSearchParams, ContentSearchResult, ContentSource,
            ContentType, ContentVersion, ContentVersionDependency, ContentVersionDependencyType,
            ContentVersionId, ContentVersionStatus, ContentVersionType, CreateInstanceUseCasePort,
            CreateInstanceWithContentUseCase, CreateInstanceWithContentUseCasePort,
            CreatedInstance, FindContentDependentsUseCase, InstallContentUseCase, InstallFileEntry,
            InstallPlan, InstallPlanExecutor, InstallPlanExecutorPort, InstallReason,
            InstallTarget, Instance, InstanceError, InstanceId, InstanceLocks, InstanceName,
            ModpackInstallParams, NewInstance, NewInstanceContent, PackFile, PendingPack,
            PlanOrigin, PlatformId, PreviewContentInstallUseCase, ProviderId, PublishedFile,
            ResolveInstallPlanParams, ResolveTarget, ResolvedFile,
            app::PlanProgress,
            infra::FsContentFileService,
            tests::hooked_files::{HookedFiles, MoveInHook},
        },
        minecraft::{GameVersion, ModLoader},
    },
    shared::{
        capability::CapabilityRegistry,
        error::shared_source,
        hash::{FileHash, HashAlgorithm},
        limits::MAX_INSTALL_DEPENDENCIES,
        request_client::RequestError,
        web_url::HttpsUrl,
    },
};

// ─── The catalog ───────────────────────────────────────────────

/// A provider whose contents are put in by a test. It answers for those only: any other id is
/// not found, and so is any other version.
pub(super) struct Catalog {
    id: ProviderId,
    metadata: ContentProviderCapabilityMetadata,
    /// By the id and the version asked for.
    files: Mutex<HashMap<(String, Option<String>), InstallFileEntry>>,
    versions: Mutex<HashMap<String, ContentVersion>>,
    /// What the plan of an id fails with.
    failures: Mutex<HashMap<String, InstanceError>>,
    asked: Mutex<Vec<ResolveInstallPlanParams>>,
    /// Told when an answer that never comes is asked for: the plan of `hang`, or what the files are
    /// when `identify_hangs`.
    pub(super) hanging: tokio::sync::Notify,
    /// The files it knows, by their sha1.
    published: Mutex<HashMap<FileHash, PublishedFile>>,
    /// The hashes of each request to tell what files are.
    pub(super) identified: Mutex<Vec<Vec<FileHash>>>,
    /// What those requests fail with.
    pub(super) identify_failure: Mutex<Option<InstanceError>>,
    /// How many of those requests are answered before they fail.
    pub(super) identify_failure_after: AtomicUsize,
    pub(super) identify_hangs: AtomicBool,
    /// Done once while it answers such a request.
    pub(super) while_identifying: Mutex<Option<Box<dyn FnOnce() + Send>>>,
}

impl Catalog {
    pub(super) fn new(id: ProviderId, platform: Option<&str>) -> Arc<Self> {
        Arc::new(Self {
            metadata: ContentProviderCapabilityMetadata {
                base: CapabilityMetadata {
                    id: id.capability_id.clone(),
                    name: id.to_string(),
                    description: None,
                    icon: None,
                },
                platform: platform.map(|platform| PlatformId::try_from(platform).unwrap()),
            },
            id,
            files: Mutex::default(),
            versions: Mutex::default(),
            failures: Mutex::default(),
            asked: Mutex::default(),
            hanging: tokio::sync::Notify::new(),
            published: Mutex::default(),
            identified: Mutex::default(),
            identify_failure: Mutex::default(),
            identify_failure_after: AtomicUsize::new(0),
            identify_hangs: AtomicBool::new(false),
            while_identifying: Mutex::default(),
        })
    }

    /// The file with the bytes of `body` is `version` of `content_id`, for the loader of the
    /// instance.
    pub(super) fn publish(&self, body: &str, content_id: &str, version: &str) {
        self.publish_for(ModLoader::Fabric, body, content_id, version);
    }

    pub(super) fn publish_for(
        &self,
        loader: ModLoader,
        body: &str,
        content_id: &str,
        version: &str,
    ) {
        let file = PublishedFile {
            identity: ContentIdentity {
                platform: PlatformId::try_from("modrinth").unwrap(),
                content_id: content_id.try_into().unwrap(),
                version: version.try_into().unwrap(),
            },
            loaders: vec![loader],
            hashes: vec![sha1_hash(body)],
        };
        let mut published = self.published.lock().unwrap();
        published.insert(sha1_hash(body), file);
    }

    /// `file` is what the provider picks when asked for `content_id`.
    fn serve(&self, content_id: &str, file: InstallFileEntry) {
        self.serve_as(content_id, None, file);
    }

    /// `file` is the answer for `version` of `content_id`, named or installed.
    fn serve_as(&self, content_id: &str, version: Option<&str>, file: InstallFileEntry) {
        let key = (content_id.to_owned(), version.map(ToOwned::to_owned));
        self.files.lock().unwrap().insert(key, file);
    }

    /// `version` of `content_id`, for `game_version` and `loaders`, with its file.
    fn serve_version(
        &self,
        content_id: &str,
        version: &str,
        game_version: &'static str,
        loaders: &[ModLoader],
    ) {
        self.serve_as(
            content_id,
            Some(version),
            mod_file(content_id, version, vec![]),
        );
        self.versions.lock().unwrap().insert(
            version.to_owned(),
            ContentVersion {
                id: version.try_into().unwrap(),
                content_id: content_id.try_into().unwrap(),
                author_id: "author".to_owned(),
                name: version.to_owned(),
                version_number: version.to_owned(),
                changelog: None,
                dependencies: vec![],
                game_versions: vec![GameVersion::from_static(game_version)],
                version_type: ContentVersionType::Release,
                loaders: loaders.to_vec(),
                featured: false,
                status: ContentVersionStatus::Listed,
                requested_status: None,
                date_published: "2024-01-01T00:00:00Z".to_owned(),
                downloads: 0,
                files: vec![],
                web_url: None,
            },
        );
    }

    fn fail(&self, content_id: &str, err: InstanceError) {
        self.failures
            .lock()
            .unwrap()
            .insert(content_id.to_owned(), err);
    }

    /// The ids whose plans were asked for, sorted.
    fn asked(&self) -> Vec<String> {
        let asked = self.asked.lock().unwrap();
        let mut ids: Vec<_> = asked
            .iter()
            .map(|params| params.content_id.to_string())
            .collect();
        ids.sort();
        ids
    }
}

pub(super) fn status(status: u16) -> InstanceError {
    ContentProviderRejection::Request(shared_source(RequestError::Status {
        status,
        url: "https://api.example".to_owned(),
    }))
    .into()
}

/// An answer that cannot be read.
fn malformed() -> InstanceError {
    ContentProviderRejection::Request(shared_source(RequestError::from(
        serde_json::from_str::<u8>("{").unwrap_err(),
    )))
    .into()
}

#[async_trait]
impl ContentProvider for Catalog {
    fn metadata(&self) -> &ContentProviderCapabilityMetadata {
        &self.metadata
    }

    fn provider_id(&self) -> ProviderId {
        self.id.clone()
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

    async fn get_version(
        &self,
        version_id: &ContentVersionId,
    ) -> Result<ContentVersion, InstanceError> {
        if let Some(err) = self.failures.lock().unwrap().get(version_id.as_str()) {
            return Err(err.clone());
        }
        let versions = self.versions.lock().unwrap();
        versions
            .get(version_id.as_str())
            .cloned()
            .ok_or_else(|| status(404))
    }

    async fn resolve_file(
        &self,
        content_id: &ContentId,
        version: Option<&ContentVersionId>,
        _: &GameVersion,
        _: Option<&str>,
    ) -> Result<ResolvedFile, InstanceError> {
        let version = version.unwrap();
        Ok(ResolvedFile {
            version: version.clone(),
            url: HttpsUrl::parse(&url_of(content_id, version)).unwrap(),
            hash: None,
            file_name: "ignored.jar".to_owned(),
            size: None,
            name: None,
        })
    }

    async fn resolve_install_plan(
        &self,
        params: ResolveInstallPlanParams,
        _: crate::features::instance::app::DownloadReport<'_>,
    ) -> Result<InstallPlan, InstanceError> {
        let content_id = params.content_id.to_string();
        let key_of = |version: Option<&ContentVersionId>| {
            (content_id.clone(), version.map(ToString::to_string))
        };
        let named = key_of(params.version.as_ref());
        // A provider keeps to the channel of what is installed.
        let kept = key_of(params.installed_version.as_ref());
        let ResolveTarget::Existing { instance_id, .. } = &params.target else {
            panic!("a mod goes into an instance: {params:?}");
        };
        let target = InstallTarget::existing(instance_id.clone());
        self.asked.lock().unwrap().push(params);

        if content_id == "hang" {
            self.hanging.notify_one();
            std::future::pending::<()>().await;
        }
        if let Some(err) = self.failures.lock().unwrap().get(&content_id) {
            return Err(err.clone());
        }
        let files = self.files.lock().unwrap();
        let kept = files.get(&kept).filter(|_| named.1.is_none());
        let file = kept.or_else(|| files.get(&named)).cloned();
        let file = file.ok_or_else(|| InstanceError::ContentForGameVersionNotFound {
            game_version: "1.21.1".to_owned(),
        })?;

        Ok(InstallPlan {
            target,
            ..existing(vec![file])
        })
    }

    fn identifies_files(&self) -> bool {
        self.id == modrinth_id()
    }

    async fn identify_files(
        &self,
        sha1s: &[FileHash],
    ) -> Result<HashMap<FileHash, PublishedFile>, InstanceError> {
        assert!(self.identifies_files());
        let earlier = {
            let mut identified = self.identified.lock().unwrap();
            identified.push(sha1s.to_vec());
            identified.len() - 1
        };
        if self.identify_hangs.load(Ordering::SeqCst) {
            self.hanging.notify_one();
            std::future::pending::<()>().await;
        }
        if let Some(act) = self.while_identifying.lock().unwrap().take() {
            act();
        }
        if let Some(err) = self.identify_failure.lock().unwrap().clone()
            && earlier >= self.identify_failure_after.load(Ordering::SeqCst)
        {
            return Err(err);
        }
        let mut published = self.published.lock().unwrap().clone();
        published.retain(|sha1, _| sha1s.contains(sha1));
        Ok(published)
    }

    async fn check_compatibility(
        &self,
        _: &[Instance],
        _: &ContentCompatibilityCheckParams,
    ) -> Result<HashMap<InstanceId, ContentCompatibilityResult>, InstanceError> {
        unimplemented!()
    }
}

fn dependency(
    dependency_type: ContentVersionDependencyType,
    content_id: Option<&str>,
    version_id: Option<&str>,
) -> ContentVersionDependency {
    ContentVersionDependency {
        version_id: version_id.map(|id| id.try_into().unwrap()),
        content_id: content_id.map(|id| id.try_into().unwrap()),
        file_name: None,
        dependency_type,
    }
}

fn needs(content_id: &str) -> ContentVersionDependency {
    dependency(
        ContentVersionDependencyType::Required,
        Some(content_id),
        None,
    )
}

fn needs_version(content_id: &str, version_id: &str) -> ContentVersionDependency {
    dependency(
        ContentVersionDependencyType::Required,
        Some(content_id),
        Some(version_id),
    )
}

/// The file of `version` of a mod on Modrinth, at `mods/<id>-<version>.jar`.
fn mod_file(
    content_id: &str,
    version: &str,
    dependencies: Vec<ContentVersionDependency>,
) -> InstallFileEntry {
    InstallFileEntry {
        dependencies,
        ..identified(
            &url_of(content_id, version),
            &path_of(content_id, version),
            "modrinth",
            content_id,
            version,
        )
    }
}

fn url_of(content_id: &str, version: &str) -> String {
    format!("https://cdn.example/{content_id}-{version}.jar")
}

fn path_of(content_id: &str, version: &str) -> String {
    format!("mods/{content_id}-{version}.jar")
}

// ─── The install ───────────────────────────────────────────────

/// The real executor, noting the paths of every plan it is given, in their order.
struct NotingExecutor {
    inner: InstallPlanExecutor,
    planned: Mutex<Vec<Vec<String>>>,
}

#[async_trait]
impl InstallPlanExecutorPort for NotingExecutor {
    async fn execute(&self, _: InstallPlan, _: PlanOrigin) -> Result<InstanceId, InstanceError> {
        unimplemented!()
    }

    async fn begin(
        &self,
        target: &ResolveTarget,
        content_id: &ContentId,
        content_name: Option<String>,
    ) -> PlanProgress {
        self.inner.begin(target, content_id, content_name).await
    }

    async fn execute_in(
        &self,
        plan: InstallPlan,
        origin: PlanOrigin,
        delivers: Option<PendingPack>,
        progress: &PlanProgress,
    ) -> Result<InstanceId, InstanceError> {
        let paths = plan.files.iter();
        let paths = paths.map(|file| file.relative_path.to_string()).collect();
        self.planned.lock().unwrap().push(paths);
        self.inner
            .execute_in(plan, origin, delivers, progress)
            .await
    }
}

/// How many times the files of the instance were listed.
#[derive(Default)]
struct Listings(AtomicUsize);

#[async_trait]
impl MoveInHook for Arc<Listings> {
    async fn before(&self, _: &str, _: &Path) -> Result<(), InstanceError> {
        Ok(())
    }

    fn on_list(&self) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }
}

pub(super) async fn register(fixture: &Fixture, catalog: &Arc<Catalog>) {
    let id = catalog.provider_id();
    fixture
        .registry
        .add(id.plugin_id, id.capability_id, catalog.clone())
        .await
        .unwrap();
}

/// Installs from one catalog into the instance of a fixture.
struct Installer {
    provider_id: ProviderId,
    listings: Arc<Listings>,
    executor: Arc<NotingExecutor>,
    use_case: Arc<InstallContentUseCase>,
    preview: PreviewContentInstallUseCase,
}

impl Installer {
    async fn new(fixture: &Fixture, catalog: &Arc<Catalog>) -> Self {
        register(fixture, catalog).await;

        let executor = Arc::new(NotingExecutor {
            inner: fixture.executor(),
            planned: Mutex::default(),
        });
        let listings = Arc::new(Listings::default());
        let dependencies = Arc::new(ContentDependencies::new(
            fixture.pack_storage.clone(),
            fixture.registry.clone(),
            fixture.instance_storage(),
            Arc::new(HookedFiles {
                real: FsContentFileService::new(fixture.location_info.clone()),
                hook: listings.clone(),
            }),
        ));
        Self {
            provider_id: catalog.provider_id(),
            listings,
            preview: PreviewContentInstallUseCase::new(
                fixture.pack_storage.clone(),
                fixture.registry.clone(),
                dependencies.clone(),
            ),
            use_case: Arc::new(InstallContentUseCase::new(
                fixture.pack_storage.clone(),
                fixture.registry.clone(),
                fixture.instance_storage(),
                executor.clone(),
                dependencies,
                Arc::new(FsContentFileService::new(fixture.location_info.clone())),
                Arc::new(InstanceLocks::new()),
            )),
            executor,
        }
    }

    fn params(&self, content_id: &str) -> AtomicInstallParams {
        AtomicInstallParams {
            base: BaseContentParams {
                content_id: content_id.try_into().unwrap(),
                content_version: None,
                provider_id: self.provider_id.clone(),
            },
            instance_id: InstanceId::try_from(INSTANCE_ID).unwrap(),
            game_version: GameVersion::from_static("1.21.1"),
            loader: Some(ModLoader::Fabric),
            content_type: ContentType::Mod,
            content_name: None,
            skip_dependencies: false,
        }
    }

    async fn install(&self, content_id: &str) -> Result<ContentInstallOutcome, InstanceError> {
        self.install_with(self.params(content_id)).await
    }

    async fn install_with(
        &self,
        params: AtomicInstallParams,
    ) -> Result<ContentInstallOutcome, InstanceError> {
        self.use_case
            .execute(ContentInstallParams::Atomic(params))
            .await
    }

    async fn preview(&self, content_id: &str) -> ContentInstallPreview {
        self.preview
            .execute(ContentInstallParams::Atomic(self.params(content_id)))
            .await
            .unwrap()
    }

    /// The paths of the one plan that was executed.
    fn planned(&self) -> Vec<String> {
        let planned = self.executor.planned.lock().unwrap();
        assert_eq!(planned.len(), 1, "{planned:?}");
        planned[0].clone()
    }
}

/// An empty instance, the catalog of Modrinth, and installs from it.
async fn modrinth() -> (Fixture, Arc<Catalog>, Installer) {
    let fixture = Fixture::new().await;
    let catalog = Catalog::new(modrinth_id(), Some("modrinth"));
    let installer = Installer::new(&fixture, &catalog).await;
    (fixture, catalog, installer)
}

/// Put the file of `version` of a mod on Modrinth at `path`, and record it there.
async fn put_mod(
    fixture: &Fixture,
    path: &str,
    content_id: &str,
    version: &str,
    installed_by: PlanOrigin,
) {
    fixture.put(path, "installed");
    record_mod(fixture, path, content_id, version, installed_by).await;
}

/// Record `version` of a mod on Modrinth at `path`, without a file.
async fn record_mod(
    fixture: &Fixture,
    path: &str,
    content_id: &str,
    version: &str,
    installed_by: PlanOrigin,
) {
    fixture
        .record(
            path,
            PackFile {
                installed_by: Some(installed_by),
                update_provider_id: Some(modrinth_id()),
                update: Some(modrinth_update(content_id, version)),
                ..PackFile::from_hash(file_name(path), sha1_hash("installed"))
            },
        )
        .await;
}

fn missing_ids(outcome: &ContentInstallOutcome) -> Vec<&str> {
    let missing = outcome.missing_dependencies.iter();
    missing.map(id_of).collect()
}

fn id_of(dependency: &ContentDependency) -> &str {
    dependency.content_id.as_deref().unwrap()
}

// ─── Which files are installed ─────────────────────────────────

#[rstest]
#[case::with_its_url(mod_file(FABRIC_API, "f1", vec![]))]
#[case::as_a_ref(InstallFileEntry {
    source: ContentSource::ProviderRef {
        platform: PlatformId::try_from("modrinth").unwrap(),
        content_id: FABRIC_API.try_into().unwrap(),
        version: Some("f1".try_into().unwrap()),
    },
    ..mod_file(FABRIC_API, "f1", vec![])
})]
#[tokio::test]
async fn should_install_required_dependencies_before_the_mod_when_none_is_installed(
    #[case] library: InstallFileEntry,
) {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, library);

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(
        installer.planned(),
        [path_of(FABRIC_API, "f1"), path_of(SODIUM, "s1")]
    );
    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [path_of(SODIUM, "s1"), path_of(FABRIC_API, "f1")]
    );
    assert_eq!(
        fixture.records(INSTANCE_ID).await[&path_of(FABRIC_API, "f1")].installed_by,
        Some(modrinth_origin(FABRIC_API))
    );
    assert!(outcome.missing_dependencies.is_empty());
}

#[tokio::test]
async fn should_install_the_dependencies_of_a_dependency_when_they_are_required() {
    let (_fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs("addon")]));
    catalog.serve("addon", mod_file("addon", "a1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f1", vec![]));

    installer.install(SODIUM).await.unwrap();

    assert_eq!(
        installer.planned(),
        [
            path_of(FABRIC_API, "f1"),
            path_of("addon", "a1"),
            path_of(SODIUM, "s1")
        ]
    );
}

#[tokio::test]
async fn should_install_each_project_once_when_dependencies_form_a_cycle() {
    let (_fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs("a"), needs("b")]));
    catalog.serve("a", mod_file("a", "a1", vec![needs("b")]));
    catalog.serve("b", mod_file("b", "b1", vec![needs("a"), needs(SODIUM)]));

    let outcome = installer.install(SODIUM).await.unwrap();

    let mut planned = installer.planned();
    planned.sort();
    assert_eq!(
        planned,
        [
            path_of(SODIUM, "s1"),
            path_of("a", "a1"),
            path_of("b", "b1")
        ]
    );
    assert_eq!(catalog.asked(), [SODIUM, "a", "b"]);
    assert!(outcome.missing_dependencies.is_empty());
}

#[tokio::test]
async fn should_install_the_mod_once_when_it_is_asked_for_by_slug_and_a_dependency_names_its_id() {
    let (_fixture, catalog, installer) = modrinth().await;
    catalog.serve("sodium", mod_file(SODIUM, "s1", vec![needs("addon")]));
    catalog.serve("addon", mod_file("addon", "a1", vec![needs(SODIUM)]));

    let outcome = installer.install("sodium").await.unwrap();

    assert_eq!(
        installer.planned(),
        [path_of("addon", "a1"), path_of(SODIUM, "s1")]
    );
    assert_eq!(catalog.asked(), ["addon", "sodium"]);
    assert!(outcome.missing_dependencies.is_empty());
}

#[tokio::test]
async fn should_name_the_rest_as_missing_when_there_are_too_many_dependencies() {
    let (_fixture, catalog, installer) = modrinth().await;
    let libraries: Vec<String> = (0..MAX_INSTALL_DEPENDENCIES + 2)
        .map(|n| format!("lib{n:03}"))
        .collect();
    for library in &libraries {
        catalog.serve(library, mod_file(library, "l1", vec![]));
    }
    let all_needed = libraries.iter().map(|library| needs(library)).collect();
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", all_needed));

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned().len(), MAX_INSTALL_DEPENDENCIES + 1);
    assert_eq!(
        missing_ids(&outcome),
        libraries[MAX_INSTALL_DEPENDENCIES..].to_vec()
    );
}

/// Whose file that is, its provider cannot say; the mod does not fail over it.
#[tokio::test]
async fn should_install_the_mod_when_a_dependency_is_a_ref_to_another_platform() {
    let (_fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs("elsewhere")]));
    catalog.serve(
        "elsewhere",
        provider_ref("curseforge", "306612", "mods/elsewhere.jar"),
    );

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned(), [path_of(SODIUM, "s1")]);
    assert_eq!(missing_ids(&outcome), ["elsewhere"]);
}

/// On a file system that ignores case the two spellings are one file.
#[rstest]
#[case::at_the_same_path("mods/lib.jar")]
#[case::spelled_otherwise("mods/Lib.jar")]
#[case::at_another_path("mods/lib-old.jar")]
#[tokio::test]
async fn should_keep_a_library_when_the_mod_that_bundled_it_now_names_it_as_a_dependency(
    #[case] bundled_at: &str,
) {
    let (fixture, catalog, installer) = modrinth().await;
    put_mod(&fixture, bundled_at, "lib", "l0", modrinth_origin(SODIUM)).await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs("lib")]));
    catalog.serve(
        "lib",
        identified(
            &url_of("lib", "l1"),
            "mods/lib.jar",
            "modrinth",
            "lib",
            "l1",
        ),
    );

    installer.install(SODIUM).await.unwrap();
    // The next version, planned when the library is there already.
    catalog.serve(SODIUM, mod_file(SODIUM, "s2", vec![needs("lib")]));
    installer.install(SODIUM).await.unwrap();

    let files = fixture.instance_files(INSTANCE_ID);
    assert_eq!(files.len(), 2, "{files:?}");
    assert_eq!(
        fixture.instance_file(INSTANCE_ID, "mods/lib.jar"),
        Some(url_of("lib", "l1"))
    );
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.len(), 2, "{records:?}");
    let library = records
        .iter()
        .find(|(path, _)| path.eq_ignore_ascii_case("mods/lib.jar"));
    assert_eq!(
        library.unwrap().1.installed_by,
        Some(modrinth_origin("lib"))
    );
}

#[tokio::test]
async fn should_not_install_optional_or_embedded_dependencies_when_installing_a_mod() {
    let (_fixture, catalog, installer) = modrinth().await;
    let named = vec![
        dependency(ContentVersionDependencyType::Optional, Some("menu"), None),
        dependency(ContentVersionDependencyType::Embedded, Some("inner"), None),
    ];
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", named));

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned(), [path_of(SODIUM, "s1")]);
    assert_eq!(catalog.asked(), [SODIUM]);
    assert!(outcome.missing_dependencies.is_empty());
}

#[tokio::test]
async fn should_install_the_mod_when_two_dependencies_share_a_path() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs("a"), needs("b")]));
    for (id, path) in [("a", "mods/lib.jar"), ("b", "mods/LIB.jar.disabled")] {
        catalog.serve(id, identified(&url_of(id, "v"), path, "modrinth", id, "v"));
    }

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [path_of(SODIUM, "s1"), "mods/lib.jar".to_owned()]
    );
    assert_eq!(missing_ids(&outcome), ["b"]);
}

#[tokio::test]
async fn should_report_what_the_mod_was_installed_as_when_it_brings_dependencies() {
    let (_fixture, catalog, installer) = modrinth().await;
    let pack = InstallFileEntry {
        content_type: ContentType::DataPack,
        dependencies: vec![needs(FABRIC_API)],
        ..identified(
            &url_of("terralith", "t1"),
            "datapacks/terralith.zip",
            "modrinth",
            "terralith",
            "t1",
        )
    };
    catalog.serve("terralith", pack);
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f1", vec![]));

    let outcome = installer.install("terralith").await.unwrap();

    assert_eq!(outcome.installed_as, Some(ContentType::DataPack));
    assert_eq!(installer.planned().len(), 2);
}

#[tokio::test]
async fn should_install_only_the_mod_when_dependencies_are_skipped() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f1", vec![]));

    let outcome = installer
        .install_with(AtomicInstallParams {
            skip_dependencies: true,
            ..installer.params(SODIUM)
        })
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), [path_of(SODIUM, "s1")]);
    assert_eq!(catalog.asked(), [SODIUM]);
    assert!(outcome.missing_dependencies.is_empty());
}

/// Without the option its file fails the mod too, whatever is tried.
#[tokio::test]
async fn should_install_the_mod_when_a_broken_dependency_is_skipped() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs("broken")]));
    catalog.serve("broken", mod_file("broken", "fail", vec![]));
    assert!(installer.install(SODIUM).await.is_err());
    assert!(fixture.instance_files(INSTANCE_ID).is_empty());

    installer
        .install_with(AtomicInstallParams {
            skip_dependencies: true,
            ..installer.params(SODIUM)
        })
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), [path_of(SODIUM, "s1")]);
}

// ─── Which version ─────────────────────────────────────────────

/// Fabric API needed in version `f1`, of which `f2` is the one the provider picks.
fn serve_pinned(catalog: &Catalog) {
    catalog.serve(
        SODIUM,
        mod_file(SODIUM, "s1", vec![needs_version(FABRIC_API, "f1")]),
    );
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f2", vec![]));
}

#[tokio::test]
async fn should_take_the_pinned_version_when_it_fits_the_instance() {
    let (_fixture, catalog, installer) = modrinth().await;
    serve_pinned(&catalog);
    catalog.serve_version(FABRIC_API, "f1", "1.21.1", &[ModLoader::Fabric]);

    installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned()[0], path_of(FABRIC_API, "f1"));
}

#[tokio::test]
async fn should_take_the_pinned_version_when_it_names_no_loader() {
    let (_fixture, catalog, installer) = modrinth().await;
    serve_pinned(&catalog);
    catalog.serve_version(FABRIC_API, "f1", "1.21.1", &[]);
    let datapack = InstallFileEntry {
        content_type: ContentType::DataPack,
        ..mod_file(FABRIC_API, "f1", vec![])
    };
    catalog.serve_as(FABRIC_API, Some("f1"), datapack);

    installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned()[0], path_of(FABRIC_API, "f1"));
}

/// A loader not known here is not named: the version is a mod, but for a server, say.
#[rstest]
#[case::another_game("1.20.1", &[ModLoader::Fabric])]
#[case::another_loader("1.21.1", &[ModLoader::Forge])]
#[case::an_unknown_loader("1.21.1", &[])]
#[tokio::test]
async fn should_pick_a_fitting_version_when_the_pinned_one_does_not_fit(
    #[case] game_version: &'static str,
    #[case] loaders: &[ModLoader],
) {
    let (_fixture, catalog, installer) = modrinth().await;
    serve_pinned(&catalog);
    catalog.serve_version(FABRIC_API, "f1", game_version, loaders);

    installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned()[0], path_of(FABRIC_API, "f2"));
}

#[tokio::test]
async fn should_pick_a_fitting_version_when_the_pinned_one_is_gone() {
    let (_fixture, catalog, installer) = modrinth().await;
    serve_pinned(&catalog);

    installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned()[0], path_of(FABRIC_API, "f2"));
}

#[tokio::test]
async fn should_find_the_project_by_the_version_when_a_dependency_names_only_that() {
    let (_fixture, catalog, installer) = modrinth().await;
    let by_version = |id| dependency(ContentVersionDependencyType::Required, None, Some(id));
    // The second is a version of the mod being installed: it is not joined by itself.
    let named = vec![by_version("f1"), by_version("s0")];
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", named));
    catalog.serve_version(FABRIC_API, "f1", "1.21.1", &[ModLoader::Fabric]);
    catalog.serve_version(SODIUM, "s0", "1.21.1", &[ModLoader::Fabric]);

    installer.install(SODIUM).await.unwrap();

    assert_eq!(
        installer.planned(),
        [path_of(FABRIC_API, "f1"), path_of(SODIUM, "s1")]
    );
}

/// The frontend names no loader for a resource pack; what it depends on is a mod all the same.
#[tokio::test]
async fn should_ask_for_the_game_of_the_instance_when_the_request_names_no_loader() {
    let (_fixture, catalog, installer) = modrinth().await;
    catalog.serve("faithful", mod_file("faithful", "r1", vec![needs("ctm")]));
    catalog.serve("ctm", mod_file("ctm", "c1", vec![]));

    installer
        .install_with(AtomicInstallParams {
            loader: None,
            content_type: ContentType::ResourcePack,
            ..installer.params("faithful")
        })
        .await
        .unwrap();

    let asked = catalog.asked.lock().unwrap();
    assert_eq!(asked[1].content_id.as_str(), "ctm");
    assert_eq!(
        asked[1].target,
        ResolveTarget::Existing {
            instance_id: InstanceId::try_from(INSTANCE_ID).unwrap(),
            game_version: GameVersion::from_static("1.21.1"),
            loader: Some(ModLoader::Fabric),
        }
    );
}

// ─── What is there already ─────────────────────────────────────

/// Installs Sodium, which needs Fabric API and names it both by itself and by its version `f1`
/// alone, into the instance as it is. Checks that the file at `installed_at`, of that version, was
/// left as it was and the provider not asked about it.
async fn assert_left_alone(
    fixture: &Fixture,
    catalog: &Catalog,
    installer: &Installer,
    installed_at: &str,
) {
    let by_version = dependency(ContentVersionDependencyType::Required, None, Some("f1"));
    let named = vec![needs(FABRIC_API), by_version];
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", named));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f2", vec![]));

    let there = fixture.instance_files(INSTANCE_ID).len();

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned(), [path_of(SODIUM, "s1")]);
    assert_eq!(
        fixture.instance_file(INSTANCE_ID, installed_at).as_deref(),
        Some("installed")
    );
    assert_eq!(fixture.instance_files(INSTANCE_ID).len(), there + 1);
    assert_eq!(catalog.asked(), [SODIUM]);
    assert!(outcome.missing_dependencies.is_empty());
}

#[tokio::test]
async fn should_not_ask_for_a_dependency_when_it_is_installed() {
    let (fixture, catalog, installer) = modrinth().await;
    let path = path_of(FABRIC_API, "f1");
    put_mod(
        &fixture,
        &path,
        FABRIC_API,
        "f1",
        modrinth_origin(FABRIC_API),
    )
    .await;
    // Its server is down: that does not matter.
    catalog.fail(FABRIC_API, status(503));

    assert_left_alone(&fixture, &catalog, &installer, &path).await;
}

#[tokio::test]
async fn should_leave_a_dependency_alone_when_a_pack_installed_it() {
    let (fixture, catalog, installer) = modrinth().await;
    let path = path_of(FABRIC_API, "f1");
    let pack = pack_of(&modrinth_id());
    put_mod(&fixture, &path, FABRIC_API, "f1", pack).await;

    assert_left_alone(&fixture, &catalog, &installer, &path).await;
}

#[tokio::test]
async fn should_leave_a_dependency_disabled_when_the_user_disabled_it() {
    let (fixture, catalog, installer) = modrinth().await;
    let path = path_of(FABRIC_API, "f1");
    let disabled = format!("{path}.disabled");
    fixture.put(&disabled, "installed");
    record_mod(
        &fixture,
        &path,
        FABRIC_API,
        "f1",
        modrinth_origin(FABRIC_API),
    )
    .await;

    assert_left_alone(&fixture, &catalog, &installer, &disabled).await;
}

#[tokio::test]
async fn should_leave_a_dependency_alone_when_the_user_enabled_the_one_a_pack_ships_disabled() {
    let (fixture, catalog, installer) = modrinth().await;
    fixture.put("mods/fabric-api.jar", "installed");
    let pack = pack_of(&modrinth_id());
    let shipped_at = "mods/fabric-api.jar.disabled";
    record_mod(&fixture, shipped_at, FABRIC_API, "f1", pack).await;

    assert_left_alone(&fixture, &catalog, &installer, "mods/fabric-api.jar").await;
}

/// The path told is the one the file is enabled by, whichever way the pack recorded it. The one
/// the mod used to bundle is replaced, and stays disabled all the same.
#[rstest]
#[case::by_the_pack("mods/fabric-api.jar.disabled", pack_of(&modrinth_id()))]
#[case::by_the_user_when_the_mod_bundled_it("mods/fabric-api.jar", modrinth_origin(SODIUM))]
#[tokio::test]
async fn should_tell_a_dependency_is_disabled_when_the_pack_ships_it_disabled(
    #[case] recorded_at: &str,
    #[case] installed_by: PlanOrigin,
) {
    let (fixture, catalog, installer) = modrinth().await;
    fixture.put("mods/fabric-api.jar.disabled", "installed");
    record_mod(&fixture, recorded_at, FABRIC_API, "f1", installed_by).await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f2", vec![]));

    let preview = installer.preview(SODIUM).await;

    assert_eq!(
        preview.dependencies,
        [ContentDependency {
            content_id: Some(FABRIC_API.try_into().unwrap()),
            version_id: Some("f1".try_into().unwrap()),
            file_name: Some("fabric-api.jar".to_owned()),
            content_path: Some(ContentPath::parse("mods/fabric-api.jar").unwrap()),
            status: ContentDependencyStatus::Disabled,
        }]
    );
}

/// Not found and disabled are two different things to the user. A disabled one is told by the path
/// it is enabled by.
#[rstest]
#[case::disabled("mods/fabric-api.jar.disabled", &[(FABRIC_API, "mods/fabric-api.jar")])]
#[case::enabled("mods/fabric-api.jar", &[])]
#[tokio::test]
async fn should_tell_what_the_mod_needs_is_disabled_when_it_is_installed(
    #[case] library_at: &str,
    #[case] disabled: &[(&str, &str)],
) {
    let (fixture, catalog, installer) = modrinth().await;
    fixture.put(library_at, "installed");
    let origin = modrinth_origin(FABRIC_API);
    record_mod(&fixture, "mods/fabric-api.jar", FABRIC_API, "f1", origin).await;
    let named = vec![needs(FABRIC_API), needs("gone")];
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", named));

    let outcome = installer.install(SODIUM).await.unwrap();

    let told: Vec<_> = outcome
        .disabled_dependencies
        .iter()
        .map(|library| {
            let path = library.content_path.as_ref().unwrap();
            (id_of(library), path.as_str())
        })
        .collect();
    assert_eq!(told, disabled);
    assert_eq!(missing_ids(&outcome), ["gone"]);
}

/// `f1` of the library in the instance, recorded as there for `reason`.
async fn put_library(fixture: &Fixture, reason: Option<InstallReason>) {
    let path = path_of(FABRIC_API, "f1");
    fixture.put(&path, "installed");
    let library = PackFile {
        installed_by: Some(modrinth_origin(FABRIC_API)),
        update_provider_id: Some(modrinth_id()),
        update: Some(modrinth_update(FABRIC_API, "f1")),
        install_reason: reason,
        ..PackFile::from_hash(file_name(&path), sha1_hash("installed"))
    };
    fixture.record(&path, library).await;
}

#[tokio::test]
async fn should_tell_a_library_from_the_mod_when_the_mod_brings_it() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f1", vec![]));

    installer.install(SODIUM).await.unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(
        records[&path_of(SODIUM, "s1")].install_reason,
        Some(InstallReason::Requested)
    );
    assert_eq!(
        records[&path_of(FABRIC_API, "f1")].install_reason,
        Some(InstallReason::Dependency)
    );
}

#[tokio::test]
async fn should_leave_a_library_the_users_choice_when_a_mod_needs_it() {
    let (fixture, catalog, installer) = modrinth().await;
    put_library(&fixture, Some(InstallReason::Requested)).await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));

    installer.install(SODIUM).await.unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(
        records[&path_of(FABRIC_API, "f1")].install_reason,
        Some(InstallReason::Requested)
    );
}

#[tokio::test]
async fn should_make_a_library_the_users_choice_when_they_install_it() {
    let (fixture, catalog, installer) = modrinth().await;
    put_library(&fixture, Some(InstallReason::Dependency)).await;
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f2", vec![]));

    installer.install(FABRIC_API).await.unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(
        records[&path_of(FABRIC_API, "f2")].install_reason,
        Some(InstallReason::Requested)
    );
}

#[rstest]
#[case::dependency(Some(InstallReason::Dependency))]
#[case::requested(Some(InstallReason::Requested))]
#[case::unknown(None)]
#[tokio::test]
async fn should_keep_the_reason_when_another_version_is_named(
    #[case] reason: Option<InstallReason>,
) {
    let (fixture, catalog, installer) = modrinth().await;
    put_library(&fixture, reason).await;
    catalog.serve_as(FABRIC_API, Some("f2"), mod_file(FABRIC_API, "f2", vec![]));
    let mut params = installer.params(FABRIC_API);
    params.base.content_version = Some("f2".try_into().unwrap());

    installer.install_with(params).await.unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.len(), 1);
    assert_eq!(records[&path_of(FABRIC_API, "f2")].install_reason, reason);
}

/// A plugin with ids of its own that hands out files of Modrinth.
#[tokio::test]
async fn should_leave_a_pack_file_alone_when_a_plugin_answers_with_the_same_project_under_another_id()
 {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    let catalog = Catalog::new(plugin("mirror"), None);
    let installer = Installer::new(&fixture, &catalog).await;
    let path = path_of(FABRIC_API, "f1");
    let pack = pack_of(&modrinth_id());
    put_mod(&fixture, &path, FABRIC_API, "f1", pack).await;
    catalog.serve("mirror-sodium", mod_file(SODIUM, "s1", vec![needs("api")]));
    catalog.serve("api", mod_file(FABRIC_API, "f2", vec![]));

    installer.install("mirror-sodium").await.unwrap();

    assert_eq!(installer.planned(), [path_of(SODIUM, "s1")]);
    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [path_of(SODIUM, "s1"), path]
    );
}

/// The user put the file there by hand.
#[tokio::test]
async fn should_leave_a_file_alone_when_it_is_at_the_path_of_a_dependency() {
    let (fixture, catalog, installer) = modrinth().await;
    let path = path_of(FABRIC_API, "f1");
    fixture.put(&path, "mine");
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f1", vec![]));

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(
        fixture.instance_file(INSTANCE_ID, &path).as_deref(),
        Some("mine")
    );
    assert!(!fixture.records(INSTANCE_ID).await.contains_key(&path));
    assert!(outcome.missing_dependencies.is_empty());
}

// ─── What is there without a record of where it is from ────────

/// Where the user, or a pack, has Fabric API: under a name of their own.
const LIBRARY: &str = "mods/library.jar";

fn unnamed(hash: FileHash) -> PackFile {
    PackFile::from_hash(file_name(LIBRARY), hash)
}

/// Modrinth has Sodium, which needs Fabric API, and Fabric API itself as `f2`.
async fn modrinth_with_a_library() -> (Fixture, Arc<Catalog>, Installer) {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f2", vec![]));
    (fixture, catalog, installer)
}

#[rstest]
#[case::from_the_overrides_of_a_pack(Some(PackFile {
    installed_by: Some(pack_of(&modrinth_id())),
    ..unnamed(sha1_hash("installed"))
}))]
#[case::imported(Some(unnamed(sha1_hash("installed"))))]
#[case::recorded_with_another_kind_of_hash(Some(unnamed(
    FileHash::new(HashAlgorithm::Sha512, "0".repeat(128)).unwrap()
)))]
#[case::put_there_by_hand(None)]
#[tokio::test]
async fn should_not_install_a_library_twice_when_nothing_says_where_its_file_is_from(
    #[case] record: Option<PackFile>,
) {
    let (fixture, catalog, installer) = modrinth().await;
    fixture.put(LIBRARY, "installed");
    let is_recorded = record.is_some();
    if let Some(record) = record {
        fixture.record(LIBRARY, record).await;
    }
    catalog.publish("installed", FABRIC_API, "f1");

    fixture.put("resourcepacks/mine.zip", "a resource pack");
    fixture.put("mods/mine.jar", "mine");

    assert_left_alone(&fixture, &catalog, &installer, LIBRARY).await;

    assert_eq!(
        *catalog.identified.lock().unwrap(),
        [[sha1_hash("installed"), sha1_hash("mine")]]
    );
    let records = fixture.records(INSTANCE_ID).await;
    let record = records.get(LIBRARY);
    assert_eq!(record.is_some(), is_recorded);
    assert!(record.is_none_or(|record| record.update.is_none()));
    assert_eq!(
        statuses(&installer.preview(SODIUM).await),
        [(FABRIC_API, ContentDependencyStatus::Installed)]
    );
}

#[tokio::test]
async fn should_leave_a_file_alone_when_it_is_another_version_of_the_library() {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    catalog.serve(
        SODIUM,
        mod_file(SODIUM, "s1", vec![needs_version(FABRIC_API, "f2")]),
    );
    catalog.serve_version(FABRIC_API, "f2", "1.21.1", &[ModLoader::Fabric]);
    fixture.put(LIBRARY, "installed");
    catalog.publish("installed", FABRIC_API, "f1");

    let preview = installer.preview(SODIUM).await;
    installer.install(SODIUM).await.unwrap();

    assert_eq!(
        statuses(&preview),
        [(FABRIC_API, ContentDependencyStatus::OtherVersion)]
    );
    assert_eq!(installer.planned(), [path_of(SODIUM, "s1")]);
    assert_eq!(
        fixture.instance_file(INSTANCE_ID, LIBRARY).as_deref(),
        Some("installed")
    );
}

#[tokio::test]
async fn should_tell_a_library_is_disabled_when_nothing_says_where_its_file_is_from() {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    let disabled = format!("{LIBRARY}.disabled");
    fixture.put(&disabled, "installed");
    catalog.publish("installed", FABRIC_API, "f1");

    let preview = installer.preview(SODIUM).await;
    installer.install(SODIUM).await.unwrap();

    assert_eq!(
        preview.dependencies,
        [ContentDependency {
            content_id: Some(FABRIC_API.try_into().unwrap()),
            version_id: Some("f1".try_into().unwrap()),
            file_name: Some(file_name(LIBRARY)),
            content_path: Some(ContentPath::parse(LIBRARY).unwrap()),
            status: ContentDependencyStatus::Disabled,
        }]
    );
    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [path_of(SODIUM, "s1"), disabled]
    );
}

/// The user disabled the one from the pack and put another in its place.
#[tokio::test]
async fn should_take_the_enabled_copy_when_the_recorded_one_is_disabled() {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    fixture.put("mods/shipped.jar.disabled", "shipped");
    let pack = pack_of(&modrinth_id());
    record_mod(&fixture, "mods/shipped.jar", FABRIC_API, "f0", pack).await;
    fixture.put(LIBRARY, "installed");
    catalog.publish("installed", FABRIC_API, "f1");

    let preview = installer.preview(SODIUM).await;

    assert_eq!(
        statuses(&preview),
        [(FABRIC_API, ContentDependencyStatus::Installed)]
    );
}

#[rstest]
#[case::unavailable(modrinth_id(), Some(status(503)))]
#[case::malformed(modrinth_id(), Some(malformed()))]
#[case::a_plugin_that_cannot_tell(plugin("mirror"), None)]
#[tokio::test]
async fn should_install_the_library_when_the_provider_cannot_identify_files(
    #[case] provider_id: ProviderId,
    #[case] failure: Option<InstanceError>,
) {
    let fixture = Fixture::new().await;
    let catalog = Catalog::new(provider_id, Some("modrinth"));
    let installer = Installer::new(&fixture, &catalog).await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f2", vec![]));
    fixture.put(LIBRARY, "installed");
    catalog.publish("installed", FABRIC_API, "f1");
    *catalog.identify_failure.lock().unwrap() = failure;

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(
        installer.planned(),
        [path_of(FABRIC_API, "f2"), path_of(SODIUM, "s1")]
    );
    assert_eq!(
        fixture.instance_file(INSTANCE_ID, LIBRARY).as_deref(),
        Some("installed")
    );
    assert!(outcome.missing_dependencies.is_empty());
}

#[tokio::test]
async fn should_install_the_library_when_its_file_goes_away_while_it_is_looked_for() {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    fixture.put(LIBRARY, "installed");
    catalog.publish("installed", FABRIC_API, "f1");
    let instance_id = InstanceId::try_from(INSTANCE_ID).unwrap();
    let file = fixture.location_info.instance_dir(&instance_id);
    let file = file.join(LIBRARY);
    *catalog.while_identifying.lock().unwrap() =
        Some(Box::new(move || std::fs::remove_file(file).unwrap()));

    installer.install(SODIUM).await.unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [path_of(SODIUM, "s1"), path_of(FABRIC_API, "f2")]
    );
}

/// The user replaced the file since it was recorded.
#[rstest]
#[case::by_another_version("f1", ContentDependencyStatus::Installed)]
#[case::by_something_else("", ContentDependencyStatus::Install)]
#[tokio::test]
async fn should_look_at_the_file_itself_when_its_record_is_out_of_date(
    #[case] replaced_by: &str,
    #[case] expected: ContentDependencyStatus,
) {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    fixture.put(LIBRARY, "installed");
    fixture
        .record(LIBRARY, unnamed(sha1_hash("recorded")))
        .await;
    catalog.publish("recorded", FABRIC_API, "f0");
    if !replaced_by.is_empty() {
        catalog.publish("installed", FABRIC_API, replaced_by);
    }

    let preview = installer.preview(SODIUM).await;

    assert_eq!(statuses(&preview), [(FABRIC_API, expected)]);
}

/// The user put the library in place of another mod, under the name it is served with.
#[rstest]
#[case::for_the_loader_of_the_instance(ModLoader::Fabric)]
#[case::told_to_be_for_another_loader(ModLoader::Forge)]
#[tokio::test]
async fn should_find_the_library_at_its_path_when_the_record_there_is_of_another_mod(
    #[case] loader: ModLoader,
) {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    let path = path_of(FABRIC_API, "f2");
    fixture.put(&path, "installed");
    fixture.record(&path, unnamed(sha1_hash("recorded"))).await;
    catalog.publish("recorded", "lithium", "l1");
    catalog.publish_for(loader, "installed", FABRIC_API, "f1");

    let preview = installer.preview(SODIUM).await;

    assert_eq!(
        statuses(&preview),
        [(FABRIC_API, ContentDependencyStatus::Installed)]
    );
}

#[tokio::test]
async fn should_install_the_library_when_the_one_there_is_for_another_loader() {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    fixture.put(LIBRARY, "installed");
    catalog.publish_for(ModLoader::Forge, "installed", FABRIC_API, "f1");

    installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned()[0], path_of(FABRIC_API, "f2"));
}

/// One jar published once for each loader: the provider tells of the last version it is in.
#[rstest]
#[case::under_another_name(LIBRARY)]
#[case::where_it_would_go("mods/fabric-api-f2.jar")]
#[tokio::test]
async fn should_not_install_the_same_bytes_twice_when_they_are_told_to_be_for_another_loader(
    #[case] path: &str,
) {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    // What the file served is said to hash to.
    let served = url_of(FABRIC_API, "f2");
    fixture.put(path, &served);
    catalog.publish_for(ModLoader::Forge, &served, FABRIC_API, "f1");

    let preview = installer.preview(SODIUM).await;
    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(
        statuses(&preview),
        [(FABRIC_API, ContentDependencyStatus::Installed)]
    );
    assert_eq!(installer.planned(), [path_of(SODIUM, "s1")]);
    assert!(outcome.missing_dependencies.is_empty());
}

#[tokio::test]
async fn should_not_install_a_resource_pack_twice_when_a_mod_needs_it() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs("textures")]));
    let served = InstallFileEntry {
        relative_path: ContentPath::parse("resourcepacks/textures.zip").unwrap(),
        content_type: ContentType::ResourcePack,
        ..mod_file("textures", "t2", vec![])
    };
    catalog.serve("textures", served);
    fixture.put("resourcepacks/mine.zip", "installed");
    catalog.publish("installed", "textures", "t1");

    let preview = installer.preview(SODIUM).await;
    installer.install(SODIUM).await.unwrap();

    assert_eq!(
        statuses(&preview),
        [("textures", ContentDependencyStatus::Installed)]
    );
    assert_eq!(installer.planned(), [path_of(SODIUM, "s1")]);
}

/// Held by a backup or an antivirus, which share it with nobody.
#[cfg(windows)]
#[tokio::test]
async fn should_go_by_the_record_when_the_file_cannot_be_read() {
    use std::os::windows::fs::OpenOptionsExt;

    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    fixture.put(LIBRARY, "installed");
    fixture
        .record(LIBRARY, unnamed(sha1_hash("installed")))
        .await;
    catalog.publish("installed", FABRIC_API, "f1");
    let instance_id = InstanceId::try_from(INSTANCE_ID).unwrap();
    let file = fixture.location_info.instance_dir(&instance_id);
    let _held = std::fs::File::options()
        .read(true)
        .share_mode(0)
        .open(file.join(LIBRARY))
        .unwrap();

    let preview = installer.preview(SODIUM).await;

    assert_eq!(
        statuses(&preview),
        [(FABRIC_API, ContentDependencyStatus::Installed)]
    );
}

#[tokio::test]
async fn should_install_the_library_when_only_a_file_the_game_does_not_load_has_its_hash() {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    fixture.put("mods/library.jar.old", "installed");
    catalog.publish("installed", FABRIC_API, "f1");

    installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.planned()[0], path_of(FABRIC_API, "f2"));
}

#[tokio::test]
async fn should_name_a_dependency_missing_when_its_path_is_taken_by_another_project() {
    let (fixture, catalog, installer) = modrinth_with_a_library().await;
    let path = path_of(FABRIC_API, "f2");
    fixture.put(&path, "installed");
    catalog.publish("installed", "lithium", "l1");

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(missing_ids(&outcome), [FABRIC_API]);
    assert_eq!(
        fixture.instance_file(INSTANCE_ID, &path).as_deref(),
        Some("installed")
    );
}

#[rstest]
#[case::no_dependencies(vec![])]
#[case::only_an_optional_one(vec![dependency(
    ContentVersionDependencyType::Optional,
    Some("modmenu"),
    None,
)])]
#[case::one_that_is_recorded(vec![needs(FABRIC_API)])]
#[case::only_an_incompatible_one(vec![dependency(
    ContentVersionDependencyType::Incompatible,
    Some("optifabric"),
    None,
)])]
#[tokio::test]
async fn should_not_ask_about_files_when_nothing_is_looked_for(
    #[case] named: Vec<ContentVersionDependency>,
) {
    let (fixture, catalog, installer) = modrinth().await;
    let path = path_of(FABRIC_API, "f1");
    let origin = modrinth_origin(FABRIC_API);
    put_mod(&fixture, &path, FABRIC_API, "f1", origin).await;
    fixture.put("mods/mine.jar", "mine");
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", named));

    installer.install(SODIUM).await.unwrap();

    assert_eq!(installer.listings.0.load(Ordering::SeqCst), 0);
    assert!(catalog.identified.lock().unwrap().is_empty());
}

// ─── The preview ───────────────────────────────────────────────

fn statuses(preview: &ContentInstallPreview) -> Vec<(&str, ContentDependencyStatus)> {
    let dependencies = preview.dependencies.iter();
    dependencies
        .map(|dependency| (id_of(dependency), dependency.status))
        .collect()
}

#[tokio::test]
async fn should_tell_the_status_of_each_dependency_when_previewing_an_install() {
    let (fixture, catalog, installer) = modrinth().await;
    for (id, file) in [
        ("there", "mods/there.jar"),
        ("newer", "mods/newer.jar"),
        ("off", "mods/off.jar.disabled"),
    ] {
        fixture.put(file, "installed");
        let recorded_at = format!("mods/{id}.jar");
        record_mod(&fixture, &recorded_at, id, "v2", modrinth_origin(id)).await;
    }
    let named = vec![
        needs("there"),
        needs_version("newer", "v1"),
        needs("off"),
        needs("new"),
        needs("nowhere"),
    ];
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", named));
    catalog.serve("new", mod_file("new", "n1", vec![]));
    let records = fixture.records(INSTANCE_ID).await.len();

    let preview = installer.preview(SODIUM).await;

    assert_eq!(preview.version_id.as_deref(), Some("s1"));
    let mut statuses = statuses(&preview);
    statuses.sort_by_key(|(id, _)| *id);
    assert_eq!(
        statuses,
        [
            ("new", ContentDependencyStatus::Install),
            ("newer", ContentDependencyStatus::OtherVersion),
            ("nowhere", ContentDependencyStatus::Missing),
            ("off", ContentDependencyStatus::Disabled),
            ("there", ContentDependencyStatus::Installed),
        ]
    );
    assert_eq!(fixture.records(INSTANCE_ID).await.len(), records);
    assert!(fixture.downloaded_urls().is_empty());
}

#[tokio::test]
async fn should_report_an_incompatible_mod_when_the_named_version_is_installed() {
    let (fixture, catalog, installer) = modrinth().await;
    for id in ["optifabric", "indium"] {
        let path = path_of(id, "v1");
        put_mod(&fixture, &path, id, "v1", modrinth_origin(id)).await;
    }
    fixture.put("mods/by-hand.jar", "by hand");
    catalog.publish("by hand", "nvidium", "v1");
    let clashes = |id, version| {
        let clash = ContentVersionDependencyType::Incompatible;
        dependency(clash, Some(id), Some(version))
    };
    let named = vec![
        clashes("optifabric", "v1"),
        clashes("indium", "v0"),
        clashes("nvidium", "v1"),
    ];
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", named));

    let preview = installer.preview(SODIUM).await;

    assert_eq!(
        statuses(&preview),
        [
            ("optifabric", ContentDependencyStatus::Incompatible),
            ("nvidium", ContentDependencyStatus::Incompatible),
        ]
    );
}

#[tokio::test]
async fn should_preview_the_dependencies_of_the_beta_when_a_beta_is_installed() {
    let (fixture, catalog, installer) = modrinth().await;
    let path = path_of(SODIUM, "beta");
    put_mod(&fixture, &path, SODIUM, "beta", modrinth_origin(SODIUM)).await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![]));
    let beta = mod_file(SODIUM, "beta", vec![needs(FABRIC_API)]);
    catalog.serve_as(SODIUM, Some("beta"), beta);
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f1", vec![]));

    let preview = installer.preview(SODIUM).await;

    assert_eq!(preview.version_id.as_deref(), Some("beta"));
    assert_eq!(
        statuses(&preview),
        [(FABRIC_API, ContentDependencyStatus::Install)]
    );
}

#[tokio::test]
async fn should_ask_the_provider_nothing_when_previewing_a_modpack() {
    let (_fixture, catalog, installer) = modrinth().await;

    let base = installer.params("pack").base;
    let preview = installer
        .preview
        .execute(ContentInstallParams::Modpack(ModpackInstallParams { base }))
        .await
        .unwrap();

    assert_eq!(preview, ContentInstallPreview::default());
    assert!(catalog.asked().is_empty());
}

// ─── Failures ──────────────────────────────────────────────────

#[tokio::test]
async fn should_install_the_mod_and_name_the_missing_dependency_when_it_has_no_fitting_version() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), [path_of(SODIUM, "s1")]);
    assert_eq!(missing_ids(&outcome), [FABRIC_API]);
}

#[rstest]
#[case::not_found(status(404))]
#[case::malformed(malformed())]
#[tokio::test]
async fn should_install_the_mod_when_the_answer_about_a_dependency_is_not_found_or_malformed(
    #[case] err: InstanceError,
) {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.fail(FABRIC_API, err);

    let outcome = installer.install(SODIUM).await.unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), [path_of(SODIUM, "s1")]);
    assert_eq!(missing_ids(&outcome), [FABRIC_API]);
}

#[rstest]
#[case::overloaded(status(503))]
#[case::rate_limited(status(429))]
#[case::plugin_stopped(InstanceError::PluginNotRunning { plugin_id: "plugin".to_owned() })]
#[case::unreachable(
    ContentProviderRejection::Request(shared_source(RequestError::from(anyhow::anyhow!(
        "connection refused"
    ))))
    .into()
)]
#[tokio::test]
async fn should_change_nothing_when_the_server_of_a_dependency_is_unavailable(
    #[case] err: InstanceError,
) {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.fail(FABRIC_API, err.clone());

    let result = installer.install(SODIUM).await;

    assert_eq!(result.unwrap_err().to_string(), err.to_string());
    assert!(fixture.instance_files(INSTANCE_ID).is_empty());
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
    assert!(fixture.downloaded_urls().is_empty());
}

#[rstest]
#[case::while_one_is_looked_up(false)]
#[case::while_the_files_are_identified(true)]
#[tokio::test]
async fn should_end_as_cancelled_when_the_user_cancels_while_dependencies_are_resolved(
    #[case] identify_hangs: bool,
) {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let catalog = Catalog::new(modrinth_id(), Some("modrinth"));
    let installer = Installer::new(&fixture, &catalog).await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs("hang")]));
    catalog
        .identify_hangs
        .store(identify_hangs, Ordering::SeqCst);
    fixture.put(LIBRARY, "installed");

    let result = tokio::time::timeout(Duration::from_secs(5), async {
        let cancel = async {
            catalog.hanging.notified().await;
            let bar = bars.plan_bar().await;
            bars.service.cancel_progress(bar).await.unwrap();
        };
        tokio::join!(installer.install(SODIUM), cancel).0
    })
    .await
    .expect("the install goes on");

    assert!(
        matches!(result, Err(InstanceError::Cancelled)),
        "{result:?}"
    );
    // What the files are is found out before anything is asked about the dependency.
    assert_eq!(catalog.asked().len(), if identify_hangs { 1 } else { 2 });
    assert_eq!(fixture.instance_files(INSTANCE_ID), [LIBRARY]);
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
    assert!(fixture.staging_is_clean());
    let bars = bars.once_all_ended().await;
    assert_eq!(plan_end(&bars).status, ProgressStatus::Cancelled);
}

#[tokio::test]
async fn should_name_the_content_and_its_instance_on_the_bar_when_the_name_is_told() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let catalog = Catalog::new(modrinth_id(), Some("modrinth"));
    let installer = Installer::new(&fixture, &catalog).await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![]));

    installer
        .install_with(AtomicInstallParams {
            content_name: Some("Sodium".to_owned()),
            ..installer.params(SODIUM)
        })
        .await
        .unwrap();

    let bars = bars.once_all_ended().await;
    let names: Vec<_> = bars
        .values()
        .flatten()
        .filter_map(|event| match &event.event {
            ProgressEventType::PackDownload {
                pack_name,
                content_name,
                ..
            } => Some((pack_name.as_str(), content_name.as_deref())),
            _ => None,
        })
        .collect();
    assert!(!names.is_empty());
    assert!(
        names
            .iter()
            .all(|names| *names == ("Instance", Some("Sodium"))),
        "{names:?}"
    );
}

#[tokio::test]
async fn should_install_a_shared_dependency_once_when_two_mods_are_installed_at_once() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(
        "lithium",
        mod_file("lithium", "l1", vec![needs(FABRIC_API)]),
    );
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f1", vec![]));

    let (sodium, lithium) = tokio::join!(installer.install(SODIUM), installer.install("lithium"));

    sodium.unwrap();
    lithium.unwrap();
    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [
            path_of(SODIUM, "s1"),
            path_of(FABRIC_API, "f1"),
            path_of("lithium", "l1")
        ]
    );
    let downloads = fixture.downloaded_urls();
    assert_eq!(
        downloads
            .iter()
            .filter(|url| **url == url_of(FABRIC_API, "f1"))
            .count(),
        1
    );
}

// ─── Into an instance made for it ──────────────────────────────

/// Creates nothing: there is no room for the game.
struct FailingCreation;

#[async_trait]
impl CreateInstanceUseCasePort for FailingCreation {
    async fn execute(
        &self,
        _: NewInstance,
        _: Option<&ProgressBarId>,
    ) -> Result<InstanceId, InstanceError> {
        Err(status(507))
    }

    async fn execute_for_pack(
        &self,
        _: NewInstance,
        _: Option<ContentVersionId>,
        _: Option<&ProgressBarId>,
    ) -> Result<InstanceId, InstanceError> {
        unimplemented!()
    }
}

/// Creates an instance with `SODIUM` through `creation`, and gives the events sent meanwhile.
async fn create_with_sodium(
    creation: Arc<dyn CreateInstanceUseCasePort>,
    installer: &Installer,
) -> (Result<CreatedInstance, InstanceError>, Vec<Event>) {
    let (tx, mut events) = mpsc::unbounded_channel();
    let use_case = CreateInstanceWithContentUseCase::new(
        creation,
        installer.use_case.clone(),
        Arc::new(ChannelEmitter(tx)),
    );
    let result = use_case
        .execute(
            NewInstance {
                name: InstanceName::parse("Fabric").unwrap(),
                game_version: GameVersion::from_static("1.21.1"),
                mod_loader: ModLoader::Fabric,
                loader_version: None,
                icon_path: None,
                cube_seed: None,
                skip_install_instance: None,
                pack_info: None,
            },
            NewInstanceContent {
                base: installer.params(SODIUM).base,
                content_type: ContentType::Mod,
                content_name: Some("Sodium".to_owned()),
            },
        )
        .await;

    let mut sent = Vec::new();
    while let Ok(event) = events.try_recv() {
        sent.push(event);
    }
    (result, sent)
}

#[tokio::test]
async fn should_install_the_mod_with_what_it_needs_when_its_instance_is_created() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![needs(FABRIC_API)]));
    catalog.serve(FABRIC_API, mod_file(FABRIC_API, "f1", vec![]));

    let (result, events) = create_with_sodium(fixture.create_instance.clone(), &installer).await;

    assert!(events.is_empty(), "{events:?}");
    let created = result.unwrap();
    assert_eq!(created.instance_id.as_str(), NEW_INSTANCE_ID);
    assert_eq!(
        created.content.unwrap().installed_as,
        Some(ContentType::Mod)
    );
    assert_eq!(
        fixture.instance_files(NEW_INSTANCE_ID),
        [path_of(SODIUM, "s1"), path_of(FABRIC_API, "f1")]
    );
    let records = fixture.records(NEW_INSTANCE_ID).await;
    assert_eq!(
        records[&path_of(SODIUM, "s1")].install_reason,
        Some(InstallReason::Requested)
    );
    assert_eq!(
        records[&path_of(FABRIC_API, "f1")].install_reason,
        Some(InstallReason::Dependency)
    );
}

#[tokio::test]
async fn should_not_install_the_mod_when_its_instance_is_not_created() {
    let (_fixture, catalog, installer) = modrinth().await;
    catalog.serve(SODIUM, mod_file(SODIUM, "s1", vec![]));

    let (result, events) = create_with_sodium(Arc::new(FailingCreation), &installer).await;

    assert_eq!(result.unwrap_err().to_string(), status(507).to_string());
    assert!(catalog.asked().is_empty());
    assert!(events.is_empty(), "{events:?}");
}

#[tokio::test]
async fn should_keep_the_instance_and_tell_of_the_mod_when_the_mod_is_not_installed() {
    let (fixture, catalog, installer) = modrinth().await;
    catalog.fail(SODIUM, status(503));

    let (result, events) = create_with_sodium(fixture.create_instance.clone(), &installer).await;

    let created = result.unwrap();
    assert_eq!(created.instance_id.as_str(), NEW_INSTANCE_ID);
    assert_eq!(created.content, None);
    assert!(fixture.instance_files(NEW_INSTANCE_ID).is_empty());
    let [Event::ContentInstall(ContentInstallEvent::NewInstanceWithoutContent { params, error })] =
        events.as_slice()
    else {
        panic!("{events:?}");
    };
    assert_eq!(params.instance_id.as_str(), NEW_INSTANCE_ID);
    assert_eq!(params.content_id.as_str(), SODIUM);
    assert_eq!(params.content_name.as_deref(), Some("Sodium"));
    assert_eq!(error.to_string(), status(503).to_string());
}

// ─── What needs the files being removed ────────────────────────

/// A mod of Modrinth in the instance, whose installed version has `dependencies`.
async fn standing_mod(
    fixture: &Fixture,
    catalog: &Catalog,
    content_id: &str,
    dependencies: Vec<ContentVersionDependency>,
) {
    let version = format!("{content_id}1");
    catalog.serve_version(content_id, &version, "1.21.1", &[ModLoader::Fabric]);
    catalog
        .versions
        .lock()
        .unwrap()
        .get_mut(&version)
        .unwrap()
        .dependencies = dependencies;

    let path = path_of(content_id, &version);
    fixture.put(&path, content_id);
    fixture
        .record(
            &path,
            PackFile {
                update_provider_id: Some(modrinth_id()),
                update: Some(modrinth_update(content_id, &version)),
                ..PackFile::from_hash(file_name(&path), sha1_hash(content_id))
            },
        )
        .await;
}

/// The path of [`standing_mod`].
fn standing_path(content_id: &str) -> String {
    path_of(content_id, &format!("{content_id}1"))
}

/// Who needs the files at `removed`, and whether that is all of them.
async fn dependents_of(fixture: &Fixture, removed: &[String]) -> (Vec<String>, bool) {
    let use_case = FindContentDependentsUseCase::new(
        fixture.pack_storage.clone(),
        fixture.registry.clone(),
        fixture.content_file_service(),
        fixture.metadata_cache.clone(),
    );
    let removed = removed
        .iter()
        .map(|path| ContentPath::parse(path).unwrap())
        .collect();
    let found = use_case
        .execute(InstanceId::try_from(INSTANCE_ID).unwrap(), removed)
        .await
        .unwrap();
    let paths = found.content_paths.iter().map(ToString::to_string);
    (paths.collect(), found.is_complete)
}

#[rstest]
#[case::one(&["sodium"])]
#[case::several(&["modmenu", "sodium"])]
#[tokio::test]
async fn should_name_every_mod_that_needs_the_removed_one(#[case] needing: &[&str]) {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "api", vec![]).await;
    standing_mod(&fixture, &catalog, "lithium", vec![]).await;
    for content_id in needing {
        standing_mod(&fixture, &catalog, content_id, vec![needs("api")]).await;
    }

    let found = dependents_of(&fixture, &[standing_path("api")]).await;

    let expected: Vec<_> = needing.iter().map(|id| standing_path(id)).collect();
    assert_eq!(found, (expected, true));
}

#[tokio::test]
async fn should_not_name_a_mod_that_is_removed_along_with_what_it_needs() {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "api", vec![]).await;
    standing_mod(&fixture, &catalog, "modmenu", vec![needs("api")]).await;
    standing_mod(&fixture, &catalog, "sodium", vec![needs("api")]).await;

    let removed = [standing_path("api"), standing_path("sodium")];
    let found = dependents_of(&fixture, &removed).await;

    assert_eq!(found, (vec![standing_path("modmenu")], true));
}

#[tokio::test]
async fn should_not_name_a_mod_that_can_do_without_the_removed_one() {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "api", vec![]).await;
    let optional = dependency(ContentVersionDependencyType::Optional, Some("api"), None);
    standing_mod(&fixture, &catalog, "sodium", vec![optional]).await;

    let found = dependents_of(&fixture, &[standing_path("api")]).await;

    assert_eq!(found, (vec![], true));
}

#[tokio::test]
async fn should_say_it_does_not_know_when_the_source_does_not_answer() {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "api", vec![]).await;
    standing_mod(&fixture, &catalog, "sodium", vec![needs("api")]).await;
    catalog.fail("sodium1", status(503));

    let found = dependents_of(&fixture, &[standing_path("api")]).await;

    assert_eq!(found, (vec![], false));
}

#[tokio::test]
async fn should_say_it_does_not_know_when_nothing_tells_what_the_removed_file_is() {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "sodium", vec![needs("api")]).await;
    fixture.put("mods/by-hand.jar", "by hand");

    let found = dependents_of(&fixture, &["mods/by-hand.jar".to_owned()]).await;

    assert_eq!(found, (vec![], false));
}

/// A dependency that names a version and not its content.
fn needs_version_alone(version_id: &str) -> ContentVersionDependency {
    dependency(
        ContentVersionDependencyType::Required,
        None,
        Some(version_id),
    )
}

fn disable(fixture: &Fixture, content_id: &str) {
    let path = standing_path(content_id);
    fixture.remove_file(&path);
    fixture.put(&format!("{path}.disabled"), content_id);
}

#[tokio::test]
async fn should_name_the_whole_chain_when_mods_need_each_other_in_turn() {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "api", vec![]).await;
    standing_mod(&fixture, &catalog, "a", vec![needs("api")]).await;
    // By the installed version, and by one the instance does not have.
    standing_mod(&fixture, &catalog, "b", vec![needs_version_alone("a1")]).await;
    standing_mod(&fixture, &catalog, "c", vec![needs_version_alone("b0")]).await;
    catalog.serve_version("b", "b0", "1.21.1", &[ModLoader::Fabric]);

    let found = dependents_of(&fixture, &[standing_path("api")]).await;

    let expected = ["a", "b", "c"].map(standing_path).to_vec();
    assert_eq!(found, (expected, true));
}

#[tokio::test]
async fn should_end_the_chain_when_the_mods_need_each_other_in_a_cycle() {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "api", vec![needs("b")]).await;
    standing_mod(&fixture, &catalog, "a", vec![needs("api")]).await;
    standing_mod(&fixture, &catalog, "b", vec![needs("a")]).await;

    let found = dependents_of(&fixture, &[standing_path("api")]).await;

    let expected = ["a", "b"].map(standing_path).to_vec();
    assert_eq!(found, (expected, true));
}

#[tokio::test]
async fn should_not_go_on_through_a_dependent_when_it_is_disabled() {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "api", vec![]).await;
    standing_mod(&fixture, &catalog, "a", vec![needs("api")]).await;
    standing_mod(&fixture, &catalog, "b", vec![needs("a")]).await;
    disable(&fixture, "a");

    let found = dependents_of(&fixture, &[standing_path("api")]).await;

    assert_eq!(found, (vec![standing_path("a")], true));
}

/// A second file of `a`, which `b` needs, next to the one that needs the removed `api`.
#[rstest]
#[case::enabled("mods/spare.jar", "a0", &["mods/a-a1.jar"])]
#[case::disabled("mods/spare.jar.disabled", "a0", &["mods/a-a1.jar", "mods/b-b1.jar"])]
#[case::going_too(
    "mods/spare.jar",
    "a1",
    &["mods/a-a1.jar", "mods/b-b1.jar", "mods/spare.jar"]
)]
#[tokio::test]
async fn should_not_name_a_mod_when_another_file_still_provides_what_it_needs(
    #[case] file: &str,
    #[case] version: &str,
    #[case] expected: &[&str],
) {
    let (fixture, catalog, _installer) = modrinth().await;
    standing_mod(&fixture, &catalog, "api", vec![]).await;
    catalog.serve_version("a", "a0", "1.21.1", &[ModLoader::Fabric]);
    standing_mod(&fixture, &catalog, "a", vec![needs("api")]).await;
    standing_mod(&fixture, &catalog, "b", vec![needs("a")]).await;
    fixture.put(file, "spare");
    let record = PackFile {
        update_provider_id: Some(modrinth_id()),
        update: Some(modrinth_update("a", version)),
        ..PackFile::from_hash("spare.jar".to_owned(), sha1_hash("spare"))
    };
    fixture.record("mods/spare.jar", record).await;

    let found = dependents_of(&fixture, &[standing_path("api")]).await;

    let expected = expected.iter().map(ToString::to_string).collect();
    assert_eq!(found, (expected, true));
}

#[tokio::test]
async fn should_not_name_a_mod_when_a_copy_has_one_of_the_ids_of_the_removed_file() {
    let (fixture, catalog, _installer) = modrinth().await;
    let other_id = ProviderId::from_parts("other-plugin", "other").unwrap();
    let other = Catalog::new(other_id.clone(), Some("other"));
    fixture
        .registry
        .add(
            other_id.plugin_id.clone(),
            other_id.capability_id.clone(),
            other.clone(),
        )
        .await
        .unwrap();
    let on_other = |content_id: &str, version: &str| {
        let info = modrinth_update(content_id, version).into_values().next();
        (other_id.clone(), info.unwrap())
    };

    standing_mod(&fixture, &catalog, "api", vec![]).await;
    let mut both = modrinth_update("api", "api1");
    both.extend([on_other("other-api", "other-api1")]);
    let record = PackFile {
        update_provider_id: Some(modrinth_id()),
        update: Some(both),
        ..PackFile::from_hash("api-api1.jar".to_owned(), sha1_hash("api"))
    };
    fixture.record(&standing_path("api"), record).await;
    // The copy is recorded on Modrinth alone.
    fixture.put("mods/copy.jar", "copy");
    let record = PackFile {
        update_provider_id: Some(modrinth_id()),
        update: Some(modrinth_update("api", "api1")),
        ..PackFile::from_hash("copy.jar".to_owned(), sha1_hash("copy"))
    };
    fixture.record("mods/copy.jar", record).await;
    // A mod of the other provider needs the file by its id there.
    other.serve_version("x", "x1", "1.21.1", &[ModLoader::Fabric]);
    other
        .versions
        .lock()
        .unwrap()
        .get_mut("x1")
        .unwrap()
        .dependencies = vec![needs("other-api")];
    fixture.put("mods/x.jar", "x");
    let record = PackFile {
        update_provider_id: Some(other_id.clone()),
        update: Some(HashMap::from([on_other("x", "x1")])),
        ..PackFile::from_hash("x.jar".to_owned(), sha1_hash("x"))
    };
    fixture.record("mods/x.jar", record).await;

    let found = dependents_of(&fixture, &[standing_path("api")]).await;

    assert_eq!(found, (vec![], true));
}
