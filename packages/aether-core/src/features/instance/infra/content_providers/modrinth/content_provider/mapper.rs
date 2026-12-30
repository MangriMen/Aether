use crate::features::{
    instance::{
        ContentDonationLink, ContentEnvironment, ContentId, ContentIdentity, ContentItem,
        ContentLicense, ContentLinks, ContentMetadata, ContentProviderRejection,
        ContentSearchParams, ContentSearchResult, ContentSearchSort, ContentSideSupport,
        ContentType, ContentVersion, ContentVersionDependency, ContentVersionDependencyType,
        ContentVersionFile, ContentVersionId, ContentVersionMetadata, ContentVersionStatus,
        ContentVersionType, PageIndex, PageSize, PlatformId, ProviderId,
        RequestedContentVersionStatus, VersionRequirements,
        app::PublishedFile,
        infra::ModrinthContentProvider,
        infra::content_providers::modrinth::api_client::{
            FileVersionResponse, Hit, MODRINTH_WEB_URL, ModrinthDependencyResponse,
            ModrinthDependencyType, ModrinthDonationResponse, ModrinthRequestedStatus,
            ModrinthVersionStatus, ModrinthVersionType, ProjectMetadataResponse, ProjectResponse,
            ProjectSearchParams, ProjectSearchResponse, ProjectVersionResponse, SearchIndex,
            VersionDependenciesResponse, VersionFileKindResponse, VersionMetadataResponse,
        },
    },
    minecraft::{GameVersion, ModLoader},
};
use crate::shared::{
    hash::{FileHash, HashAlgorithm},
    web_url::{HttpUrl, display_url},
};

/// The most results Modrinth serves in one search page.
const MODRINTH_MAX_PAGE_SIZE: u32 = 100;

/// How a Modrinth [`ContentMetadata::author_ref`] naming an organization by its id starts.
const ORGANIZATION_REF: &str = "organization:";

/// How a Modrinth [`ContentMetadata::author_ref`] naming a team by its id starts.
const TEAM_REF: &str = "team:";

/// The [`ContentMetadata::author_ref`] naming the organization `id`.
pub(super) fn organization_ref(id: &str) -> String {
    format!("{ORGANIZATION_REF}{id}")
}

/// The [`ContentMetadata::author_ref`] naming the team `id`.
pub(super) fn team_ref(id: &str) -> String {
    format!("{TEAM_REF}{id}")
}

