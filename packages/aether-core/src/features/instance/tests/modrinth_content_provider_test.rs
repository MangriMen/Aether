//! `ModrinthContentProvider` on the resolve contract, against a fake HTTP client serving the
//! Modrinth API and CDN from memory: what plan a mod and a modpack become, and which requests
//! that takes.
use crate::features::minecraft::{GameVersion, LoaderVersionId};

use crate::features::instance::PlatformId;
use crate::features::instance::{ContentId, ContentVersionId};
use crate::shared::web_url::HttpsUrl;
use std::{
    collections::HashMap,
    io::Write,
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::Duration,
};

use async_trait::async_trait;
use bytes::Bytes;
use rstest::rstest;
use serde_json::{Value, json};
use sha2::{Digest, Sha512};
use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};
use tempfile::TempDir;

use crate::{
    core::migrations::run_migrations,
    features::{
        events::ProgressBarId,
        instance::{
            ContentAuthor, ContentCompatibilityCheckParams, ContentDownloadFailure,
            ContentIdentity, ContentItem, ContentLinks, ContentMetadata, ContentProvider,
            ContentProviderRejection, ContentSearchCapabilities, ContentSearchParams,
            ContentSearchSort, ContentSource, ContentType, ContentVersionDependency,
            ContentVersionDependencyType, ContentVersionFile, ContentVersionMetadata, FileSide,
            InstallTarget, InstanceBuilder, InstanceError, InstanceGame, InstanceId, InstanceName,
            OverrideLocation, OverrideSource, PackInfo, PackMetadata, PackSource, PageIndex,
            PageSize, ProviderId, PublishedFile, ResolveInstallPlanParams, ResolveTarget,
            infra::ModrinthContentProvider,
        },
        minecraft::{LoaderVersionPreference, ModLoader},
        settings::LocationInfo,
    },
    shared::{
        cache::infra::SqliteCache,
        hash::{FileHash, HashAlgorithm},
        limits::ContentInstallLimits,
        request_client::{
            BytesProgress, FileDownload, Method, Request, RequestClient, RequestError,
            SavedDownload,
        },
    },
};

const API: &str = "https://api.modrinth.com/v2";
const API_V3: &str = "https://api.modrinth.com/v3";
const SODIUM_URL: &str = "https://cdn.modrinth.com/data/AANobbMI/versions/IZskON6d/sodium.jar";
const PACK_URL: &str = "https://cdn.modrinth.com/data/PACKID00/versions/PACKV002/pack.mrpack";

/// Serves bodies by URL (query ignored) and records every URL asked for.
#[derive(Default)]
struct FakeHttp {
    bodies: Mutex<HashMap<String, Bytes>>,
    requests: Mutex<Vec<String>>,
    /// The URLs asked for, query included.
    full_requests: Mutex<Vec<String>>,
    /// The JSON bodies sent: those of a `POST` that says it is one.
    posted: Mutex<Vec<Value>>,
    /// Answers an hour late, as over a connection that hangs.
    hangs: AtomicBool,
}

impl FakeHttp {
    fn serve(&self, url: &str, body: impl Into<Bytes>) {
        self.bodies.lock().unwrap().insert(url.into(), body.into());
    }

    fn serve_json(&self, url: &str, body: &Value) {
        self.serve(url, serde_json::to_vec(body).unwrap());
    }

    fn body(&self, request: &Request) -> Result<Bytes, RequestError> {
        let url = request.url.split('?').next().unwrap().to_owned();
        self.requests.lock().unwrap().push(url.clone());
        self.full_requests.lock().unwrap().push(request.url.clone());
        let headers = request.headers.as_ref();
        if let Some(body) = &request.body
            && request.method == Method::Post
            && headers.is_some_and(|headers| headers["content-type"] == "application/json")
        {
            let body = serde_json::from_slice(body).unwrap();
            self.posted.lock().unwrap().push(body);
        }
        self.bodies
            .lock()
            .unwrap()
            .get(&url)
            .cloned()
            .ok_or_else(|| RequestError::from(anyhow::anyhow!("404 {url}")))
    }

    /// The ids of each `GET /projects` asked for, in the order asked.
    fn projects_batches(&self) -> Vec<Vec<String>> {
        self.batches(&format!("{API}/projects"))
    }

    /// The ids of each request to `route` that takes many ids at once, in the order asked.
    fn batches(&self, route: &str) -> Vec<Vec<String>> {
        self.full_requests
            .lock()
            .unwrap()
            .iter()
            .filter(|url| url.starts_with(&format!("{route}?")))
            .map(|url| {
                let url = url::Url::parse(url).unwrap();
                let (_, ids) = url.query_pairs().find(|(key, _)| key == "ids").unwrap();
                serde_json::from_str(&ids).unwrap()
            })
            .collect()
    }

    fn requests_to(&self, url: &str) -> usize {
        self.requests
            .lock()
            .unwrap()
            .iter()
            .filter(|requested| *requested == url)
            .count()
    }
}

#[async_trait]
impl RequestClient for FakeHttp {
    async fn fetch_bytes(&self, request: Request) -> Result<Bytes, RequestError> {
        self.body(&request)
    }

    async fn fetch_bytes_with_progress(
        &self,
        request: Request,
        _: Option<(&ProgressBarId, f64)>,
    ) -> Result<Bytes, RequestError> {
        if self.hangs.load(Ordering::SeqCst) {
            tokio::time::sleep(Duration::from_hours(1)).await;
        }
        self.body(&request)
    }

    async fn download_to_file(
        &self,
        request: Request,
        destination: &Path,
        max_size: u64,
        _: Option<BytesProgress<'_>>,
    ) -> Result<u64, RequestError> {
        let body = self.body(&request)?;
        // As the real client: a body past the limit is refused and nothing is left behind.
        if body.len() as u64 > max_size {
            return Err(RequestError::TooLarge { limit: max_size });
        }
        if let Some(hash) = &request.hash {
            assert!(hash.matches(&sha512_hex(&body)), "hash of {}", request.url);
        }
        std::fs::write(destination, &body).unwrap();
        Ok(body.len() as u64)
    }
    async fn download_to_file_conditional(
        &self,
        request: Request,
        destination: &Path,
        max_size: u64,
    ) -> Result<FileDownload, RequestError> {
        let size = self
            .download_to_file(request, destination, max_size, None)
            .await?;
        Ok(FileDownload::Saved(SavedDownload {
            size,
            ..SavedDownload::default()
        }))
    }
}

struct Fixture {
    _dir: TempDir,
    location_info: Arc<LocationInfo>,
    http: Arc<FakeHttp>,
    provider: ModrinthContentProvider<FakeHttp>,
    /// Holds nothing until [`run_migrations`] gives it the table of the cache.
    pool: SqlitePool,
}

impl Fixture {
    fn new() -> Self {
        Self::with_max_mrpack_bytes(ContentInstallLimits::default().max_mrpack_bytes)
    }

    fn with_max_mrpack_bytes(max_mrpack_bytes: u64) -> Self {
        let dir = TempDir::new().unwrap();
        let location_info = Arc::new(LocationInfo::new(
            dir.path().join("settings"),
            dir.path().to_path_buf(),
        ));
        let http = Arc::new(FakeHttp::default());
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_lazy("sqlite::memory:")
            .unwrap();
        let provider = ModrinthContentProvider::new(
            location_info.clone(),
            None,
            http.clone(),
            http.clone(),
            SqliteCache::new(pool.clone()),
            max_mrpack_bytes,
        );

        Self {
            _dir: dir,
            location_info,
            http,
            provider,
            pool,
        }
    }

    fn serve_sodium(&self) {
        self.http.serve_json(
            &format!("{API}/project/sodium"),
            &project("AANobbMI", "sodium", "mod"),
        );
        self.http.serve_json(
            &format!("{API}/project/AANobbMI/version"),
            &json!([version(
                "IZskON6d",
                "AANobbMI",
                &["1.21.1"],
                &["fabric"],
                file(SODIUM_URL, "sodium.jar", b"sodium"),
            )]),
        );
    }

