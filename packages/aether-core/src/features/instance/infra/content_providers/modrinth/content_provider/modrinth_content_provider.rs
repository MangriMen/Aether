use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;
use futures::{StreamExt, TryStreamExt, stream};
use tracing::warn;

use crate::{
    features::{
        instance::{
            CapabilityId, CapabilityMetadata, ContentAuthor, ContentDownloadFailure, ContentId,
            ContentIdentity, ContentItem, ContentMetadata, ContentPath, ContentProvider,
            ContentProviderCapabilityMetadata, ContentProviderRejection, ContentSearchCapabilities,
            ContentSearchParams, ContentSearchResult, ContentSource, ContentType, ContentVersion,
            ContentVersionId, ContentVersionMetadata, InstallFileEntry, InstallPlan, Instance,
            InstanceError, InstanceId, InvalidContentId, PackInfo, PackMetadata, PackSource,
            PlatformId, PluginId, ProviderId, ReleaseChannel, ResolveInstallPlanParams,
            ResolveTarget, ResolvedFile, VersionRequirements,
            app::{
                ContentCompatibilityCheckParams, ContentCompatibilityResult, DownloadEvent,
                DownloadReport, PublishedFile,
            },
            infra::content_providers::modrinth::api_client::{
                CategoryResponse, File, MODRINTH_API_URL, MODRINTH_API_V3_URL, ModrinthApiClient,
                ProjectMetadataResponse, ProjectResponse, ProjectSearchParams,
                ProjectVersionResponse, ProjectVersionsRequest,
            },
            select_version,
        },
        minecraft::{GameVersion, ModLoader},
        settings::LocationInfo,
    },
    shared::cache::infra::{CachedResource, SqliteCache},
    shared::hash::FileHash,
    shared::io::infra::create_dir_all,
    shared::limits::CATEGORIES_TIMEOUT,
    shared::request_client::{Request, RequestClient, Retries},
    shared::web_url::{HttpsUrl, display_url},
};

use super::{
    mapper::{AuthorRef, organization_ref, team_ref},
    mrpack, mrpack_cache,
    search_capabilities::{CATEGORIES_TTL, categories_key, search_capabilities},
    version_selection::{
        find_best_version, get_first_file_from_project_version, installs_as, is_datapack_build,
        is_version_compatible,
    },
};

/// How many ids one `GET /projects`, `/versions`, `/teams` or `/organizations` asks for: a hundred keep the
/// URL under 2 KB.
const METADATA_BATCH_SIZE: usize = 100;

/// How many of those requests run at once, well inside the API's 300 requests a minute.
const METADATA_CONCURRENCY: usize = 4;

/// `ids` in their first order, each once.
fn unique(ids: impl Iterator<Item = String>) -> Vec<String> {
    let mut seen = HashSet::new();
    ids.filter(|id| seen.insert(id.clone())).collect()
}