/// What an [`ContentMetadata::author_ref`] of Modrinth names, by id.
pub(super) enum AuthorRef<'a> {
    Organization(&'a str),
    Team(&'a str),
}

impl<'a> AuthorRef<'a> {
    /// `None` for a ref of neither kind, or naming no id.
    pub(super) fn parse(author_ref: &'a str) -> Option<Self> {
        let (id, kind): (_, fn(&'a str) -> Self) =
            if let Some(id) = author_ref.strip_prefix(ORGANIZATION_REF) {
                (id, Self::Organization)
            } else {
                (author_ref.strip_prefix(TEAM_REF)?, Self::Team)
            };
        (!id.is_empty()).then(|| kind(id))
    }
}

/// Who authors a project, as its [`ContentMetadata::author_ref`]: the organization that owns it
/// if one does, else its team, whose owner Modrinth shows as the author then.
pub(super) fn author_ref(organization: Option<&str>, team: Option<&str>) -> Option<String> {
    let named = |id: &&str| !id.is_empty();
    organization
        .filter(named)
        .map(organization_ref)
        .or_else(|| team.filter(named).map(team_ref))
}

/// The tags that name a loader, which a search lists among the categories: those of
/// `GET /tag/loader`, and `mrpack`, which it leaves out.
const LOADER_TAGS: &[&str] = &[
    "mrpack",
    "babric",
    "bta-babric",
    "bukkit",
    "bungeecord",
    "canvas",
    "datapack",
    "fabric",
    "folia",
    "forge",
    "geyser",
    "iris",
    "java-agent",
    "legacy-fabric",
    "liteloader",
    "minecraft",
    "modloader",
    "neoforge",
    "nilloader",
    "optifine",
    "ornithe",
    "paper",
    "purpur",
    "quilt",
    "rift",
    "spigot",
    "sponge",
    "vanilla",
    "velocity",
    "waterfall",
];

/// The loaders of ours among `tags`.
///
/// Modrinth's `vanilla` is the shaders that need no shader mod, not a game without a loader.
fn mod_loaders(tags: &[String]) -> Vec<ModLoader> {
    tags.iter()
        .filter_map(|tag| tag.parse().ok())
        .filter(|loader| *loader != ModLoader::Vanilla)
        .collect()
}

/// See [`ContentItem::also_datapack`].
fn also_datapack(tags: &[String], loaders: &[ModLoader]) -> bool {
    !loaders.is_empty() && tags.iter().any(|tag| tag == "datapack")
}

/// `None` for an entry of a shape not expected, or one without an `https` address.
fn donation_link(entry: serde_json::Value) -> Option<ContentDonationLink> {
    let ModrinthDonationResponse { id, url } = serde_json::from_value(entry).ok()?;

    Some(ContentDonationLink {
        platform: id,
        url: display_url("donation page of a Modrinth project", Some(url))?,
    })
}

/// `None` for `unknown`, which Modrinth says of projects that have not told, and for any value
/// added later.
fn side_support(value: Option<&str>) -> Option<ContentSideSupport> {
    match value? {
        "required" => Some(ContentSideSupport::Required),
        "optional" => Some(ContentSideSupport::Optional),
        "unsupported" => Some(ContentSideSupport::Unsupported),
        _ => None,
    }
}

/// `None` for the empty string Modrinth writes where it has no value.
fn non_empty(value: Option<String>) -> Option<String> {
    value.filter(|value| !value.is_empty())
}

/// A license by its id, `None` without one.
fn license(id: String, name: Option<String>, url: Option<String>) -> Option<ContentLicense> {
    (!id.is_empty()).then(|| ContentLicense {
        id,
        name: non_empty(name),
        url: display_url("license of a Modrinth project", url),
    })
}

/// The page of a project or version on Modrinth's site. Only linked to, as the icons are only
/// shown: a bad one is dropped (see [`display_url`]) and costs the item nothing else.
fn page_url(what: &str, path: &str) -> Option<HttpUrl> {
    display_url(what, Some(format!("{MODRINTH_WEB_URL}/{path}")))
}

/// Modrinth reads a facet as an expression: an unquoted value may carry operators of its own
/// (`x OR categories IN [y]`), and one that looks like a number or a boolean is read as such, so
/// `1.20` asks for `1.2`. Such a value goes in quotes, which only the `=` form takes whole: a `:`
/// is not an operator once the value has an `=` in it.
fn facet(field: &str, value: &str) -> String {
    let is_plain_text = !value.is_empty()
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._+-".contains(c))
        && value.parse::<f64>().is_err()
        && !["true", "false"].contains(&value.to_ascii_lowercase().as_str());

    if is_plain_text {
        format!("{field}:{value}")
    } else {
        let escaped = value.replace('\\', r"\\").replace('"', "\\\"");
        format!("{field} = \"{escaped}\"")
    }
}

fn get_facet_vector<T: AsRef<str>>(field: &str, values: &[T]) -> Vec<String> {
    values
        .iter()
        .map(|value| facet(field, value.as_ref()))
        .collect()
}

/// The values of Modrinth's `environment` a search for those sides accepts, grouped as its site
/// groups them: one side means running there with nothing installed on the other, both mean
/// having a use on the two together. Empty when no side is asked for.
fn environment_values(environments: &[ContentEnvironment]) -> &'static [&'static str] {
    match (
        environments.contains(&ContentEnvironment::Client),
        environments.contains(&ContentEnvironment::Server),
    ) {
        (true, true) => &[
            "client_only_server_optional",
            "server_only_client_optional",
            "client_and_server",
            "client_or_server",
            "client_or_server_prefers_both",
        ],
        (true, false) => &[
            "client_only",
            "client_only_server_optional",
            "client_or_server",
            "client_or_server_prefers_both",
        ],
        (false, true) => &[
            "server_only",
            "dedicated_server_only",
            "server_only_client_optional",
            "client_or_server",
            "client_or_server_prefers_both",
        ],
        (false, false) => &[],
    }
}

impl From<ContentSearchSort> for SearchIndex {
    fn from(value: ContentSearchSort) -> Self {
        match value {
            ContentSearchSort::Relevance => Self::Relevance,
            ContentSearchSort::Downloads => Self::Downloads,
            ContentSearchSort::Follows => Self::Follows,
            ContentSearchSort::Newest => Self::Newest,
            ContentSearchSort::Updated => Self::Updated,
        }
    }
}

impl TryFrom<ContentSearchParams> for ProjectSearchParams {
    type Error = ContentProviderRejection;

    fn try_from(value: ContentSearchParams) -> Result<Self, Self::Error> {
        let mut facets = vec![get_facet_vector(
            "project_type",
            &[value.content_type.get_name()],
        )];

        // The other types run with any loader, and few of them are tagged with one.
        if value.content_type.depends_on_loader() {
            let loaders: Vec<_> = value
                .loaders
                .iter()
                .filter(|loader| **loader != ModLoader::Vanilla)
                .map(ModLoader::as_str)
                .collect();
            facets.push(get_facet_vector("categories", &loaders));
        }

        facets.push(get_facet_vector(
            "versions",
            &value.game_versions.unwrap_or_default(),
        ));
        facets.extend(
            value
                .category_groups
                .iter()
                .map(|group| get_facet_vector("categories", group)),
        );
        facets.push(get_facet_vector(
            "environment",
            environment_values(&value.environments),
        ));
        if value.open_source {
            facets.push(vec!["open_source:true".to_owned()]);
        }
        facets.retain(|group| !group.is_empty());

        // Modrinth refuses a larger `limit`; the offset follows the size actually asked for, so the
        // pages stay adjacent.
        let page_size = value.page_size.at_most(MODRINTH_MAX_PAGE_SIZE);
        let offset = i64::try_from(value.page.offset(page_size))
            .map_err(|err| ContentProviderRejection::InvalidRequest(std::sync::Arc::new(err)))?;

        Ok(Self {
            index: value.sort.into(),
            offset,
            limit: page_size.into(),
            facets,
            query: value.query,
        })
    }
}

impl ProjectSearchResponse {
    /// `searched` is the content type asked for. Modrinth reports a datapack as a mod, so a
    /// search for datapacks says what its items are.
    pub(crate) fn into_content_search(
        self,
        provider_id: ProviderId,
        searched: ContentType,
    ) -> Result<ContentSearchResult, ContentProviderRejection> {
        let page_size = PageSize::parse(i64::from(self.limit))?;
        let (page, page_count) = calculate_pagination(self.offset, self.limit, self.total_hits);

        let items = self
            .hits
            .into_iter()
            .filter_map(|hit| ContentItem::try_from(hit).ok())
            .map(|mut item| {
                if searched == ContentType::DataPack && item.content_type == ContentType::Mod {
                    item.content_type = ContentType::DataPack;
                }
                item
            })
            .collect();

        Ok(ContentSearchResult {
            page: PageIndex::parse(i64::from(page))?,
            page_size,
            page_count,
            total_count: Some(self.total_hits),
            provider_id,
            items,
        })
    }
}

/// The 1-based page `offset` falls on, and how many pages `total_hits` fill. `limit` is not 0.
fn calculate_pagination(offset: u32, limit: u32, total_hits: u32) -> (u32, u32) {
    (offset / limit + 1, total_hits.div_ceil(limit))
}

impl TryFrom<Hit> for ContentItem {
    type Error = ContentProviderRejection;

    fn try_from(value: Hit) -> Result<Self, Self::Error> {
        let Hit {
            project_id,
            slug,
            title,
            description,
            project_type,
            author,
            icon_url,
            versions,
            categories,
            downloads,
            date_modified,
            license: license_id,
            client_side,
            server_side,
            ..
        } = value;

        let content_type = ContentType::from_string(&project_type).ok_or(
            ContentProviderRejection::UnknownContentType {
                content_type: project_type.clone(),
            },
        )?;

        let url = page_url(
            "page of a Modrinth project",
            &format!("{project_type}/{slug}"),
        );

        let (loader_tags, categories): (Vec<_>, Vec<_>) = categories
            .into_iter()
            .partition(|tag| LOADER_TAGS.contains(&tag.as_str()));
        let loaders = mod_loaders(&loader_tags);

        Ok(Self {
            id: project_id,
            slug,
            name: title,
            description: Some(description),
            long_description: None,
            content_type,
            url,
            author,
            icon_url: display_url("icon of a Modrinth project", Some(icon_url)),
            game_versions: GameVersion::parse_list(versions.clone(), "Modrinth search hit"),
            versions,
            downloads: downloads.and_then(|count| u64::try_from(count).ok()),
            date_updated: non_empty(date_modified),
            categories,
            also_datapack: also_datapack(&loader_tags, &loaders),
            loaders,
            license: license_id.and_then(|id| license(id, None, None)),
            client_side: side_support(client_side.as_deref()),
            server_side: side_support(server_side.as_deref()),
            links: ContentLinks::default(),
        })
    }
}

impl TryFrom<ProjectResponse> for ContentItem {
    type Error = ContentProviderRejection;

    fn try_from(value: ProjectResponse) -> Result<Self, Self::Error> {
        let ProjectResponse {
            id,
            slug,
            title,
            description,
            project_type,
            team,
            icon_url,
            versions,
            body,
            mut categories,
            additional_categories,
            downloads,
            updated,
            license: project_license,
            client_side,
            server_side,
            loaders,
            game_versions,
            issues_url,
            source_url,
            wiki_url,
            discord_url,
            donation_urls,
            ..
        } = value;
        categories.extend(additional_categories);

        let content_type = ContentType::from_string(&project_type).ok_or(
            ContentProviderRejection::UnknownContentType {
                content_type: project_type.clone(),
            },
        )?;

        let url = page_url(
            "page of a Modrinth project",
            &format!("{project_type}/{slug}"),
        );
        let mod_loaders = mod_loaders(&loaders);

        Ok(Self {
            id,
            slug,
            name: title,
            description: Some(description),
            long_description: Some(body),
            author: team,
            url,
            icon_url: display_url("icon of a Modrinth project", icon_url),
            versions,
            content_type,
            downloads: downloads.and_then(|count| u64::try_from(count).ok()),
            date_updated: non_empty(updated),
            categories,
            also_datapack: also_datapack(&loaders, &mod_loaders),
            loaders: mod_loaders,
            game_versions: GameVersion::parse_list(game_versions, "Modrinth project"),
            license: project_license.and_then(|l| license(l.id, l.name, l.url)),
            client_side: side_support(client_side.as_deref()),
            server_side: side_support(server_side.as_deref()),
            links: ContentLinks {
                issues: display_url("issue tracker of a Modrinth project", issues_url),
                source: display_url("source of a Modrinth project", source_url),
                wiki: display_url("wiki of a Modrinth project", wiki_url),
                discord: display_url("Discord invite of a Modrinth project", discord_url),
                donations: donation_urls
                    .into_iter()
                    .flatten()
                    .filter_map(donation_link)
                    .collect(),
            },
        })
    }
}

impl From<&ProjectResponse> for ProjectMetadataResponse {
    /// What a full project says of itself, in the shape `ContentMetadata` is mapped from, so both
    /// answers choose the [`ContentMetadata::author_ref`] the same way.
    fn from(value: &ProjectResponse) -> Self {
        Self {
            id: value.id.clone(),
            slug: value.slug.clone(),
            title: value.title.clone(),
            icon_url: value.icon_url.clone(),
            team: Some(value.team.clone()),
            organization: value
                .organization
                .as_ref()
                .and_then(serde_json::Value::as_str)
                .map(str::to_owned),
        }
    }
}

impl TryFrom<ProjectMetadataResponse> for ContentMetadata {
    type Error = ContentProviderRejection;

    /// No author: a project names only its team or organization by id, which its
    /// [`ContentMetadata::author_ref`] carries for the core to look up apart.
    fn try_from(value: ProjectMetadataResponse) -> Result<Self, Self::Error> {
        Ok(Self {
            author_ref: author_ref(value.organization.as_deref(), value.team.as_deref()),
            content_id: ContentId::try_from(value.id)?,
            slug: value.slug,
            name: value.title,
            author: None,
            icon_url: display_url("icon of a Modrinth project", value.icon_url),
        })
    }
}

impl TryFrom<VersionMetadataResponse> for ContentVersionMetadata {
    type Error = ContentProviderRejection;

    fn try_from(value: VersionMetadataResponse) -> Result<Self, Self::Error> {
        Ok(Self {
            version_id: ContentVersionId::try_from(value.id)?,
            version_number: value.version_number,
            name: value.name.filter(|name| !name.is_empty()),
        })
    }
}

impl TryFrom<VersionDependenciesResponse> for VersionRequirements {
    type Error = ContentProviderRejection;

    fn try_from(value: VersionDependenciesResponse) -> Result<Self, Self::Error> {
        let dependencies: Vec<_> = value
            .dependencies
            .into_iter()
            .map(ContentVersionDependency::try_from)
            .collect::<Result<_, _>>()?;
        Ok(Self {
            version_id: ContentVersionId::try_from(value.id)?,
            content_id: ContentId::try_from(value.project_id)?,
            required: dependencies
                .into_iter()
                .filter(|dependency| {
                    dependency.dependency_type == ContentVersionDependencyType::Required
                })
                .collect(),
        })
    }
}

impl TryFrom<(&FileVersionResponse, &VersionFileKindResponse)> for PublishedFile {
    type Error = ContentProviderRejection;

    fn try_from(
        (version, file): (&FileVersionResponse, &VersionFileKindResponse),
    ) -> Result<Self, Self::Error> {
        let hash = |algorithm, digest: &String| {
            FileHash::new(algorithm, digest.clone()).map_err(ContentProviderRejection::InvalidHash)
        };
        Ok(Self {
            identity: ContentIdentity {
                platform: PlatformId::from_static(ModrinthContentProvider::PLATFORM),
                content_id: ContentId::try_from(version.project_id.as_str())?,
                version: ContentVersionId::try_from(version.id.as_str())?,
            },
            hashes: vec![
                hash(HashAlgorithm::Sha1, &file.hashes.sha1)?,
                hash(HashAlgorithm::Sha512, &file.hashes.sha512)?,
            ],
            loaders: version
                .loaders
                .iter()
                .filter_map(|loader| loader.parse().ok())
                // Of a shader that needs no mod, see `mod_loaders`.
                .filter(|loader| *loader != ModLoader::Vanilla)
                .collect(),
        })
    }
}

impl From<ModrinthVersionType> for ContentVersionType {
    fn from(value: ModrinthVersionType) -> Self {
        match value {
            ModrinthVersionType::Release => Self::Release,
            ModrinthVersionType::Beta => Self::Beta,
            // The least trusted: an unknown kind is not offered as a release.
            ModrinthVersionType::Alpha | ModrinthVersionType::Unknown => Self::Alpha,
        }
    }
}

impl From<ModrinthVersionStatus> for ContentVersionStatus {
    fn from(value: ModrinthVersionStatus) -> Self {
        match value {
            ModrinthVersionStatus::Listed => Self::Listed,
            ModrinthVersionStatus::Archived => Self::Archived,
            ModrinthVersionStatus::Draft => Self::Draft,
            ModrinthVersionStatus::Unlisted => Self::Unlisted,
            ModrinthVersionStatus::Unknown => Self::Unknown,
            ModrinthVersionStatus::Scheduled => Self::Scheduled,
        }
    }
}

impl From<ModrinthRequestedStatus> for RequestedContentVersionStatus {
    fn from(value: ModrinthRequestedStatus) -> Self {
        match value {
            ModrinthRequestedStatus::Listed => Self::Listed,
            ModrinthRequestedStatus::Archived => Self::Archived,
            ModrinthRequestedStatus::Draft => Self::Draft,
            ModrinthRequestedStatus::Unlisted | ModrinthRequestedStatus::Unknown => Self::Unlisted,
        }
    }
}

impl TryFrom<ModrinthDependencyResponse> for ContentVersionDependency {
    type Error = ContentProviderRejection;

    fn try_from(value: ModrinthDependencyResponse) -> Result<Self, Self::Error> {
        Ok(Self {
            version_id: value
                .version_id
                .map(ContentVersionId::try_from)
                .transpose()?,
            content_id: value.project_id.map(ContentId::try_from).transpose()?,
            file_name: value.file_name,
            dependency_type: match value.dependency_type {
                ModrinthDependencyType::Required => ContentVersionDependencyType::Required,
                // Not pulled in on its own, nor refused over.
                ModrinthDependencyType::Optional | ModrinthDependencyType::Unknown => {
                    ContentVersionDependencyType::Optional
                }
                ModrinthDependencyType::Incompatible => ContentVersionDependencyType::Incompatible,
                ModrinthDependencyType::Embedded => ContentVersionDependencyType::Embedded,
            },
        })
    }
}

impl TryFrom<ProjectVersionResponse> for ContentVersion {
    type Error = ContentProviderRejection;

    fn try_from(value: ProjectVersionResponse) -> Result<Self, Self::Error> {
        let ProjectVersionResponse {
            id,
            project_id,
            author_id,
            name,
            changelog,
            game_versions,
            featured,
            date_published,
            downloads,
            version_number,
            version_type,
            status,
            requested_status,
            loaders,
            dependencies,
            files,
            ..
        } = value;

        let loaders = loaders
            .into_iter()
            // A tag the provider invents that is not a loader of ours is dropped, not an error.
            .filter_map(|l| l.parse::<ModLoader>().ok())
            .collect();

        let id = ContentVersionId::try_from(id)?;
        let content_id = ContentId::try_from(project_id)?;
        let web_url = page_url(
            "page of a Modrinth version",
            &format!("project/{content_id}/version/{id}"),
        );

        Ok(Self {
            id,
            content_id,
            author_id,
            name,
            version_number,
            changelog,
            dependencies: dependencies
                .into_iter()
                .map(ContentVersionDependency::try_from)
                .collect::<Result<_, _>>()?,
            game_versions: GameVersion::parse_list(game_versions, "Modrinth version"),
            version_type: version_type.into(),
            loaders,
            featured,
            status: status.into(),
            requested_status: requested_status
                .filter(|status| !matches!(status, ModrinthRequestedStatus::Unknown))
                .map(Into::into),
            date_published,
            downloads: u64::try_from(downloads).unwrap_or_default(),
            files: files
                .into_iter()
                .map(|file| ContentVersionFile {
                    file_name: file.filename,
                    size: u64::try_from(file.size).unwrap_or_default(),
                    primary: file.primary,
                })
                .collect(),
            web_url,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn response(offset: u32, limit: u32, total_hits: u32) -> ProjectSearchResponse {
        ProjectSearchResponse {
            hits: Vec::new(),
            offset,
            limit,
            total_hits,
        }
    }

    fn provider() -> ProviderId {
        ProviderId::from_parts("aether", "modrinth").unwrap()
    }

    #[test]
    fn should_read_a_version_when_its_enums_hold_values_the_launcher_does_not_know() {
        let version: ProjectVersionResponse = serde_json::from_value(serde_json::json!({
            "id": "v1", "project_id": "p1", "author_id": "a1", "name": "n",
            "version_number": "1", "changelog": null,
            "dependencies": [{"version_id": null, "project_id": "p2", "file_name": null,
                "dependency_type": "something-new"}],
            "game_versions": [], "version_type": "nightly", "loaders": [], "featured": false,
            "status": "something-new", "requested_status": "something-new",
            "date_published": "2020-01-01T00:00:00Z", "downloads": 0,
            "changelog_url": null, "files": []
        }))
        .unwrap();

        assert!(matches!(
            ContentVersionType::from(version.version_type),
            ContentVersionType::Alpha
        ));
        assert!(matches!(
            ContentVersionStatus::from(version.status),
            ContentVersionStatus::Unknown
        ));
        assert!(matches!(
            version.requested_status,
            Some(ModrinthRequestedStatus::Unknown)
        ));
        assert!(matches!(
            version.dependencies[0].dependency_type,
            ModrinthDependencyType::Unknown
        ));
    }

    fn search_hit(fields: serde_json::Value) -> ContentItem {
        let mut hit = serde_json::json!({
            "project_id": "AANobbMI", "project_type": "mod", "slug": "sodium", "author": "a",
            "title": "Sodium", "description": "d", "display_categories": [],
            "versions": [], "follows": 0, "icon_url": "", "date_created": "",
            "latest_version": "", "gallery": [], "featured_gallery": null, "color": null
        });
        merge(&mut hit, fields);
        ContentItem::try_from(serde_json::from_value::<Hit>(hit).unwrap()).unwrap()
    }

    fn project(fields: serde_json::Value) -> ContentItem {
        let mut project = serde_json::json!({
            "id": "AANobbMI", "slug": "sodium", "title": "Sodium", "description": "d",
            "body": "", "status": "approved", "donation_urls": [], "project_type": "mod",
            "icon_url": null, "thread_id": "t", "monetization_status": "monetized",
            "team": "team", "published": "", "followers": 0, "versions": [], "gallery": []
        });
        merge(&mut project, fields);
        ContentItem::try_from(serde_json::from_value::<ProjectResponse>(project).unwrap()).unwrap()
    }

    fn merge(into: &mut serde_json::Value, fields: serde_json::Value) {
        let serde_json::Value::Object(fields) = fields else {
            panic!("fields are an object");
        };
        into.as_object_mut().unwrap().extend(fields);
    }

    #[test]
    fn should_read_the_catalog_fields_and_split_off_the_loaders_when_a_search_answers() {
        let item = search_hit(serde_json::json!({
            "categories": ["fabric", "optimization", "vanilla", "mrpack", "neoforge"],
            "versions": ["1.21.1"], "downloads": 42, "date_modified": "2024-05-01T00:00:00Z",
            "license": "MIT", "client_side": "required", "server_side": "unsupported"
        }));
        let both = search_hit(serde_json::json!({ "categories": ["datapack", "fabric"] }));
        let datapack = search_hit(serde_json::json!({ "categories": ["datapack"] }));

        assert_eq!(item.downloads, Some(42));
        assert_eq!(item.date_updated.as_deref(), Some("2024-05-01T00:00:00Z"));
        assert_eq!(item.categories, ["optimization"]);
        assert_eq!(item.loaders, [ModLoader::Fabric, ModLoader::NeoForge]);
        assert_eq!(item.game_versions, ["1.21.1"]);
        assert_eq!(item.versions, ["1.21.1"]);
        assert_eq!(item.license.map(|l| l.id).as_deref(), Some("MIT"));
        assert_eq!(item.client_side, Some(ContentSideSupport::Required));
        assert_eq!(item.server_side, Some(ContentSideSupport::Unsupported));
        assert_eq!(both.loaders, [ModLoader::Fabric]);
        assert_eq!(both.categories, Vec::<String>::new());
        assert!(both.also_datapack);
        assert_eq!(datapack.loaders, []);
        assert!(!datapack.also_datapack);
        assert!(!item.also_datapack);
    }

    #[test]
    fn should_read_the_catalog_fields_when_a_project_answers() {
        let item = project(serde_json::json!({
            "categories": ["optimization"], "additional_categories": ["utility"],
            "loaders": ["fabric", "iris", "quilt"], "versions": ["v1"],
            "game_versions": ["1.21.1"], "downloads": 42, "updated": "2024-05-01T00:00:00Z",
            "license": { "id": "LicenseRef-Own", "name": "", "url": "https://example.com/l" },
            "client_side": "optional", "server_side": "unknown",
            "issues_url": "https://example.com/issues", "source_url": "",
            "wiki_url": "javascript:alert(1)", "discord_url": null,
            "donation_urls": [
                { "id": "patreon", "platform": "Patreon", "url": "https://patreon.com/sodium" },
                { "id": "paypal", "url": "http://example.com/plain" },
                { "id": "other", "url": "javascript:alert(1)" },
                null
            ]
        }));

        assert_eq!(item.downloads, Some(42));
        assert_eq!(item.date_updated.as_deref(), Some("2024-05-01T00:00:00Z"));
        assert_eq!(item.categories, ["optimization", "utility"]);
        assert_eq!(item.loaders, [ModLoader::Fabric, ModLoader::Quilt]);
        assert_eq!(item.game_versions, ["1.21.1"]);
        assert_eq!(item.versions, ["v1"]);
        let license = item.license.unwrap();
        assert_eq!(
            (license.id.as_str(), license.name),
            ("LicenseRef-Own", None)
        );
        assert_eq!(
            license.url.as_ref().map(HttpUrl::as_str),
            Some("https://example.com/l")
        );
        assert_eq!(item.client_side, Some(ContentSideSupport::Optional));
        assert_eq!(item.server_side, None);
        assert_eq!(
            item.links.issues.as_ref().map(HttpUrl::as_str),
            Some("https://example.com/issues")
        );
        assert_eq!(
            (item.links.source, item.links.wiki, item.links.discord),
            (None, None, None)
        );
        let donations: Vec<_> = item
            .links
            .donations
            .iter()
            .map(|link| (link.platform.as_str(), link.url.as_str()))
            .collect();
        assert_eq!(donations, [("patreon", "https://patreon.com/sodium")]);
    }

    #[test]
    fn should_leave_the_catalog_fields_empty_when_modrinth_leaves_them_out() {
        for item in [
            search_hit(serde_json::json!({})),
            project(serde_json::json!({})),
        ] {
            assert_eq!(item.downloads, None);
            assert_eq!(item.date_updated, None);
            assert_eq!(item.categories, Vec::<String>::new());
            assert_eq!(item.loaders, []);
            assert_eq!(item.game_versions, Vec::<GameVersion>::new());
            assert_eq!(item.license, None);
            assert_eq!(item.client_side, None);
            assert_eq!(item.server_side, None);
            assert_eq!(item.links, ContentLinks::default());
        }
    }

    #[test]
    fn should_count_the_page_and_the_pages_when_a_search_answers() {
        let result = response(40, 20, 95)
            .into_content_search(provider(), ContentType::Mod)
            .unwrap();

        assert_eq!(result.page, PageIndex::parse(3).unwrap());
        assert_eq!(result.page_size, PageSize::parse(20).unwrap());
        assert_eq!(result.page_count, 5);
        assert_eq!(result.total_count, Some(95));
    }

    #[rstest::rstest]
    #[case::datapack_search(ContentType::DataPack, ContentType::DataPack)]
    #[case::mod_search(ContentType::Mod, ContentType::Mod)]
    fn should_call_a_hit_a_datapack_when_datapacks_were_searched(
        #[case] searched: ContentType,
        #[case] expected: ContentType,
    ) {
        let mut answer = response(0, 20, 1);
        answer.hits = vec![
            serde_json::from_value(serde_json::json!({
                "project_id": "EWEOjn2I", "project_type": "mod", "slug": "pack", "author": "a",
                "title": "Pack", "description": "d", "categories": [], "display_categories": [],
                "versions": [], "downloads": 0, "follows": 0,
                "icon_url": "https://cdn.modrinth.com/icon.png", "date_created": "",
                "date_modified": "", "latest_version": "", "license": "MIT",
                "client_side": "required", "server_side": "optional", "gallery": [],
                "featured_gallery": null, "color": null
            }))
            .unwrap(),
        ];

        let result = answer.into_content_search(provider(), searched).unwrap();

        assert_eq!(result.items[0].content_type, expected);
    }

    #[test]
    fn should_count_no_pages_when_a_search_finds_nothing() {
        let result = response(0, 20, 0)
            .into_content_search(provider(), ContentType::Mod)
            .unwrap();

        assert_eq!(result.page, PageIndex::FIRST);
        assert_eq!(result.page_count, 0);
    }

    #[test]
    fn should_refuse_the_answer_when_its_limit_is_zero() {
        let err = response(0, 0, 0)
            .into_content_search(provider(), ContentType::Mod)
            .unwrap_err();

        assert!(matches!(
            err,
            ContentProviderRejection::ResponseInvalidPagination(_)
        ));
    }

    fn params(page: i64, page_size: i64) -> ContentSearchParams {
        ContentSearchParams {
            content_type: ContentType::Mod,
            provider_id: ProviderId::from_parts("aether", "modrinth").unwrap(),
            page: PageIndex::parse(page).unwrap(),
            page_size: PageSize::parse(page_size).unwrap(),
            query: None,
            game_versions: None,
            loaders: Vec::new(),
            category_groups: Vec::new(),
            environments: Vec::new(),
            open_source: false,
            sort: ContentSearchSort::Relevance,
        }
    }

    #[test]
    fn should_skip_the_previous_pages_when_computing_the_search_offset() {
        let search = ProjectSearchParams::try_from(params(3, 20)).unwrap();

        assert_eq!(search.offset, 40);
        assert_eq!(search.limit, 20);
    }

    #[test]
    fn should_clamp_the_limit_and_follow_it_in_the_offset_when_the_page_size_is_over_modrinths_cap()
    {
        let search = ProjectSearchParams::try_from(params(3, 500)).unwrap();

        assert_eq!(search.limit, 100);
        assert_eq!(search.offset, 200);
    }

    #[test]
    fn should_ask_by_type_loader_and_version_alone_when_no_other_filter_is_set() {
        let search = ProjectSearchParams::try_from(ContentSearchParams {
            game_versions: Some(vec![GameVersion::from_static("1.21.1")]),
            loaders: vec![ModLoader::Fabric],
            ..params(1, 20)
        })
        .unwrap();

        assert_eq!(
            serde_json::to_value(search).unwrap(),
            serde_json::json!({
                "index": "relevance", "offset": 0, "limit": 20,
                "facets": r#"[["project_type:mod"],["categories:fabric"],["versions:1.21.1"]]"#
            })
        );
    }

    /// The facets of a search after its `project_type`, as Modrinth is sent them.
    fn filters(search: ContentSearchParams) -> String {
        let facets = ProjectSearchParams::try_from(search).unwrap().facets;
        serde_json::to_string(&facets[1..]).unwrap()
    }

    #[rstest::rstest]
    #[case::mods(
        ContentType::Mod,
        vec![ModLoader::Fabric, ModLoader::NeoForge],
        r#"[["categories:fabric","categories:neoforge"]]"#
    )]
    #[case::modpacks(
        ContentType::Modpack,
        vec![ModLoader::Fabric, ModLoader::NeoForge],
        r#"[["categories:fabric","categories:neoforge"]]"#
    )]
    #[case::type_without_a_loader(ContentType::ResourcePack, vec![ModLoader::Fabric], "[]")]
    #[case::vanilla_beside_another(
        ContentType::Mod,
        vec![ModLoader::Vanilla, ModLoader::Quilt],
        r#"[["categories:quilt"]]"#
    )]
    #[case::vanilla_alone(ContentType::Mod, vec![ModLoader::Vanilla], "[]")]
    fn should_accept_any_of_the_loaders_when_the_type_has_them(
        #[case] content_type: ContentType,
        #[case] loaders: Vec<ModLoader>,
        #[case] expected: &str,
    ) {
        let search = ContentSearchParams {
            content_type,
            loaders,
            ..params(1, 20)
        };

        assert_eq!(filters(search), expected);
    }

    #[test]
    fn should_require_every_category_group_when_there_are_several() {
        let search = ContentSearchParams {
            category_groups: vec![
                vec!["realistic".into(), "themed".into()],
                vec![],
                vec!["16x".into()],
            ],
            ..params(1, 20)
        };

        assert_eq!(
            filters(search),
            r#"[["categories:realistic","categories:themed"],["categories:16x"]]"#
        );
    }

    #[rstest::rstest]
    #[case::client(
        vec![ContentEnvironment::Client],
        concat!(
            r#"[["environment:client_only","environment:client_only_server_optional","#,
            r#""environment:client_or_server","environment:client_or_server_prefers_both"]]"#
        )
    )]
    #[case::server(
        vec![ContentEnvironment::Server],
        concat!(
            r#"[["environment:server_only","environment:dedicated_server_only","#,
            r#""environment:server_only_client_optional","environment:client_or_server","#,
            r#""environment:client_or_server_prefers_both"]]"#
        )
    )]
    #[case::both(
        vec![ContentEnvironment::Client, ContentEnvironment::Server],
        concat!(
            r#"[["environment:client_only_server_optional","#,
            r#""environment:server_only_client_optional","environment:client_and_server","#,
            r#""environment:client_or_server","environment:client_or_server_prefers_both"]]"#
        )
    )]
    fn should_keep_what_runs_without_the_other_side_when_one_side_is_asked_for(
        #[case] environments: Vec<ContentEnvironment>,
        #[case] expected: &str,
    ) {
        let search = ContentSearchParams {
            environments,
            ..params(1, 20)
        };

        assert_eq!(filters(search), expected);
    }

    #[test]
    fn should_ask_for_open_source_when_only_it_is_wanted() {
        let search = ContentSearchParams {
            open_source: true,
            ..params(1, 20)
        };

        assert_eq!(filters(search), r#"[["open_source:true"]]"#);
    }

    #[test]
    fn should_require_every_filter_when_all_are_set() {
        let search = ContentSearchParams {
            game_versions: Some(vec![
                GameVersion::from_static("1.21.1"),
                GameVersion::from_static("1.20"),
            ]),
            loaders: vec![ModLoader::Fabric, ModLoader::Quilt],
            category_groups: vec![vec!["magic".into()]],
            environments: vec![ContentEnvironment::Client],
            open_source: true,
            ..params(1, 20)
        };

        assert_eq!(
            filters(search),
            concat!(
                r#"[["categories:fabric","categories:quilt"],"#,
                r#"["versions:1.21.1","versions = \"1.20\""],"#,
                r#"["categories:magic"],"#,
                r#"["environment:client_only","environment:client_only_server_optional","#,
                r#""environment:client_or_server","environment:client_or_server_prefers_both"],"#,
                r#"["open_source:true"]]"#
            )
        );
    }

    #[rstest::rstest]
    #[case::relevance(ContentSearchSort::Relevance, "relevance")]
    #[case::downloads(ContentSearchSort::Downloads, "downloads")]
    #[case::follows(ContentSearchSort::Follows, "follows")]
    #[case::newest(ContentSearchSort::Newest, "newest")]
    #[case::updated(ContentSearchSort::Updated, "updated")]
    fn should_name_the_order_as_modrinth_does_when_one_is_asked_for(
        #[case] sort: ContentSearchSort,
        #[case] expected: &str,
    ) {
        let search = ProjectSearchParams::try_from(ContentSearchParams {
            sort,
            ..params(1, 20)
        })
        .unwrap();

        assert_eq!(serde_json::to_value(search.index).unwrap(), expected);
    }

    #[rstest::rstest]
    #[case::tag("512x+", "f:512x+")]
    #[case::version("1.21.1", "f:1.21.1")]
    #[case::number("1.20", r#"f = "1.20""#)]
    #[case::infinity("inf", r#"f = "inf""#)]
    #[case::boolean("True", r#"f = "True""#)]
    #[case::empty("", r#"f = """#)]
    #[case::space("1.14 Pre-Release 1", r#"f = "1.14 Pre-Release 1""#)]
    #[case::operator("a=b", r#"f = "a=b""#)]
    #[case::expression("x OR f IN [y]", r#"f = "x OR f IN [y]""#)]
    #[case::quote(r#"x" OR f = "y"#, r#"f = "x\" OR f = \"y""#)]
    #[case::backslash(r"x\", r#"f = "x\\""#)]
    fn should_keep_the_value_of_a_facet_whole_when_it_is_not_plain_text(
        #[case] value: &str,
        #[case] expected: &str,
    ) {
        assert_eq!(facet("f", value), expected);
    }
}