    /// A pack whose newest version is `PACKV002`, its `.mrpack` built and served.
    fn serve_pack(&self) {
        let mrpack = mrpack();
        self.http.serve_json(
            &format!("{API}/project/pack"),
            &project("PACKID00", "pack", "modpack"),
        );
        self.http.serve_json(
            &format!("{API}/project/PACKID00/version"),
            &json!([version(
                "PACKV002",
                "PACKID00",
                &["1.21.1"],
                &["neoforge"],
                file(PACK_URL, "pack.mrpack", &mrpack),
            )]),
        );
        self.http.serve(PACK_URL, mrpack);
    }
}

fn sha512_hex(bytes: &[u8]) -> String {
    use std::fmt::Write as _;

    Sha512::digest(bytes)
        .iter()
        .fold(String::new(), |mut acc, byte| {
            let _ = write!(acc, "{byte:02x}");
            acc
        })
}

fn project(id: &str, slug: &str, project_type: &str) -> Value {
    json!({
        "id": id, "slug": slug, "title": slug.to_uppercase(), "description": "desc",
        "categories": [], "client_side": "required", "server_side": "optional", "body": "",
        "status": "approved", "additional_categories": [], "donation_urls": [],
        "project_type": project_type, "downloads": 0, "icon_url": "https://cdn.modrinth.com/icon.png",
        "thread_id": "t", "monetization_status": "monetized", "team": "team",
        "published": "2024-01-01T00:00:00Z", "updated": "2024-01-01T00:00:00Z", "followers": 0,
        "license": { "id": "MIT", "name": "MIT" }, "versions": [], "game_versions": [],
        "loaders": [], "gallery": []
    })
}

fn file(url: &str, filename: &str, body: &[u8]) -> Value {
    json!({
        "hashes": { "sha1": "a".repeat(40), "sha512": sha512_hex(body).to_uppercase() },
        "url": url, "filename": filename, "primary": true, "size": body.len()
    })
}

fn version(
    id: &str,
    project_id: &str,
    game_versions: &[&str],
    loaders: &[&str],
    file: Value,
) -> Value {
    json!({
        "id": id, "project_id": project_id, "author_id": "author", "name": format!("Version {id}"),
        "version_number": "2.0.0", "dependencies": [], "game_versions": game_versions,
        "version_type": "release", "loaders": loaders, "featured": false, "status": "listed",
        "date_published": "2024-01-01T00:00:00Z", "downloads": 0, "files": Value::Array(vec![file])
    })
}

/// A content item to ask about, with none of the optional catalog fields.
fn sodium_item() -> ContentItem {
    ContentItem {
        id: "AANobbMI".to_owned(),
        slug: "sodium".to_owned(),
        name: "Sodium".to_owned(),
        description: None,
        long_description: None,
        author: "jellysquid3".to_owned(),
        url: None,
        icon_url: None,
        versions: vec![],
        content_type: ContentType::Mod,
        downloads: None,
        date_updated: None,
        categories: vec![],
        loaders: vec![],
        also_datapack: false,
        game_versions: vec![],
        license: None,
        client_side: None,
        server_side: None,
        links: ContentLinks::default(),
    }
}

/// A `.mrpack`: two files in its index and one override.
fn mrpack() -> Vec<u8> {
    let index = json!({
        "formatVersion": 1, "game": "minecraft", "versionId": "2.0.0", "name": "Pack",
        "files": [
            {
                "path": "mods/sodium.jar", "hashes": { "sha1": "a".repeat(40), "sha512": "c".repeat(128) },
                "downloads": [SODIUM_URL], "fileSize": 6
            },
            {
                "path": "mods/server-only.jar", "hashes": { "sha1": "a".repeat(40), "sha512": "d".repeat(128) },
                "env": { "client": "unsupported", "server": "required" },
                "downloads": ["https://github.com/o/r/releases/download/v1/server-only.jar"], "fileSize": 1
            }
        ],
        "dependencies": { "minecraft": "1.21.4", "neoforge": "21.4.10" }
    });

    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    let options = zip::write::SimpleFileOptions::default();
    zip.start_file("modrinth.index.json", options).unwrap();
    zip.write_all(&serde_json::to_vec(&index).unwrap()).unwrap();
    zip.start_file("overrides/config/a.toml", options).unwrap();
    zip.write_all(b"a = 1").unwrap();
    zip.finish().unwrap().into_inner()
}

fn existing_fabric() -> ResolveTarget {
    ResolveTarget::Existing {
        instance_id: InstanceId::try_from("instance").unwrap(),
        game_version: GameVersion::from_static("1.21.1"),
        loader: Some(ModLoader::Fabric),
    }
}

fn params(content_id: &str, target: ResolveTarget) -> ResolveInstallPlanParams {
    ResolveInstallPlanParams {
        content_id: content_id.try_into().unwrap(),
        version: None,
        installed_version: None,
        content_type: None,
        target,
    }
}

#[tokio::test]
async fn should_plan_a_mod_as_its_file_with_its_identity_when_resolving_a_mod() {
    let fixture = Fixture::new();
    fixture.serve_sodium();

    let plan = fixture
        .provider
        .resolve_install_plan(params("sodium", existing_fabric()), &|_| {})
        .await
        .unwrap();

    assert_eq!(
        plan.target,
        InstallTarget::existing(InstanceId::try_from("instance").unwrap())
    );
    assert!(plan.overrides.is_empty());
    let [entry] = &plan.files[..] else {
        panic!("one file expected: {:?}", plan.files)
    };
    assert_eq!(entry.relative_path.as_str(), "mods/sodium.jar");
    assert_eq!(entry.content_type, ContentType::Mod);
    assert_eq!(entry.size, Some(6));
    // The version's name, as the older install path recorded it.
    assert_eq!(entry.name.as_deref(), Some("Version IZskON6d"));
    assert_eq!(
        entry.source,
        ContentSource::Direct {
            url: HttpsUrl::parse(SODIUM_URL).unwrap(),
            hash: Some(FileHash::new(HashAlgorithm::Sha512, sha512_hex(b"sodium")).unwrap()),
            identity: Some(ContentIdentity {
                platform: PlatformId::from_static("modrinth"),
                content_id: ContentId::try_from("AANobbMI").unwrap(),
                version: ContentVersionId::try_from("IZskON6d").unwrap(),
            }),
        }
    );
    // Resolving downloads nothing: the file is the executor's to fetch.
    assert_eq!(fixture.http.requests_to(SODIUM_URL), 0);
}

#[tokio::test]
async fn should_fill_the_metadata_of_the_project_and_version_when_resolving_a_mod() {
    let fixture = Fixture::new();
    fixture.serve_sodium();

    let plan = fixture
        .provider
        .resolve_install_plan(params("sodium", existing_fabric()), &|_| {})
        .await
        .unwrap();

    let [entry] = &plan.files[..] else {
        panic!("one file expected: {:?}", plan.files)
    };
    // Without an author: that is another request, which an install does not wait for; the ref
    // to ask for it by is there.
    assert_eq!(
        entry.metadata,
        Some(ContentMetadata {
            content_id: ContentId::try_from("AANobbMI").unwrap(),
            slug: "sodium".into(),
            name: "SODIUM".into(),
            author: None,
            author_ref: Some("team:team".into()),
            icon_url: Some(HttpsUrl::parse("https://cdn.modrinth.com/icon.png").unwrap()),
        })
    );
    assert_eq!(
        entry.version_metadata,
        Some(ContentVersionMetadata {
            version_id: ContentVersionId::try_from("IZskON6d").unwrap(),
            version_number: "2.0.0".into(),
            name: Some("Version IZskON6d".into()),
        })
    );
    assert!(fixture.http.batches(&format!("{API_V3}/teams")).is_empty());
    assert!(
        fixture
            .http
            .batches(&format!("{API_V3}/organizations"))
            .is_empty()
    );
}