/// What `fetch` answers for `ids`, asked [`METADATA_BATCH_SIZE`] ids at a time, up to
/// [`METADATA_CONCURRENCY`] requests at once. Any request that fails fails the whole call.
async fn fetch_batched<'a, T, F, Fut>(ids: &'a [String], fetch: F) -> Result<Vec<T>, InstanceError>
where
    F: Fn(&'a [String]) -> Fut,
    Fut: Future<Output = Result<Vec<T>, ContentProviderRejection>>,
{
    // The requests are made up front: a stream mapping borrowed batches into futures is not
    // `Send` enough for `async_trait`.
    let requests: Vec<_> = ids.chunks(METADATA_BATCH_SIZE).map(fetch).collect();
    let batches: Vec<Vec<T>> = stream::iter(requests)
        .buffer_unordered(METADATA_CONCURRENCY)
        .try_collect()
        .await
        .map_err(api_failure)?;
    Ok(batches.into_iter().flatten().collect())
}

pub struct ModrinthContentProvider<RC> {
    location_info: Arc<LocationInfo>,
    download_client: Arc<RC>,
    api: ModrinthApiClient<RC>,
    capability: ContentProviderCapabilityMetadata,
    cache: CachedResource<SqliteCache>,
    max_mrpack_bytes: u64,
}

impl ModrinthContentProvider<()> {
    pub const ID: &'static str = ProviderId::BUILTIN_PLUGIN_ID;
    pub const CAPABILITY_ID: &'static str = "modrinth";
    /// The platform this provider serves, as [`ContentSource::ProviderRef`] names it.
    ///
    /// [`ContentSource::ProviderRef`]: crate::features::instance::ContentSource::ProviderRef
    pub const PLATFORM: &'static str = "modrinth";

    /// `aether#modrinth`.
    pub fn provider_id() -> ProviderId {
        ProviderId::new(
            PluginId::from_static(Self::ID),
            CapabilityId::from_static(Self::CAPABILITY_ID),
        )
    }
}

impl<RC: RequestClient> ModrinthContentProvider<RC> {
    pub fn new(
        location_info: Arc<LocationInfo>,
        base_headers: Option<reqwest::header::HeaderMap>,
        metadata_client: Arc<RC>,
        download_client: Arc<RC>,
        cache: SqliteCache,
        max_mrpack_bytes: u64,
    ) -> Self {
        let capability = ContentProviderCapabilityMetadata {
            base: CapabilityMetadata {
                id: CapabilityId::from_static(ModrinthContentProvider::CAPABILITY_ID),
                name: "Modrinth".to_string(),
                description: None,
                icon: None,
            },
            platform: Some(PlatformId::from_static(ModrinthContentProvider::PLATFORM)),
        };

        Self {
            download_client,
            api: ModrinthApiClient::new(
                MODRINTH_API_URL.to_string(),
                MODRINTH_API_V3_URL.to_string(),
                base_headers,
                metadata_client,
            ),
            location_info,
            capability,
            cache: CachedResource::new(cache),
            max_mrpack_bytes,
        }
    }

    /// The categories of every project type, from the cache while they are fresh, or when Modrinth
    /// does not answer in time.
    async fn categories(&self) -> Result<Vec<CategoryResponse>, ContentProviderRejection> {
        self.cache
            .get_cached(
                categories_key,
                async {
                    tokio::time::timeout(CATEGORIES_TIMEOUT, self.api.get_categories())
                        .await
                        .map_err(|err| ContentProviderRejection::Request(Arc::new(err)))?
                },
                || "Modrinth categories".to_owned(),
                CATEGORIES_TTL,
            )
            .await
    }

    /// The version of a project to install into an instance running `game_version` with
    /// `loader`, by the release channel from the version `installed` now ([`find_best_version`]).
    pub async fn get_project_version_for_game_version(
        &self,
        project_id: &str,
        game_version: &GameVersion,
        loader: Option<&str>,
        installed: Option<&str>,
    ) -> Result<ProjectVersionResponse, InstanceError> {
        let loaders = loader.map(|l| vec![l.to_owned()]);
        let (versions, installed) = self
            .versions_for(project_id, game_version, loaders, installed)
            .await?;

        find_best_version(&versions, game_version, loader, installed.as_ref(), |_| {
            true
        })
        .cloned()
        .ok_or_else(|| no_version_for(game_version))
    }

    /// The project's versions for `game_version` and any of `loaders`, to choose from, and the
    /// installed one.
    async fn versions_for(
        &self,
        project_id: &str,
        game_version: &GameVersion,
        loaders: Option<Vec<String>>,
        installed: Option<&str>,
    ) -> Result<(Vec<ProjectVersionResponse>, Option<ProjectVersionResponse>), InstanceError> {
        let request_params = ProjectVersionsRequest {
            loaders,
            game_versions: Some(vec![game_version.to_string()]),
            include_changelog: false,
            ..Default::default()
        };

        let versions = self
            .api
            .get_project_versions(project_id, &request_params, Retries::Full)
            .await
            .map_err(api_failure)?;

        let installed = self
            .installed_version(project_id, installed, &versions)
            .await;

        Ok((versions, installed))
    }

    /// The version to install of a project Modrinth calls a mod, which may be a datapack or
    /// both: a datapack when one was `requested`, else the mod for the instance's loader, else
    /// the datapack.
    async fn mod_or_datapack_version(
        &self,
        project_id: &str,
        requested: Option<ContentType>,
        game_version: &GameVersion,
        loader: Option<&str>,
        installed: Option<&str>,
    ) -> Result<ProjectVersionResponse, InstanceError> {
        let datapack = ContentType::DataPack.to_str();
        let mod_loader = loader.filter(|_| requested != Some(ContentType::DataPack));
        let loaders = mod_loader
            .into_iter()
            .chain([datapack])
            .map(str::to_owned)
            .collect();
        let (versions, installed) = self
            .versions_for(project_id, game_version, Some(loaders), installed)
            .await?;

        let best = |loader, wanted: fn(&ProjectVersionResponse) -> bool| {
            find_best_version(&versions, game_version, loader, installed.as_ref(), wanted)
        };
        mod_loader
            .and_then(|loader| best(Some(loader), |version| !is_datapack_build(version)))
            .or_else(|| best(Some(datapack), is_datapack_build))
            .cloned()
            .ok_or_else(|| no_version_for(game_version))
    }

    /// A version of `content_id`, refusing one of another project: a ref or a request naming
    /// a version under the wrong project would record the wrong content for updates.
    ///
    /// `content_id` may be the project's slug, which a version does not carry: the project is
    /// asked for its id then — only for an id that does not match outright.
    async fn version_of(
        &self,
        content_id: &str,
        version_id: &str,
    ) -> Result<ProjectVersionResponse, InstanceError> {
        let version = self
            .api
            .get_project_version(version_id, Retries::Full)
            .await
            .map_err(api_failure)?;

        if version.project_id != content_id
            && self
                .api
                .get_project(content_id, Retries::Full)
                .await
                .map_err(api_failure)?
                .id
                != version.project_id
        {
            return Err(ContentProviderRejection::VersionOfAnotherContent {
                version_id: version_id.to_owned(),
                owner_id: version.project_id,
                content_id: content_id.to_owned(),
            }
            .into());
        }

        Ok(version)
    }

    /// The version of a pack to install, by the release channel from the version `installed`
    /// now ([`select_version`]) — whatever game it is for: a pack describes its game itself, and
    /// an update may move the instance to another one. This is also what a check for updates
    /// reports.
    async fn pack_version_to_install(
        &self,
        project_id: &str,
        installed: Option<&str>,
    ) -> Result<ProjectVersionResponse, InstanceError> {
        let versions = self.pack_versions(project_id).await?;
        let installed = self
            .installed_version(project_id, installed, &versions)
            .await;

        select_version(&versions, installed.as_ref(), ReleaseChannel::default())
            .cloned()
            .ok_or_else(|| no_pack_versions(project_id))
    }

    /// The installed version of a project, to choose the next one from: found among `versions`,
    /// or asked for when it is not one of them (it does not fit the instance any more). One that
    /// cannot be read is as good as none — the choice falls back to the instance's channel, as
    /// for a first install, rather than failing the install.
    async fn installed_version(
        &self,
        project_id: &str,
        installed: Option<&str>,
        versions: &[ProjectVersionResponse],
    ) -> Option<ProjectVersionResponse> {
        let installed = installed?;
        if let Some(version) = versions.iter().find(|version| version.id == installed) {
            return Some(version.clone());
        }

        self.version_of(project_id, installed)
            .await
            .inspect_err(|err| {
                warn!("Installed version {installed} of {project_id} is not readable: {err}");
            })
            .ok()
    }

    async fn pack_versions(
        &self,
        project_id: &str,
    ) -> Result<Vec<ProjectVersionResponse>, InstanceError> {
        self.api
            .get_project_versions(
                project_id,
                &ProjectVersionsRequest::without_changelog(),
                Retries::Full,
            )
            .await
            .map_err(api_failure)
    }

    async fn fetch_version(
        &self,
        version_id: &ContentVersionId,
        retries: Retries,
    ) -> Result<ContentVersion, InstanceError> {
        self.api
            .get_project_version(version_id.as_str(), retries)
            .await
            .map_err(api_failure)?
            .try_into()
            .map_err(InstanceError::from)
    }

    fn primary_file(version: &ProjectVersionResponse) -> Result<&File, InstanceError> {
        get_first_file_from_project_version(version).ok_or_else(|| {
            InstanceError::ContentDownloadError(ContentDownloadFailure::NoFiles {
                version_id: version.id.clone(),
            })
        })
    }

    fn resolved_file(version: &ProjectVersionResponse) -> Result<ResolvedFile, InstanceError> {
        let file = Self::primary_file(version)?;

        Ok(ResolvedFile {
            version: response_id::<ContentVersionId>(&version.id)?,
            url: response_url(&file.url)?,
            hash: Some(mrpack::sha512_of(&file.hashes)?),
            file_name: file.filename.clone(),
            size: u64::try_from(file.size).ok(),
            name: Some(version.name.clone()),
        })
    }

    /// The `.mrpack` of a pack version, downloaded once into the cache and verified. The file
    /// is kept: the plan points at it for its overrides, which the executor reads later. Each
    /// call renews it and clears out the archives nobody has used for long (`mrpack_cache`).
    async fn cached_mrpack(
        &self,
        version: &ProjectVersionResponse,
        report: DownloadReport<'_>,
    ) -> Result<PathBuf, InstanceError> {
        let file = Self::primary_file(version)?;
        if !super::mrpack_cache::is_mrpack(Path::new(&file.filename)) {
            return Err(InstanceError::ContentDownloadError(
                ContentDownloadFailure::NotAModpackFile {
                    file_name: file.filename.clone(),
                },
            ));
        }

        let url = response_url(&file.url)?;
        let hash = mrpack::sha512_of(&file.hashes)?;
        // Named by the hash: the same archive is downloaded once whoever asks for it, and a file
        // gets this name only once verified against it.
        let path = mrpack_cache::mrpack_dir(&self.location_info.cache_dir())
            .join(format!("{}.mrpack", hash.hex()));
        if tokio::fs::try_exists(&path).await.unwrap_or(false) {
            mrpack_cache::touch(&path).await;
            self.prune_mrpack_cache(&path).await;
            return Ok(path);
        }

        if let Some(parent) = path.parent() {
            create_dir_all(parent)
                .await
                .map_err(InstanceError::storage)?;
        }
        if let Ok(size) = u64::try_from(file.size) {
            report(DownloadEvent::Expected(size));
        }
        let on_bytes = |bytes| report(DownloadEvent::Received(bytes));
        self.download_client
            .download_to_file(
                Request::get(url.as_str()).with_hash(hash),
                &path,
                self.max_mrpack_bytes,
                Some(&on_bytes),
            )
            .await
            .map_err(|err| {
                InstanceError::ContentDownloadError(ContentDownloadFailure::download(&url, err))
            })?;
        self.prune_mrpack_cache(&path).await;

        Ok(path)
    }

    /// Clear the cache of archives unused for long, never `current`.
    async fn prune_mrpack_cache(&self, current: &Path) {
        if let Some(dir) = current.parent() {
            mrpack_cache::prune(dir, current, std::time::SystemTime::now()).await;
        }
    }

    async fn resolve_mod_plan(
        &self,
        params: ResolveInstallPlanParams,
        content_type: ContentType,
        project: &ProjectResponse,
    ) -> Result<InstallPlan, InstanceError> {
        let ResolveTarget::Existing {
            game_version,
            loader,
            ..
        } = &params.target
        else {
            return Err(InstanceError::ContentProviderError {
                reason: ContentProviderRejection::NotAModpack {
                    title: project.title.clone(),
                    content_type,
                },
            });
        };

        let loader = loader.as_ref().map(ModLoader::as_str);
        let installed = params.installed_version.as_deref();
        let version = match &params.version {
            Some(version) => self.version_of(&project.id, version).await?,
            None if content_type == ContentType::Mod => {
                self.mod_or_datapack_version(
                    &project.id,
                    params.content_type,
                    game_version,
                    loader,
                    installed,
                )
                .await?
            }
            None => {
                // Not by the loader: the tags of a resource pack or a shader name no mod loader.
                self.get_project_version_for_game_version(
                    &project.id,
                    game_version,
                    None,
                    installed,
                )
                .await?
            }
        };

        let content_type = installs_as(&version, content_type);
        let resolved = Self::resolved_file(&version)?;
        let dependencies = version
            .dependencies
            .iter()
            .filter_map(|dependency| map_or_skip("dependency of", &version.id, dependency.clone()))
            .collect();
        let entry = InstallFileEntry {
            size: resolved.size,
            name: resolved.name,
            metadata: Some(Self::project_metadata(project)?),
            version_metadata: Some(ContentVersionMetadata {
                version_id: response_id::<ContentVersionId>(&version.id)?,
                version_number: version.version_number.clone(),
                name: Some(version.name.clone()).filter(|name| !name.is_empty()),
            }),
            dependencies,
            ..InstallFileEntry::new(
                ContentSource::Direct {
                    url: resolved.url,
                    hash: resolved.hash,
                    identity: Some(ContentIdentity {
                        platform: PlatformId::from_static(ModrinthContentProvider::PLATFORM),
                        content_id: response_id::<ContentId>(&project.id)?,
                        version: resolved.version,
                    }),
                },
                ContentPath::parse(
                    &content_type
                        .get_relative_path(&resolved.file_name)
                        .to_string_lossy(),
                )?,
                content_type,
            )
        };

        Ok(InstallPlan {
            target: params
                .target
                .into_install_target(|| unreachable!("a new instance is refused above")),
            files: vec![entry],
            overrides: Vec::new(),
        })
    }

    /// What the project says about itself, for the cache, as `get_contents_metadata` gives it:
    /// without an author, which is another request an install does not wait for, but with the
    /// ref the next list asks `get_authors` for it by.
    fn project_metadata(project: &ProjectResponse) -> Result<ContentMetadata, InstanceError> {
        ProjectMetadataResponse::from(project)
            .try_into()
            .map_err(InstanceError::from)
    }

    async fn resolve_pack_plan(
        &self,
        params: ResolveInstallPlanParams,
        project: &ProjectResponse,
        report: DownloadReport<'_>,
    ) -> Result<InstallPlan, InstanceError> {
        let version = match &params.version {
            Some(version) => self.version_of(&project.id, version).await?,
            None => {
                self.pack_version_to_install(&project.id, params.installed_version.as_deref())
                    .await?
            }
        };

        let project_id = response_id::<ContentId>(&project.id)?;
        let version_id = response_id::<ContentVersionId>(&version.id)?;
        let archive_path = self.cached_mrpack(&version, report).await?;
        let index = mrpack::read_index_async(&archive_path).await?;

        let metadata = mrpack::pack_metadata(
            &index,
            Some(version_id.clone()),
            display_url("icon of a Modrinth project", project.icon_url.clone()),
        )?;
        let files = mrpack::plan_files(&index)?;
        let target = params.target.into_pack_install_target(&metadata, || {
            Some(PackInfo {
                provider_id: ModrinthContentProvider::provider_id(),
                modpack_id: project_id,
                version_id: version_id.into(),
            })
        })?;

        Ok(InstallPlan {
            target,
            files,
            overrides: mrpack::plan_overrides(&archive_path),
        })
    }

    /// A pack on Modrinth described from the API alone, without downloading its archive: this
    /// is what a check for updates asks, so it stays cheap. The loader version is only in the
    /// archive, and is left out.
    async fn platform_pack_metadata(
        &self,
        content_id: &ContentId,
        version: Option<&ContentVersionId>,
        installed_version: Option<&ContentVersionId>,
    ) -> Result<PackMetadata, InstanceError> {
        let project = self
            .api
            .get_project(content_id, Retries::Full)
            .await
            .map_err(api_failure)?;
        let version = match version {
            Some(version) => self.version_of(&project.id, version.as_str()).await?,
            None => {
                self.pack_version_to_install(
                    &project.id,
                    installed_version.map(ContentVersionId::as_str),
                )
                .await?
            }
        };

        let game_version = GameVersion::parse_list(version.game_versions.clone(), "Modrinth pack")
            .into_iter()
            .next()
            .ok_or_else(|| ContentProviderRejection::NoGameVersion {
                version_id: version.id.clone(),
            })?;
        let mod_loader = [
            ModLoader::Fabric,
            ModLoader::Forge,
            ModLoader::Quilt,
            ModLoader::NeoForge,
        ]
        .into_iter()
        .find(|loader| version.loaders.iter().any(|name| name == loader.as_str()))
        .unwrap_or(ModLoader::Vanilla);

        Ok(PackMetadata {
            name: project.title,
            version_id: Some(response_id::<ContentVersionId>(&version.id)?),
            version_name: Some(version.version_number),
            description: Some(project.description),
            game_version,
            mod_loader,
            loader_version: None,
            file_count: None,
            icon_url: display_url("icon of a Modrinth project", project.icon_url),
        })
    }

    /// A `.mrpack` at a URL, read once and not kept. One on Modrinth's CDN names its version.
    async fn url_pack_metadata(&self, url: &HttpsUrl) -> Result<PackMetadata, InstanceError> {
        let temp_dir = self.location_info.temp_dir();
        create_dir_all(&temp_dir)
            .await
            .map_err(InstanceError::storage)?;
        let path = temp_dir.join(format!("pack-{}.mrpack", uuid::Uuid::new_v4()));

        self.download_client
            .download_to_file(
                Request::get(url.as_str()),
                &path,
                self.max_mrpack_bytes,
                None,
            )
            .await
            .map_err(|err| {
                InstanceError::ContentDownloadError(ContentDownloadFailure::download(url, err))
            })?;
        let index = mrpack::read_index_async(&path).await;
        let _ = tokio::fs::remove_file(&path).await;

        Ok(PackMetadata {
            version_id: mrpack::parse_cdn_url(url).map(|(_, version_id)| version_id),
            ..mrpack::pack_metadata(&index?, None, None)?
        })
    }
}

#[async_trait]
impl<RC: RequestClient> ContentProvider for ModrinthContentProvider<RC> {
    fn metadata(&self) -> &ContentProviderCapabilityMetadata {
        &self.capability
    }

    fn provider_id(&self) -> ProviderId {
        ModrinthContentProvider::provider_id()
    }

    async fn search(
        &self,
        search_params: ContentSearchParams,
    ) -> Result<ContentSearchResult, InstanceError> {
        let provider_id = search_params.provider_id.clone();
        let searched = search_params.content_type;

        let modrinth_search_params = ProjectSearchParams::try_from(search_params)?;

        let response = self
            .api
            .search(&modrinth_search_params)
            .await
            .map_err(api_failure)?;

        Ok(response.into_content_search(provider_id, searched)?)
    }

    async fn search_capabilities(&self, content_type: ContentType) -> ContentSearchCapabilities {
        let categories = self
            .categories()
            .await
            .inspect_err(|err| warn!("Could not get the categories of Modrinth: {err}"))
            .ok();

        search_capabilities(content_type, categories.as_deref())
    }

    async fn resolve_file(
        &self,
        content_id: &ContentId,
        version: Option<&ContentVersionId>,
        game_version: &GameVersion,
        loader: Option<&str>,
    ) -> Result<ResolvedFile, InstanceError> {
        let version = match version {
            Some(version) => {
                self.version_of(content_id.as_str(), version.as_str())
                    .await?
            }
            None => {
                self.get_project_version_for_game_version(
                    content_id.as_str(),
                    game_version,
                    loader,
                    None,
                )
                .await?
            }
        };

        Self::resolved_file(&version)
    }

    /// A mod (or a resource pack, shader, datapack) is one file of the version fitting the
    /// instance; a modpack is its `.mrpack` — downloaded into the cache, since its files are
    /// listed only inside it — read into the plan's files and overrides.
    ///
    /// Files are direct downloads that carry their identity rather than refs, so the executor
    /// does not ask the API again for each file of a pack.
    async fn resolve_install_plan(
        &self,
        params: ResolveInstallPlanParams,
        report: DownloadReport<'_>,
    ) -> Result<InstallPlan, InstanceError> {
        let project = self
            .api
            .get_project(&params.content_id, Retries::Full)
            .await
            .map_err(api_failure)?;
        let content_type = ContentType::from_string(&project.project_type).ok_or_else(|| {
            ContentProviderRejection::UnknownContentType {
                content_type: project.project_type.clone(),
            }
        })?;

        if content_type == ContentType::Modpack {
            // Before its archive is downloaded: something else was asked for.
            if params
                .content_type
                .is_some_and(|asked| asked != ContentType::Modpack)
            {
                return Err(InstanceError::UnsupportedContentType { content_type });
            }
            report(DownloadEvent::Named(project.title.clone()));
            self.resolve_pack_plan(params, &project, report).await
        } else {
            self.resolve_mod_plan(params, content_type, &project).await
        }
    }

    fn plans_installs(&self) -> bool {
        true
    }

    async fn resolve_pack_metadata(
        &self,
        source: PackSource,
    ) -> Result<PackMetadata, InstanceError> {
        match source {
            PackSource::Content {
                content_id,
                version,
                installed_version,
            } => {
                self.platform_pack_metadata(
                    &content_id,
                    version.as_ref(),
                    installed_version.as_ref(),
                )
                .await
            }
            PackSource::Url(url) => self.url_pack_metadata(&url).await,
            PackSource::File(path) => {
                mrpack::pack_metadata(&mrpack::read_index_async(&path).await?, None, None)
            }
        }
    }

    /// Asked of `GET /projects` a batch of ids at a time, a few batches at once. The author is
    /// left to [`Self::get_authors`], by the project's organization or else its team as the
    /// [`ContentMetadata::author_ref`]: a failed request for authors then costs no project its
    /// name and icon.
    ///
    /// A request that fails fails the whole call: a partial answer would read as projects
    /// Modrinth does not know, and be cached as such for days; failed, the caller holds the
    /// lookup back for a few minutes (`LOOKUP_RETRY_AFTER`) before asking again. A project
    /// asked both by its id and its slug is listed once.
    async fn get_contents_metadata(
        &self,
        content_ids: &[ContentId],
    ) -> Result<Vec<ContentMetadata>, InstanceError> {
        let content_ids = unique(content_ids.iter().map(ToString::to_string));
        let batches =
            fetch_batched(&content_ids, |batch| self.api.get_projects_metadata(batch)).await?;
        let mut listed = HashSet::new();
        Ok(batches
            .into_iter()
            .filter(|project| listed.insert(project.id.clone()))
            .filter_map(|project| map_or_skip("project", &project.id.clone(), project))
            .collect())
    }

    /// An organization's ref asked of `GET /organizations`, by the organization's name; a
    /// team's of `GET /teams`, by the username of the team's owner — a batch of ids at a time, a
    /// few batches at once, both at once.
    ///
    /// A request that fails fails the whole call, as in [`Self::get_contents_metadata`]; the
    /// projects keep their names meanwhile. A ref of neither kind, or of a team or organization
    /// Modrinth does not list, is left out.
    async fn get_authors(
        &self,
        author_refs: &[String],
    ) -> Result<Vec<ContentAuthor>, InstanceError> {
        let mut organization_ids = Vec::new();
        let mut team_ids = Vec::new();
        for author_ref in author_refs {
            match AuthorRef::parse(author_ref) {
                Some(AuthorRef::Organization(id)) => organization_ids.push(id.to_owned()),
                Some(AuthorRef::Team(id)) => team_ids.push(id.to_owned()),
                None => {}
            }
        }
        let organization_ids = unique(organization_ids.into_iter());
        let team_ids = unique(team_ids.into_iter());

        let (organizations, teams) = futures::try_join!(
            fetch_batched(&organization_ids, |batch| self.api.get_organizations(batch)),
            fetch_batched(&team_ids, |batch| self.api.get_teams(batch)),
        )?;

        let mut owners: HashMap<String, String> = HashMap::new();
        for member in teams.into_iter().flatten().filter(|member| member.is_owner) {
            owners.entry(member.team_id).or_insert(member.user.username);
        }

        let organizations = organizations.into_iter().map(|organization| ContentAuthor {
            author_ref: organization_ref(&organization.id),
            name: organization.name,
        });
        let owners = owners.into_iter().map(|(team_id, username)| ContentAuthor {
            author_ref: team_ref(&team_id),
            name: username,
        });
        Ok(organizations.chain(owners).collect())
    }

    async fn get_versions_metadata(
        &self,
        version_ids: &[ContentVersionId],
    ) -> Result<Vec<ContentVersionMetadata>, InstanceError> {
        let version_ids = unique(version_ids.iter().map(ToString::to_string));
        let versions =
            fetch_batched(&version_ids, |batch| self.api.get_versions_metadata(batch)).await?;
        Ok(versions
            .into_iter()
            .filter_map(|version| map_or_skip("version", &version.id.clone(), version))
            .collect())
    }

    async fn get_version_requirements(
        &self,
        version_ids: &[ContentVersionId],
    ) -> Result<Vec<VersionRequirements>, InstanceError> {
        let version_ids = unique(version_ids.iter().map(ToString::to_string));
        // Not `fetch_batched`: what one request told is good whatever became of another. The
        // versions of the failed one are missing from the answer, as unknown ones are.
        let requests: Vec<_> = version_ids
            .chunks(METADATA_BATCH_SIZE)
            .map(|batch| self.api.get_versions_dependencies(batch))
            .collect();
        let batches: Vec<_> = stream::iter(requests)
            .buffer_unordered(METADATA_CONCURRENCY)
            .collect()
            .await;

        let mut versions = Vec::new();
        let mut failure = None;
        for batch in batches {
            match batch {
                Ok(batch) => versions.extend(batch),
                Err(err) => failure = Some(err),
            }
        }
        match failure {
            Some(err) if versions.is_empty() => return Err(api_failure(err)),
            Some(err) => tracing::warn!("Could not ask about some installed versions: {err}"),
            None => {}
        }
        Ok(versions
            .into_iter()
            .filter_map(|version| map_or_skip("version", &version.id.clone(), version))
            .collect())
    }

    fn identifies_files(&self) -> bool {
        true
    }

    async fn identify_files(
        &self,
        sha1s: &[FileHash],
    ) -> Result<HashMap<FileHash, PublishedFile>, InstanceError> {
        let digests: Vec<_> = sha1s.iter().map(FileHash::hex).collect();
        let versions = self
            .api
            .get_versions_of_files(&digests)
            .await
            .map_err(api_failure)?;
        Ok(sha1s
            .iter()
            .filter_map(|sha1| {
                let version = versions.get(sha1.hex())?;
                let file = version.main_file(sha1.hex())?;
                let published = map_or_skip("version", &version.id, (version, file))?;
                Some((sha1.clone(), published))
            })
            .collect())
    }

    async fn check_compatibility(
        &self,
        instances: &[Instance],
        check_params: &ContentCompatibilityCheckParams,
    ) -> Result<HashMap<InstanceId, ContentCompatibilityResult>, InstanceError> {
        // The slug comes from the caller and goes into the request path.
        let slug = ContentId::try_from(check_params.content_item.slug.as_str())?;
        // Asked for a button and a dialog; an install resolves its plan by itself.
        let project = self
            .api
            .get_project(&slug, Retries::Brief)
            .await
            .map_err(api_failure)?;

        let project_versions = self
            .api
            .get_project_versions(
                &project.id,
                &ProjectVersionsRequest::without_changelog(),
                Retries::Brief,
            )
            .await
            .map_err(api_failure)?;

        let mut compatibility_map = HashMap::new();
        let asked = check_params.version_id.as_ref();
        // A named version is judged by itself; otherwise asking as a datapack means only the
        // datapack versions would be installed.
        let datapacks_only =
            asked.is_none() && check_params.content_item.content_type == ContentType::DataPack;

        for instance in instances {
            let is_compatible = project_versions
                .iter()
                .filter(|version| asked.is_none_or(|id| version.id == id.as_str()))
                .filter(|version| !datapacks_only || is_datapack_build(version))
                .any(|version| is_version_compatible(version, &project, instance));

            compatibility_map.insert(
                instance.id().clone(),
                ContentCompatibilityResult { is_compatible },
            );
        }

        Ok(compatibility_map)
    }

    async fn get_content(&self, content_id: ContentId) -> Result<ContentItem, InstanceError> {
        self.api
            .get_project(&content_id, Retries::Brief)
            .await
            .map_err(api_failure)?
            .try_into()
            .map_err(InstanceError::from)
    }

    async fn get_version(
        &self,
        version_id: &ContentVersionId,
    ) -> Result<ContentVersion, InstanceError> {
        self.fetch_version(version_id, Retries::Full).await
    }

    async fn browse_version(
        &self,
        version_id: &ContentVersionId,
    ) -> Result<ContentVersion, InstanceError> {
        self.fetch_version(version_id, Retries::Brief).await
    }

    async fn list_versions(
        &self,
        content_id: ContentId,
    ) -> Result<Vec<ContentVersion>, InstanceError> {
        let versions = self
            .api
            .get_project_versions(
                &content_id,
                &ProjectVersionsRequest::without_changelog(),
                Retries::Brief,
            )
            .await
            .map_err(api_failure)?;

        Ok(versions
            .into_iter()
            .filter_map(|version| map_or_skip("version", &version.id.clone(), version))
            .collect())
    }
}

/// `raw` mapped, or `None` with a warning: one entry Modrinth answered with badly does not take the
/// rest of the answer down, the same way for every list the provider reads.
fn map_or_skip<T, U>(kind: &str, id: &str, raw: T) -> Option<U>
where
    U: TryFrom<T, Error = ContentProviderRejection>,
{
    U::try_from(raw)
        .inspect_err(|err| {
            tracing::warn!("Skipping Modrinth {kind} {id} that failed to map: {err}");
        })
        .ok()
}

fn api_failure(reason: ContentProviderRejection) -> InstanceError {
    reason.into()
}

fn response_id<T>(id: &str) -> Result<T, InstanceError>
where
    T: TryFrom<String, Error = InvalidContentId>,
{
    T::try_from(id.to_owned()).map_err(|err| ContentProviderRejection::from(err).into())
}

/// A URL Modrinth answered with, to fetch.
fn response_url(url: &str) -> Result<HttpsUrl, InstanceError> {
    HttpsUrl::parse(url).map_err(|err| ContentProviderRejection::from(err).into())
}

fn no_version_for(game_version: &GameVersion) -> InstanceError {
    InstanceError::ContentForGameVersionNotFound {
        game_version: game_version.to_string(),
    }
}

fn no_pack_versions(project_id: &str) -> InstanceError {
    InstanceError::ContentDownloadError(ContentDownloadFailure::NoVersions {
        content_id: project_id.to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Number(u32);

    impl TryFrom<&str> for Number {
        type Error = ContentProviderRejection;

        fn try_from(raw: &str) -> Result<Self, Self::Error> {
            raw.parse()
                .map(Self)
                .map_err(|_| ContentProviderRejection::UnknownContentType {
                    content_type: raw.to_owned(),
                })
        }
    }

    impl std::str::FromStr for Number {
        type Err = ContentProviderRejection;

        fn from_str(raw: &str) -> Result<Self, Self::Err> {
            Self::try_from(raw)
        }
    }

    #[test]
    fn should_leave_out_only_the_entries_that_fail_to_map() {
        let mapped: Vec<u32> = ["1", "oops", "3"]
            .into_iter()
            .filter_map(|raw| map_or_skip::<_, Number>("number", raw, raw))
            .map(|number| number.0)
            .collect();

        assert_eq!(mapped, [1, 3]);
    }
}