#[tokio::test]
async fn should_refuse_a_mod_when_its_file_name_leaves_the_content_folder() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/project/sodium"),
        &project("AANobbMI", "sodium", "mod"),
    );
    fixture.http.serve_json(
        &format!("{API}/project/AANobbMI/version"),
        &json!([version(
            "IZskON6d",
            "AANobbMI",
            &["1.21.1"],
            &["fabric"],
            file(SODIUM_URL, "../evil.jar", b"sodium"),
        )]),
    );

    let result = fixture
        .provider
        .resolve_install_plan(params("sodium", existing_fabric()), &|_| {})
        .await;

    assert!(matches!(
        result,
        Err(InstanceError::InvalidRelativePath { .. })
    ));
}

#[tokio::test]
async fn should_refuse_a_mod_when_the_target_is_a_new_instance() {
    let fixture = Fixture::new();
    fixture.serve_sodium();

    let result = fixture
        .provider
        .resolve_install_plan(params("sodium", ResolveTarget::New), &|_| {})
        .await;

    assert!(matches!(
        result,
        Err(InstanceError::ContentProviderError {
            reason: ContentProviderRejection::NotAModpack { .. }
        })
    ));
}

#[tokio::test]
async fn should_plan_a_modpack_from_its_mrpack_when_the_target_is_a_new_instance() {
    let fixture = Fixture::new();
    fixture.serve_pack();

    let plan = fixture
        .provider
        .resolve_install_plan(params("pack", ResolveTarget::New), &|_| {})
        .await
        .unwrap();

    let InstallTarget::New(new_instance) = &plan.target else {
        panic!("a new instance expected: {:?}", plan.target)
    };
    assert_eq!(new_instance.name.as_str(), "Pack");
    assert_eq!(new_instance.game_version, "1.21.4");
    assert_eq!(new_instance.mod_loader, ModLoader::NeoForge);
    assert_eq!(
        new_instance.loader_version,
        Some(LoaderVersionPreference::Exact(
            LoaderVersionId::from_static("21.4.10")
        ))
    );
    assert_eq!(
        new_instance.pack_info,
        Some(PackInfo {
            provider_id: ModrinthContentProvider::provider_id(),
            modpack_id: ContentId::try_from("PACKID00").unwrap(),
            version_id: "PACKV002".to_owned(),
        })
    );

    let paths: Vec<_> = plan
        .files
        .iter()
        .map(|f| f.relative_path.as_str())
        .collect();
    assert_eq!(paths, ["mods/sodium.jar", "mods/server-only.jar"]);
    assert_eq!(plan.files[1].side, FileSide::Server);
    assert!(matches!(
        &plan.files[0].source,
        ContentSource::Direct { identity: Some(identity), .. } if identity.content_id == ContentId::try_from("AANobbMI").unwrap()
    ));

    let [
        OverrideSource {
            location:
                OverrideLocation::Archive {
                    archive_path,
                    subdir,
                },
            side: FileSide::Both,
        },
        ..,
    ] = &plan.overrides[..]
    else {
        panic!("archive overrides expected: {:?}", plan.overrides)
    };
    assert_eq!(subdir, "overrides");
    let archive_path = archive_path.to_path_buf();
    assert!(archive_path.starts_with(fixture.location_info.cache_dir()));
    assert!(archive_path.is_file());
    // The sides' own directories are layered over it, from the same archive.
    assert_eq!(plan.overrides.len(), 3);
}

#[tokio::test]
async fn should_refuse_a_modpack_when_its_mrpack_is_larger_than_the_limit() {
    let limit = mrpack().len() as u64 - 1;
    let fixture = Fixture::with_max_mrpack_bytes(limit);
    fixture.serve_pack();

    let err = fixture
        .provider
        .resolve_install_plan(params("pack", ResolveTarget::New), &|_| {})
        .await
        .unwrap_err();

    assert!(
        matches!(
            &err,
            InstanceError::ContentDownloadError(ContentDownloadFailure::Download { source, .. })
                if matches!(
                    source.downcast_ref::<RequestError>(),
                    Some(RequestError::TooLarge { limit: l }) if *l == limit
                )
        ),
        "{err:?}"
    );
    let cache = fixture.location_info.cache_dir().join("modrinth/mrpack");
    assert!(!cache.exists() || std::fs::read_dir(cache).unwrap().next().is_none());
}

fn age(path: &std::path::Path, days: u64) {
    std::fs::File::options()
        .write(true)
        .open(path)
        .unwrap()
        .set_modified(std::time::SystemTime::now() - std::time::Duration::from_secs(days * 86_400))
        .unwrap();
}

/// The archive a plan points at survives the cleaning of the cache, however old it was; an
/// archive nobody used for long goes, and nothing outside the archive directory is touched.
#[tokio::test]
async fn should_clear_stale_archives_when_the_plan_points_at_a_fresh_one() {
    let fixture = Fixture::new();
    fixture.serve_pack();
    let plan = || {
        fixture
            .provider
            .resolve_install_plan(params("pack", ResolveTarget::New), &|_| {})
    };

    let first = plan().await.unwrap();
    let OverrideLocation::Archive { archive_path, .. } = &first.overrides[0].location else {
        panic!("archive overrides expected")
    };
    let archive_path = &archive_path.to_path_buf();
    let dir = archive_path.parent().unwrap();
    let stale = dir.join("stale.mrpack");
    std::fs::write(&stale, b"old").unwrap();
    age(&stale, 30);
    let elsewhere = fixture
        .location_info
        .cache_dir()
        .join("modrinth")
        .join("old.mrpack");
    std::fs::write(&elsewhere, b"not ours").unwrap();
    age(&elsewhere, 30);
    age(archive_path, 30);

    let second = plan().await.unwrap();

    assert_eq!(second.overrides, first.overrides);
    assert!(archive_path.is_file());
    assert!(!stale.exists());
    assert!(elsewhere.is_file());
    // Served from the cache: not downloaded a second time.
    assert_eq!(fixture.http.requests_to(PACK_URL), 1);
}

/// A pack whose newest version is a beta (`PACKV003`), after a release (`PACKV002`).
fn serve_pack_with_newer_beta(fixture: &Fixture) {
    let mrpack = mrpack();
    let mut beta = version(
        "PACKV003",
        "PACKID00",
        &["1.21.1"],
        &["neoforge"],
        file(PACK_URL, "pack.mrpack", &mrpack),
    );
    beta["version_type"] = json!("beta");
    beta["date_published"] = json!("2024-06-01T00:00:00Z");
    fixture.http.serve_json(
        &format!("{API}/project/pack"),
        &project("PACKID00", "pack", "modpack"),
    );
    fixture.http.serve_json(
        &format!("{API}/project/PACKID00/version"),
        &json!([
            beta,
            version(
                "PACKV002",
                "PACKID00",
                &["1.21.1"],
                &["neoforge"],
                file(PACK_URL, "pack.mrpack", &mrpack),
            )
        ]),
    );
    fixture.http.serve(PACK_URL, mrpack);
}

/// Installed without a version asked for, a pack gets its newest release, as a mod does.
#[tokio::test]
async fn should_install_the_newest_release_of_a_pack_when_a_newer_beta_exists() {
    let fixture = Fixture::new();
    serve_pack_with_newer_beta(&fixture);

    let plan = fixture
        .provider
        .resolve_install_plan(params("pack", ResolveTarget::New), &|_| {})
        .await
        .unwrap();

    let InstallTarget::New(new_instance) = plan.target else {
        panic!("a new instance expected")
    };
    assert_eq!(new_instance.pack_info.unwrap().version_id, "PACKV002");
}

async fn describe_pack_update(fixture: &Fixture, installed: &str) -> Option<ContentVersionId> {
    fixture
        .provider
        .resolve_pack_metadata(PackSource::Content {
            content_id: ContentId::try_from("pack").unwrap(),
            version: None,
            installed_version: Some(installed.try_into().unwrap()),
        })
        .await
        .unwrap()
        .version_id
}

/// A check for updates of a release does not offer a newer beta: the installed release is the
/// answer, the same id as installed — no update.
#[tokio::test]
async fn should_not_offer_a_beta_when_the_installed_version_is_a_release() {
    let fixture = Fixture::new();
    serve_pack_with_newer_beta(&fixture);

    let offered = describe_pack_update(&fixture, "PACKV002").await;

    assert_eq!(offered.as_deref(), Some("PACKV002"));
}

/// A beta of a pack follows betas, and is not rolled back to the older release.
#[tokio::test]
async fn should_keep_the_newest_beta_of_a_pack_when_the_newest_release_is_older() {
    let fixture = Fixture::new();
    serve_pack_with_newer_beta(&fixture);

    let offered = describe_pack_update(&fixture, "PACKV003").await;

    assert_eq!(offered.as_deref(), Some("PACKV003"));
}

/// A mod version as the API lists it, of a kind and a publication day of 2024.
fn mod_version(id: &str, game_version: &str, version_type: &str, day: u32) -> Value {
    let mut version = version(
        id,
        "AANobbMI",
        &[game_version],
        &["fabric"],
        file(SODIUM_URL, "sodium.jar", b"sodium"),
    );
    version["version_type"] = json!(version_type);
    version["date_published"] = json!(format!("2024-01-{day:02}T00:00:00Z"));
    version
}

async fn resolve_sodium(versions: Value, installed: &str) -> String {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/project/sodium"),
        &project("AANobbMI", "sodium", "mod"),
    );
    fixture
        .http
        .serve_json(&format!("{API}/project/AANobbMI/version"), &versions);

    let plan = fixture
        .provider
        .resolve_install_plan(
            ResolveInstallPlanParams {
                installed_version: Some(installed.try_into().unwrap()),
                ..params("sodium", existing_fabric())
            },
            &|_| {},
        )
        .await
        .unwrap();
    let [entry] = &plan.files[..] else {
        panic!("one file expected: {:?}", plan.files)
    };
    let ContentSource::Direct {
        identity: Some(identity),
        ..
    } = &entry.source
    else {
        panic!(
            "a direct file with its identity expected: {:?}",
            entry.source
        )
    };

    identity.version.to_string()
}

/// An installed version made for another game version cannot stay: the newest fitting version
/// of its channel is taken, even an older one.
#[tokio::test]
async fn should_replace_an_installed_mod_when_it_no_longer_fits_the_game() {
    let versions = json!([
        mod_version("BETA0001", "1.21.1", "beta", 1),
        mod_version("RELEASE0", "1.21.1", "release", 0),
        mod_version("BETA0009", "1.20.1", "beta", 9),
    ]);

    assert_eq!(resolve_sodium(versions, "BETA0009").await, "BETA0001");
}

/// An update of the pack: the plan moves the instance to the game of the new version, and the
/// archive already in the cache is not downloaded again.
#[tokio::test]
async fn should_move_the_instance_to_the_game_of_the_pack_when_the_pack_is_updated() {
    let fixture = Fixture::new();
    fixture.serve_pack();
    fixture
        .provider
        .resolve_install_plan(params("pack", ResolveTarget::New), &|_| {})
        .await
        .unwrap();

    let plan = fixture
        .provider
        .resolve_install_plan(params("pack", existing_fabric()), &|_| {})
        .await
        .unwrap();

    assert_eq!(
        plan.target,
        InstallTarget::Existing {
            instance_id: InstanceId::try_from("instance").unwrap(),
            game: Some(InstanceGame {
                game_version: GameVersion::from_static("1.21.4"),
                mod_loader: ModLoader::NeoForge,
                loader_version: Some(LoaderVersionPreference::Exact(
                    LoaderVersionId::from_static("21.4.10")
                )),
            }),
        }
    );
    assert_eq!(fixture.http.requests_to(PACK_URL), 1);
}

#[tokio::test]
async fn should_resolve_a_ref_to_the_primary_file_when_the_version_has_several() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/version/IZskON6d"),
        &version(
            "IZskON6d",
            "AANobbMI",
            &["1.21.1"],
            &["fabric"],
            file(SODIUM_URL, "sodium.jar", b"sodium"),
        ),
    );

    let resolved = fixture
        .provider
        .resolve_file(
            &ContentId::try_from("AANobbMI").unwrap(),
            Some(&ContentVersionId::try_from("IZskON6d").unwrap()),
            &GameVersion::from_static("1.21.1"),
            Some("fabric"),
        )
        .await
        .unwrap();

    assert_eq!(
        resolved.version,
        ContentVersionId::try_from("IZskON6d").unwrap()
    );
    assert_eq!(resolved.url.as_str(), SODIUM_URL);
    assert_eq!(resolved.file_name, "sodium.jar");
    assert_eq!(
        resolved.hash,
        Some(FileHash::new(HashAlgorithm::Sha512, sha512_hex(b"sodium")).unwrap())
    );
    assert_eq!(resolved.name.as_deref(), Some("Version IZskON6d"));
}

/// A slug names the project as well as its id does.
#[tokio::test]
async fn should_resolve_a_ref_to_a_version_of_its_project_when_given_a_slug() {
    let fixture = Fixture::new();
    fixture.serve_sodium();
    fixture.http.serve_json(
        &format!("{API}/version/IZskON6d"),
        &version(
            "IZskON6d",
            "AANobbMI",
            &["1.21.1"],
            &["fabric"],
            file(SODIUM_URL, "sodium.jar", b"sodium"),
        ),
    );

    let resolved = fixture
        .provider
        .resolve_file(
            &ContentId::try_from("sodium").unwrap(),
            Some(&ContentVersionId::try_from("IZskON6d").unwrap()),
            &GameVersion::from_static("1.21.1"),
            Some("fabric"),
        )
        .await
        .unwrap();

    assert_eq!(
        resolved.version,
        ContentVersionId::try_from("IZskON6d").unwrap()
    );
}

/// A version of another project would be recorded as the wrong content.
#[tokio::test]
async fn should_refuse_a_version_when_it_belongs_to_another_project() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/version/IZskON6d"),
        &version(
            "IZskON6d",
            "AANobbMI",
            &["1.21.1"],
            &["fabric"],
            file(SODIUM_URL, "sodium.jar", b"sodium"),
        ),
    );

    fixture.http.serve_json(
        &format!("{API}/project/P7dR8mSH"),
        &project("P7dR8mSH", "lithium", "mod"),
    );

    let result = fixture
        .provider
        .resolve_file(
            &ContentId::try_from("P7dR8mSH").unwrap(),
            Some(&ContentVersionId::try_from("IZskON6d").unwrap()),
            &GameVersion::from_static("1.21.1"),
            Some("fabric"),
        )
        .await;

    assert!(matches!(
        result,
        Err(InstanceError::ContentProviderError {
            reason: ContentProviderRejection::VersionOfAnotherContent { .. }
        })
    ));
}

/// A check for updates asks for the newest version: answered from the API, without
/// downloading the archive.
#[tokio::test]
async fn should_describe_a_pack_without_downloading_it_when_it_is_on_modrinth() {
    let fixture = Fixture::new();
    fixture.serve_pack();

    let metadata = fixture
        .provider
        .resolve_pack_metadata(PackSource::Content {
            content_id: ContentId::try_from("pack").unwrap(),
            version: None,
            installed_version: None,
        })
        .await
        .unwrap();

    assert_eq!(metadata.version_id.as_deref(), Some("PACKV002"));
    assert_eq!(metadata.name, "PACK");
    assert_eq!(metadata.game_version, "1.21.1");
    assert_eq!(metadata.mod_loader, ModLoader::NeoForge);
    assert_eq!(fixture.http.requests_to(PACK_URL), 0);
}

/// A pack on Modrinth with one version, listed for `game_versions`.
fn serve_pack_for(fixture: &Fixture, game_versions: &[&str]) {
    let mrpack = mrpack();
    fixture.http.serve_json(
        &format!("{API}/project/pack"),
        &project("PACKID00", "pack", "modpack"),
    );
    fixture.http.serve_json(
        &format!("{API}/project/PACKID00/version"),
        &json!([version(
            "PACKV002",
            "PACKID00",
            game_versions,
            &["neoforge"],
            file(PACK_URL, "pack.mrpack", &mrpack),
        )]),
    );
}

async fn describe_pack(fixture: &Fixture) -> Result<PackMetadata, InstanceError> {
    fixture
        .provider
        .resolve_pack_metadata(PackSource::Content {
            content_id: ContentId::try_from("pack").unwrap(),
            version: None,
            installed_version: None,
        })
        .await
}

#[tokio::test]
async fn should_take_the_first_valid_game_version_when_a_pack_lists_invalid_ones_first() {
    let fixture = Fixture::new();
    serve_pack_for(&fixture, &["../x", "", "1.21.4", "1.21.1"]);

    let metadata = describe_pack(&fixture).await.unwrap();

    assert_eq!(metadata.game_version, "1.21.4");
}

#[tokio::test]
async fn should_fail_to_describe_a_pack_when_none_of_its_game_versions_is_valid() {
    let fixture = Fixture::new();
    serve_pack_for(&fixture, &["../x", "1.21;rm"]);

    let result = describe_pack(&fixture).await;

    assert!(
        matches!(
            result,
            Err(InstanceError::ContentProviderError {
                reason: ContentProviderRejection::NoGameVersion { .. }
            })
        ),
        "{result:?}"
    );
}

#[tokio::test]
async fn should_describe_a_pack_from_its_index_when_given_a_url() {
    let fixture = Fixture::new();
    fixture.serve_pack();

    let metadata = fixture
        .provider
        .resolve_pack_metadata(PackSource::Url(HttpsUrl::parse(PACK_URL).unwrap()))
        .await
        .unwrap();

    assert_eq!(metadata.name, "Pack");
    assert_eq!(metadata.version_id.as_deref(), Some("PACKV002"));
    assert_eq!(metadata.loader_version.as_deref(), Some("21.4.10"));
    assert_eq!(metadata.file_count, Some(2));
}

fn ids<T: TryFrom<String>>(ids: &[&str]) -> Vec<T>
where
    T::Error: std::fmt::Debug,
{
    ids.iter()
        .map(|&id| T::try_from(id.to_owned()).unwrap())
        .collect()
}

#[tokio::test]
async fn should_describe_the_projects_modrinth_knows_when_asked_for_their_metadata() {
    let fixture = Fixture::new();
    let mut fabric_api = project("P7dR8mSH", "fabric-api", "mod");
    fabric_api["icon_url"] = Value::Null;
    fabric_api["description"] = json!("");
    fixture.http.serve_json(
        &format!("{API}/projects"),
        &json!([fabric_api, project("AANobbMI", "sodium", "mod")]),
    );

    let mut metadata = fixture
        .provider
        .get_contents_metadata(&ids(&["sodium", "P7dR8mSH", "unknown"]))
        .await
        .unwrap();
    metadata.sort_by(|a, b| a.content_id.cmp(&b.content_id));

    // Keyed by the project's id, even when asked by its slug.
    assert_eq!(
        metadata,
        [
            ContentMetadata {
                content_id: ContentId::try_from("AANobbMI").unwrap(),
                slug: "sodium".into(),
                name: "SODIUM".into(),
                author: None,
                author_ref: Some("team:team".into()),
                icon_url: Some(HttpsUrl::parse("https://cdn.modrinth.com/icon.png").unwrap()),
            },
            ContentMetadata {
                content_id: ContentId::try_from("P7dR8mSH").unwrap(),
                slug: "fabric-api".into(),
                name: "FABRIC-API".into(),
                author: None,
                author_ref: Some("team:team".into()),
                icon_url: None,
            },
        ]
    );
    assert_eq!(
        fixture.http.projects_batches(),
        [ids::<String>(&["sodium", "P7dR8mSH", "unknown"])]
    );
    // The authors are asked apart.
    assert!(fixture.http.batches(&format!("{API_V3}/teams")).is_empty());
}

#[tokio::test]
async fn should_skip_a_malformed_project_and_return_the_rest_when_asked_for_metadata() {
    let fixture = Fixture::new();
    let mut broken = project("BROKEN00", "broken", "mod");
    broken["title"] = Value::Null;
    fixture.http.serve_json(
        &format!("{API}/projects"),
        &json!([broken, project("AANobbMI", "sodium", "mod")]),
    );

    let metadata = fixture
        .provider
        .get_contents_metadata(&ids(&["broken", "sodium"]))
        .await
        .unwrap();

    let found: Vec<_> = metadata
        .iter()
        .map(|item| item.content_id.as_str())
        .collect();
    assert_eq!(found, ["AANobbMI"]);
}

/// An icon is only shown: one that is not `https` costs the project its icon, not its name.
#[tokio::test]
async fn should_describe_a_project_without_its_icon_when_the_icon_is_not_https() {
    let fixture = Fixture::new();
    let mut sodium = project("AANobbMI", "sodium", "mod");
    sodium["icon_url"] = json!("http://cdn.modrinth.com/icon.png");
    fixture
        .http
        .serve_json(&format!("{API}/projects"), &json!([sodium]));

    let metadata = fixture
        .provider
        .get_contents_metadata(&ids(&["AANobbMI"]))
        .await
        .unwrap();

    assert_eq!(metadata.len(), 1);
    assert_eq!(metadata[0].name, "SODIUM");
    assert_eq!(metadata[0].icon_url, None);
}

#[tokio::test]
async fn should_fail_the_authors_when_a_team_member_is_malformed() {
    let fixture = Fixture::new();
    // A partial answer would leave the project without author for days.
    fixture.http.serve_json(
        &format!("{API_V3}/teams"),
        &json!([[
            { "team_id": "team1", "is_owner": null },
            team_member("team1", "owner", true),
        ]]),
    );

    let result = fixture.provider.get_authors(&ids(&["team:team1"])).await;

    assert!(matches!(
        result,
        Err(InstanceError::ContentProviderError {
            reason: ContentProviderRejection::Request(_)
        })
    ));
}

#[tokio::test]
async fn should_fail_the_authors_when_an_organization_is_malformed() {
    let fixture = Fixture::new();
    // A partial answer would leave the project without author for days.
    fixture.http.serve_json(
        &format!("{API_V3}/organizations"),
        &json!([
            { "id": "org1", "slug": "org", "name": null, "team_id": "orgteam" },
            { "id": "org2", "slug": "other", "name": "Other", "team_id": "otherteam" },
        ]),
    );

    let result = fixture
        .provider
        .get_authors(&ids(&["organization:org1"]))
        .await;

    assert!(matches!(
        result,
        Err(InstanceError::ContentProviderError {
            reason: ContentProviderRejection::Request(_)
        })
    ));
}

#[tokio::test]
async fn should_ask_in_batches_and_list_each_project_once_when_given_many_ids() {
    let fixture = Fixture::new();
    // Every batch answers with the same project: asked by id and by slug, it comes back twice.
    fixture.http.serve_json(
        &format!("{API}/projects"),
        &json!([project("AANobbMI", "sodium", "mod")]),
    );
    let mut asked: Vec<ContentId> = (0..250)
        .map(|i| ContentId::try_from(format!("id{i}")).unwrap())
        .collect();
    asked.extend(ids(&["id0", "id1"]));

    let metadata = fixture
        .provider
        .get_contents_metadata(&asked)
        .await
        .unwrap();

    assert_eq!(metadata.len(), 1);
    let batches = fixture.http.projects_batches();
    assert_eq!(batches.len(), 3);
    assert!(batches.iter().all(|batch| batch.len() <= 100));
    let mut all: Vec<String> = batches.into_iter().flatten().collect();
    all.sort();
    let mut expected: Vec<String> = (0..250).map(|i| format!("id{i}")).collect();
    expected.sort();
    assert_eq!(all, expected, "each id asked exactly once");
}

#[tokio::test]
async fn should_ask_nothing_when_given_no_ids() {
    let fixture = Fixture::new();

    let metadata = fixture.provider.get_contents_metadata(&[]).await.unwrap();

    assert!(metadata.is_empty());
    assert!(fixture.http.requests.lock().unwrap().is_empty());
}

#[tokio::test]
async fn should_fail_when_a_batch_cannot_be_fetched() {
    let fixture = Fixture::new();

    let result = fixture
        .provider
        .get_contents_metadata(&ids(&["AANobbMI"]))
        .await;

    assert!(matches!(
        result,
        Err(InstanceError::ContentProviderError {
            reason: ContentProviderRejection::Request(_)
        })
    ));
}

fn team_member(team_id: &str, username: &str, is_owner: bool) -> Value {
    json!({
        "team_id": team_id, "role": "Developer", "is_owner": is_owner, "accepted": true,
        "ordering": 0, "user": { "id": format!("u-{username}"), "username": username, "name": null }
    })
}

#[tokio::test]
async fn should_ref_the_organization_or_else_the_team_as_author_when_asked_for_metadata() {
    let fixture = Fixture::new();
    let mut by_team = project("TEAMPROJ", "by-team", "mod");
    by_team["team"] = json!("team1");
    let mut by_organization = project("ORGPROJ0", "by-organization", "mod");
    by_organization["team"] = json!("team2");
    by_organization["organization"] = json!("org1");
    fixture.http.serve_json(
        &format!("{API}/projects"),
        &json!([by_team, by_organization]),
    );

    let metadata = fixture
        .provider
        .get_contents_metadata(&ids(&["TEAMPROJ", "ORGPROJ0"]))
        .await
        .unwrap();

    let refs: HashMap<_, _> = metadata
        .into_iter()
        .map(|item| (item.content_id, (item.author, item.author_ref)))
        .collect();
    assert_eq!(
        refs[&ContentId::try_from("TEAMPROJ").unwrap()],
        (None, Some("team:team1".into()))
    );
    // The team of a project an organization owns is not its author.
    assert_eq!(
        refs[&ContentId::try_from("ORGPROJ0").unwrap()],
        (None, Some("organization:org1".into()))
    );
}

#[tokio::test]
async fn should_name_the_owner_or_the_organization_when_asked_for_authors() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API_V3}/teams"),
        &json!([[
            team_member("team1", "helper", false),
            team_member("team1", "owner", true),
        ]]),
    );
    fixture.http.serve_json(
        &format!("{API_V3}/organizations"),
        &json!([{ "id": "org1", "slug": "org", "name": "Org Name", "team_id": "orgteam" }]),
    );

    let mut authors = fixture
        .provider
        .get_authors(&ids(&[
            "team:team1",
            "organization:org1",
            "team:gone",
            "team:team1",
            "bogus",
        ]))
        .await
        .unwrap();
    authors.sort_by(|a, b| a.author_ref.cmp(&b.author_ref));

    // A team Modrinth did not list and a ref of no known kind are left out.
    assert_eq!(
        authors,
        [
            ContentAuthor {
                author_ref: "organization:org1".into(),
                name: "Org Name".into(),
            },
            ContentAuthor {
                author_ref: "team:team1".into(),
                name: "owner".into(),
            },
        ]
    );
    let mut teams = fixture.http.batches(&format!("{API_V3}/teams"));
    for batch in &mut teams {
        batch.sort();
    }
    assert_eq!(teams, [ids::<String>(&["gone", "team1"])]);
    assert_eq!(
        fixture.http.batches(&format!("{API_V3}/organizations")),
        [ids::<String>(&["org1"])]
    );
}

#[tokio::test]
async fn should_answer_only_the_refs_with_an_owner_when_a_team_has_none() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API_V3}/teams"),
        &json!([
            [team_member("team1", "owner", true)],
            [team_member("team2", "helper", false)],
        ]),
    );

    let authors = fixture
        .provider
        .get_authors(&ids(&["team:team1", "team:team2", "team:gone"]))
        .await
        .unwrap();

    assert_eq!(
        authors,
        [ContentAuthor {
            author_ref: "team:team1".into(),
            name: "owner".into(),
        }]
    );
}

/// The authors are another request: one that fails costs the projects nothing.
#[tokio::test]
async fn should_describe_the_projects_when_their_owners_cannot_be_fetched() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/projects"),
        &json!([project("AANobbMI", "sodium", "mod")]),
    );

    let metadata = fixture
        .provider
        .get_contents_metadata(&ids(&["AANobbMI"]))
        .await
        .unwrap();
    let authors = fixture
        .provider
        .get_authors(&ids(&[metadata[0].author_ref.as_deref().unwrap()]))
        .await;

    assert_eq!(metadata[0].name, "SODIUM");
    assert!(matches!(
        authors,
        Err(InstanceError::ContentProviderError {
            reason: ContentProviderRejection::Request(_)
        })
    ));
}

#[tokio::test]
async fn should_ask_nothing_when_given_no_author_refs() {
    let fixture = Fixture::new();

    let authors = fixture.provider.get_authors(&[]).await.unwrap();

    assert!(authors.is_empty());
    assert!(fixture.http.requests.lock().unwrap().is_empty());
}

fn version_metadata(id: &str, version_number: &str, name: &str) -> Value {
    json!({
        "id": id, "project_id": "AANobbMI", "author_id": "DzLrfrbK", "featured": false,
        "name": name, "version_number": version_number, "changelog": null,
        "changelog_url": null, "date_published": "2024-04-29T15:59:42.831851Z",
        "downloads": 1, "version_type": "release", "status": "listed",
        "requested_status": null, "game_versions": ["1.21.1"], "loaders": ["fabric"],
        "files": [], "dependencies": []
    })
}

#[tokio::test]
async fn should_describe_the_versions_modrinth_knows_when_asked_for_their_metadata() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/versions"),
        &json!([
            version_metadata("IZskON6d", "mc1.20.6-0.5.8", "Sodium 0.5.8"),
            version_metadata("NOTITLE0", "1.0.0", ""),
            // An entry of a shape not expected is left out, not the whole answer.
            { "id": "ODDONE00" },
        ]),
    );

    let mut metadata = fixture
        .provider
        .get_versions_metadata(&ids(&["IZskON6d", "NOTITLE0", "ODDONE00", "unknown"]))
        .await
        .unwrap();
    metadata.sort_by(|a, b| a.version_id.cmp(&b.version_id));

    assert_eq!(
        metadata,
        [
            ContentVersionMetadata {
                version_id: ContentVersionId::try_from("IZskON6d").unwrap(),
                version_number: "mc1.20.6-0.5.8".into(),
                name: Some("Sodium 0.5.8".into()),
            },
            ContentVersionMetadata {
                version_id: ContentVersionId::try_from("NOTITLE0").unwrap(),
                version_number: "1.0.0".into(),
                name: None,
            },
        ]
    );
    assert_eq!(
        fixture.http.batches(&format!("{API}/versions")),
        [ids::<String>(&[
            "IZskON6d", "NOTITLE0", "ODDONE00", "unknown"
        ])]
    );
}

#[tokio::test]
async fn should_identify_files_in_one_request_when_asked_by_their_hashes() {
    let fixture = Fixture::new();
    let sha1s: Vec<_> = (0..250)
        .map(|i| FileHash::new(HashAlgorithm::Sha1, format!("{i:040x}")).unwrap())
        .collect();
    let sha512 = FileHash::new(HashAlgorithm::Sha512, "a".repeat(128)).unwrap();
    let hashes = |sha1: &FileHash| json!({ "sha1": sha1.hex(), "sha512": sha512.hex() });
    let mut version = version_metadata("IZskON6d", "mc1.20.6-0.5.8", "Sodium 0.5.8");
    version["files"] = json!([
        { "hashes": hashes(&sha1s[7]), "file_type": null },
        { "hashes": hashes(&sha1s[9]), "file_type": "sources-jar" },
    ]);
    fixture.http.serve_json(
        &format!("{API}/version_files"),
        &json!({
            sha1s[7].hex(): version,
            // An entry of a shape not expected is left out, not the whole answer.
            sha1s[8].hex(): { "id": "ODDONE00" },
            sha1s[9].hex(): version,
        }),
    );

    let identified = fixture.provider.identify_files(&sha1s).await.unwrap();

    assert_eq!(
        identified,
        HashMap::from([(
            sha1s[7].clone(),
            PublishedFile {
                identity: ContentIdentity {
                    platform: PlatformId::try_from("modrinth").unwrap(),
                    content_id: ContentId::try_from("AANobbMI").unwrap(),
                    version: ContentVersionId::try_from("IZskON6d").unwrap(),
                },
                loaders: vec![ModLoader::Fabric],
                hashes: vec![sha1s[7].clone(), sha512],
            }
        )])
    );
    let digests: Vec<_> = sha1s.iter().map(FileHash::hex).collect();
    assert_eq!(
        *fixture.http.posted.lock().unwrap(),
        [json!({ "hashes": digests, "algorithm": "sha1" })]
    );
}

#[tokio::test]
async fn should_ask_for_versions_in_batches_of_each_id_once_when_given_many() {
    let fixture = Fixture::new();
    fixture
        .http
        .serve_json(&format!("{API}/versions"), &json!([]));
    let mut asked: Vec<ContentVersionId> = (0..250)
        .map(|i| ContentVersionId::try_from(format!("v{i}")).unwrap())
        .collect();
    asked.extend(ids(&["v0", "v1"]));

    let metadata = fixture
        .provider
        .get_versions_metadata(&asked)
        .await
        .unwrap();

    assert!(metadata.is_empty());
    let batches = fixture.http.batches(&format!("{API}/versions"));
    assert_eq!(batches.len(), 3);
    assert!(batches.iter().all(|batch| batch.len() <= 100));
    let mut all: Vec<String> = batches.into_iter().flatten().collect();
    all.sort();
    let mut expected: Vec<String> = (0..250).map(|i| format!("v{i}")).collect();
    expected.sort();
    assert_eq!(all, expected, "each id asked exactly once");
}

#[tokio::test]
async fn should_fail_when_a_batch_of_versions_cannot_be_fetched() {
    let fixture = Fixture::new();

    let empty = fixture.provider.get_versions_metadata(&[]).await.unwrap();
    let result = fixture
        .provider
        .get_versions_metadata(&ids(&["IZskON6d"]))
        .await;

    assert!(empty.is_empty());
    assert!(matches!(
        result,
        Err(InstanceError::ContentProviderError {
            reason: ContentProviderRejection::Request(_)
        })
    ));
}

#[tokio::test]
async fn should_give_the_whole_version_with_its_changelog_and_files_when_asked_for_one() {
    let fixture = Fixture::new();
    let mut body = version(
        "IZskON6d",
        "AANobbMI",
        &["1.21.1"],
        &["fabric"],
        file(SODIUM_URL, "sodium.jar", b"jar"),
    );
    body["changelog"] = json!("Fixed a crash.");
    body["dependencies"] = json!([
        { "project_id": "P7dR8mSH", "version_id": null, "file_name": null, "dependency_type": "required" }
    ]);
    fixture
        .http
        .serve_json(&format!("{API}/version/IZskON6d"), &body);

    let version = fixture
        .provider
        .get_version(&ContentVersionId::try_from("IZskON6d").unwrap())
        .await
        .unwrap();

    assert_eq!(version.changelog.as_deref(), Some("Fixed a crash."));
    assert_eq!(version.dependencies.len(), 1);
    assert_eq!(
        version.files,
        [ContentVersionFile {
            file_name: "sodium.jar".into(),
            size: 3,
            primary: true,
        }]
    );
}

#[tokio::test]
async fn should_fail_to_give_a_version_when_modrinth_does_not_know_it() {
    let fixture = Fixture::new();

    let result = fixture
        .provider
        .get_version(&ContentVersionId::try_from("unknown0").unwrap())
        .await;

    assert!(result.is_err());
}

#[tokio::test]
async fn should_answer_for_the_named_version_alone_when_checking_compatibility() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/project/sodium"),
        &project("AANobbMI", "sodium", "mod"),
    );
    fixture.http.serve_json(
        &format!("{API}/project/AANobbMI/version"),
        &json!([
            version(
                "FABRIC01",
                "AANobbMI",
                &["1.21.1"],
                &["fabric"],
                file(SODIUM_URL, "sodium.jar", b"sodium"),
            ),
            version(
                "DATAPACK",
                "AANobbMI",
                &["1.21.1"],
                &["datapack"],
                file(SODIUM_URL, "sodium.zip", b"sodium"),
            ),
        ]),
    );
    let instance = InstanceBuilder::new(
        InstanceId::try_from("forge").unwrap(),
        InstanceName::parse("Forge").unwrap(),
        GameVersion::from_static("1.21.1"),
        ModLoader::Forge,
    )
    .build();
    let mut params = ContentCompatibilityCheckParams {
        provider_id: ProviderId::from_parts("plugin", "modrinth").unwrap(),
        content_item: sodium_item(),
        version_id: None,
    };

    for (content_type, asked, expected) in [
        (ContentType::Mod, None, true),
        (ContentType::Mod, Some("FABRIC01"), false),
        (ContentType::Mod, Some("DATAPACK"), true),
        (ContentType::DataPack, None, true),
        // A named version is judged by itself, whatever it was asked as.
        (ContentType::DataPack, Some("FABRIC01"), false),
    ] {
        params.content_item.content_type = content_type;
        params.version_id = asked.map(|id| ContentVersionId::try_from(id).unwrap());

        let result = fixture
            .provider
            .check_compatibility(std::slice::from_ref(&instance), &params)
            .await
            .unwrap();

        assert_eq!(
            result[instance.id()].is_compatible,
            expected,
            "{content_type:?} {asked:?}"
        );
    }
}

/// A fixture of one project with these versions, each `(id, loaders, file name)`.
fn serve_builds(versions: &[(&str, &[&str], &str)]) -> Fixture {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/project/terralith"),
        &project("TERRA001", "terralith", "mod"),
    );
    let versions: Vec<Value> = versions
        .iter()
        .map(|(id, loaders, name)| {
            version(
                id,
                "TERRA001",
                &["1.21.1"],
                loaders,
                file(SODIUM_URL, name, b"terralith"),
            )
        })
        .collect();
    fixture
        .http
        .serve_json(&format!("{API}/project/TERRA001/version"), &json!(versions));
    fixture
}

async fn planned_path(
    fixture: &Fixture,
    content_type: ContentType,
    loader: Option<ModLoader>,
) -> Result<String, InstanceError> {
    let target = ResolveTarget::Existing {
        instance_id: InstanceId::try_from("instance").unwrap(),
        game_version: GameVersion::from_static("1.21.1"),
        loader,
    };
    let plan = fixture
        .provider
        .resolve_install_plan(
            ResolveInstallPlanParams {
                content_type: Some(content_type),
                ..params("terralith", target)
            },
            &|_| {},
        )
        .await?;

    Ok(plan.files[0].relative_path.as_str().to_owned())
}

/// Sodium with these dependencies, as `modrinth` lists them.
fn serve_sodium_with(fixture: &Fixture, dependencies: Value) {
    fixture.serve_sodium();
    let mut sodium = version(
        "IZskON6d",
        "AANobbMI",
        &["1.21.1"],
        &["fabric"],
        file(SODIUM_URL, "sodium.jar", b"sodium"),
    );
    sodium["dependencies"] = dependencies;
    fixture
        .http
        .serve_json(&format!("{API}/project/AANobbMI/version"), &json!([sodium]));
}

#[tokio::test]
async fn should_name_the_dependencies_of_the_version_when_resolving_a_mod() {
    let fixture = Fixture::new();
    serve_sodium_with(
        &fixture,
        json!([
            { "version_id": "FAPIV001", "project_id": "P7dR8mSH", "file_name": null, "dependency_type": "required" },
            { "version_id": null, "project_id": "OPTIFINE", "file_name": null, "dependency_type": "incompatible" }
        ]),
    );

    let plan = fixture
        .provider
        .resolve_install_plan(params("sodium", existing_fabric()), &|_| {})
        .await
        .unwrap();

    assert_eq!(
        plan.files[0].dependencies,
        [
            ContentVersionDependency {
                version_id: Some(ContentVersionId::try_from("FAPIV001").unwrap()),
                content_id: Some(ContentId::try_from("P7dR8mSH").unwrap()),
                file_name: None,
                dependency_type: ContentVersionDependencyType::Required,
            },
            ContentVersionDependency {
                version_id: None,
                content_id: Some(ContentId::try_from("OPTIFINE").unwrap()),
                file_name: None,
                dependency_type: ContentVersionDependencyType::Incompatible,
            },
        ]
    );
}

#[tokio::test]
async fn should_plan_a_mod_when_one_of_its_dependencies_is_malformed() {
    let fixture = Fixture::new();
    serve_sodium_with(
        &fixture,
        json!([
            { "version_id": null, "project_id": "", "file_name": null, "dependency_type": "required" },
            { "version_id": null, "project_id": "P7dR8mSH", "file_name": null, "dependency_type": "required" }
        ]),
    );

    let plan = fixture
        .provider
        .resolve_install_plan(params("sodium", existing_fabric()), &|_| {})
        .await
        .unwrap();

    let named: Vec<_> = plan.files[0]
        .dependencies
        .iter()
        .map(|dependency| dependency.content_id.as_deref())
        .collect();
    assert_eq!(named, [Some("P7dR8mSH")]);
}

/// The files of a resource pack are tagged `minecraft`, never with the loader of the instance.
#[tokio::test]
async fn should_ignore_the_loader_when_resolving_a_resource_pack() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/project/faithful"),
        &project("FAITHFUL", "faithful", "resourcepack"),
    );
    fixture.http.serve_json(
        &format!("{API}/project/FAITHFUL/version"),
        &json!([version(
            "FAITHV01",
            "FAITHFUL",
            &["1.21.1"],
            &["minecraft"],
            file(SODIUM_URL, "faithful.zip", b"faithful"),
        )]),
    );

    let plan = fixture
        .provider
        .resolve_install_plan(params("faithful", existing_fabric()), &|_| {})
        .await
        .unwrap();

    assert_eq!(
        plan.files[0].relative_path.as_str(),
        "resourcepacks/faithful.zip"
    );
}

#[rstest]
#[case::asked_as_datapack(ContentType::DataPack, Some(ModLoader::Fabric), "datapacks/pack.zip")]
#[case::asked_as_mod(ContentType::Mod, Some(ModLoader::Fabric), "mods/mod.jar")]
#[case::no_mod_for_the_loader(ContentType::Mod, Some(ModLoader::Forge), "datapacks/pack.zip")]
#[case::no_loader(ContentType::Mod, None, "datapacks/pack.zip")]
#[tokio::test]
async fn should_put_each_build_in_its_folder_when_a_project_is_a_mod_and_a_datapack(
    #[case] content_type: ContentType,
    #[case] loader: Option<ModLoader>,
    #[case] expected: &str,
) {
    let fixture = serve_builds(&[
        ("MODBUILD", &["fabric"], "mod.jar"),
        ("PACKBUIL", &["datapack"], "pack.zip"),
    ]);

    let path = planned_path(&fixture, content_type, loader).await.unwrap();

    assert_eq!(path, expected);
}

#[rstest]
#[case::asked_as_datapack(ContentType::DataPack, Some(ModLoader::Fabric))]
#[case::another_loader(ContentType::Mod, Some(ModLoader::Forge))]
#[case::no_loader(ContentType::Mod, None)]
#[tokio::test]
async fn should_not_pick_a_jar_tagged_datapack_when_there_is_no_mod_to_fit(
    #[case] content_type: ContentType,
    #[case] loader: Option<ModLoader>,
) {
    let fixture = serve_builds(&[("DUALJAR1", &["fabric", "datapack"], "dual.jar")]);

    let result = planned_path(&fixture, content_type, loader).await;

    assert!(
        matches!(
            result,
            Err(InstanceError::ContentForGameVersionNotFound { .. })
        ),
        "{result:?}"
    );
}

#[rstest]
#[case::zip("dual.zip", "datapacks/dual.zip")]
#[case::jar("dual.jar", "mods/dual.jar")]
#[tokio::test]
async fn should_tell_a_build_tagged_both_ways_by_its_file(
    #[case] file_name: &str,
    #[case] expected: &str,
) {
    let fixture = serve_builds(&[("DUAL0001", &["fabric", "datapack"], file_name)]);

    // Asked as a mod on its own loader, a zip is no mod and is the datapack instead.
    let path = planned_path(&fixture, ContentType::Mod, Some(ModLoader::Fabric))
        .await
        .unwrap();

    assert_eq!(path, expected);
}

#[tokio::test]
async fn should_refuse_the_check_without_a_request_when_the_slug_is_not_an_id() {
    let fixture = Fixture::new();
    let params = ContentCompatibilityCheckParams {
        provider_id: ProviderId::from_parts("plugin", "modrinth").unwrap(),
        content_item: ContentItem {
            slug: "../user/someone".to_owned(),
            ..sodium_item()
        },
        version_id: None,
    };

    let result = fixture.provider.check_compatibility(&[], &params).await;

    assert!(matches!(
        result,
        Err(InstanceError::InvalidContentId { .. })
    ));
    assert_eq!(fixture.http.requests_to(&format!("{API}/user/someone")), 0);
    assert!(fixture.http.full_requests.lock().unwrap().is_empty());
}

fn group_ids(capabilities: &ContentSearchCapabilities) -> Vec<&str> {
    let groups = capabilities.category_groups.iter();
    groups.map(|group| group.id.as_str()).collect()
}

#[tokio::test]
async fn should_ask_for_the_categories_once_when_they_are_cached() {
    let fixture = Fixture::new();
    run_migrations(&fixture.pool).await.unwrap();
    let url = format!("{API}/tag/category");
    fixture.http.serve_json(
        &url,
        &json!([
            { "icon": "<svg/>", "name": "magic", "project_type": "mod", "header": "categories" },
            { "icon": "<svg/>", "name": "bloom", "project_type": "shader", "header": "features" },
        ]),
    );

    let mods = fixture.provider.search_capabilities(ContentType::Mod).await;
    let shaders = fixture
        .provider
        .search_capabilities(ContentType::ShaderPack)
        .await;

    assert_eq!(group_ids(&mods), ["categories"]);
    assert_eq!(group_ids(&shaders), ["features", "loaders"]);
    assert_eq!(fixture.http.requests_to(&url), 1);
}

/// The categories fail while the search itself answers.
#[tokio::test]
async fn should_offer_the_other_filters_and_still_search_when_the_categories_cannot_be_fetched() {
    let fixture = Fixture::new();
    fixture.http.serve_json(
        &format!("{API}/search"),
        &json!({ "hits": [], "offset": 0, "limit": 20, "total_hits": 0 }),
    );

    let capabilities = fixture
        .provider
        .search_capabilities(ContentType::ShaderPack)
        .await;
    let found = fixture
        .provider
        .search(ContentSearchParams {
            content_type: ContentType::ShaderPack,
            provider_id: ModrinthContentProvider::provider_id(),
            page: PageIndex::FIRST,
            page_size: PageSize::parse(20).unwrap(),
            query: None,
            game_versions: None,
            loaders: Vec::new(),
            category_groups: vec![vec!["iris".to_owned()]],
            environments: Vec::new(),
            open_source: false,
            sort: ContentSearchSort::Relevance,
        })
        .await;

    assert!(capabilities.categories_unavailable);
    assert!(capabilities.game_versions && capabilities.open_source);
    assert_eq!(group_ids(&capabilities), ["loaders"]);
    assert!(found.is_ok(), "{found:?}");
}

#[tokio::test]
async fn should_give_up_on_the_categories_when_modrinth_does_not_answer() {
    let fixture = Fixture::new();
    fixture
        .http
        .serve_json(&format!("{API}/tag/category"), &json!([]));
    // Opens the connection of the cache before the clock stops: its timeout would run out at once.
    let answered = fixture.provider.search_capabilities(ContentType::Mod).await;
    fixture.http.hangs.store(true, Ordering::SeqCst);
    tokio::time::pause();

    let given_up = fixture.provider.search_capabilities(ContentType::Mod).await;

    assert!(!answered.categories_unavailable);
    assert!(given_up.categories_unavailable);
}
