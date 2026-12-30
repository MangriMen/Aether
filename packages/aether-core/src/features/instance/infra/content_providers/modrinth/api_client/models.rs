use reqwest::header::{HeaderMap, HeaderValue};
use serde::{Deserialize, Serialize, Serializer};
use std::{collections::HashMap, sync::LazyLock};

pub(crate) const MODRINTH_API_URL: &str = "https://api.modrinth.com/v2";
/// Version 3 of the API, for what version 2 lacks: organizations, and whether a team member owns
/// the project.
pub(crate) const MODRINTH_API_V3_URL: &str = "https://api.modrinth.com/v3";
pub(crate) const MODRINTH_WEB_URL: &str = "https://modrinth.com";

#[expect(unused, reason = "not used yet")]
pub(crate) static DEFAULT_HEADERS: LazyLock<HeaderMap> = LazyLock::new(|| {
    let mut headers = HeaderMap::new();
    headers.insert("User-Agent", HeaderValue::from_static("MangriMen/aether"));
    headers
});

// --- Request Params ---

#[derive(Serialize, Debug)]
pub(crate) struct ProjectSearchParams {
    pub index: SearchIndex,
    pub offset: i64,
    pub limit: i64,

    #[serde(serialize_with = "serialize_modrinth_facets")]
    pub facets: Vec<Vec<String>>,

    #[serde(skip_serializing_if = "Option::is_none")]
    pub query: Option<String>,
}

#[derive(Serialize, Debug, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub(crate) enum SearchIndex {
    Relevance,
    Downloads,
    Follows,
    Newest,
    Updated,
}

fn serialize_modrinth_facets<S>(facets: &[Vec<String>], s: S) -> Result<S::Ok, S::Error>
where
    S: Serializer,
{
    if facets.is_empty() {
        return s.serialize_none();
    }
    let json = serde_json::to_string(facets).map_err(serde::ser::Error::custom)?;
    s.serialize_str(&json)
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub(crate) struct ProjectVersionsRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub loaders: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub game_versions: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub featured: Option<bool>,
    #[serde(default = "default_true")]
    pub include_changelog: bool,
}

fn default_true() -> bool {
    true
}

impl Default for ProjectVersionsRequest {
    fn default() -> Self {
        Self {
            loaders: None,
            game_versions: None,
            featured: None,
            include_changelog: true,
        }
    }
}

impl ProjectVersionsRequest {
    pub(crate) fn without_changelog() -> Self {
        Self {
            loaders: None,
            game_versions: None,
            featured: None,
            include_changelog: false,
        }
    }
}

// --- Response Objects ---

#[derive(Serialize, Deserialize, Debug)]
pub(crate) struct ProjectSearchResponse {
    pub hits: Vec<Hit>,
    pub offset: u32,
    pub limit: u32,
    pub total_hits: u32,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Hit {
    pub project_id: String,
    pub project_type: String,
    pub slug: String,
    pub author: String,
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub categories: Vec<String>,
    pub display_categories: Vec<String>,
    pub versions: Vec<String>,
    #[serde(default)]
    pub downloads: Option<i64>,
    pub follows: i64,
    pub icon_url: String,
    pub date_created: String,
    #[serde(default)]
    pub date_modified: Option<String>,
    pub latest_version: String,
    /// The license's SPDX identifier alone.
    #[serde(default)]
    pub license: Option<String>,
    #[serde(default)]
    pub client_side: Option<String>,
    #[serde(default)]
    pub server_side: Option<String>,
    pub gallery: Vec<String>,
    pub featured_gallery: Option<String>,
    pub color: Option<i64>,
}

/// A category as `GET /tag/category` lists it and as it is cached, without its icon: that is SVG
/// markup, which is not to reach the UI.
#[derive(Serialize, Deserialize, Debug, Clone)]
pub(crate) struct CategoryResponse {
    /// What a search takes in `categories`.
    pub name: String,
    pub project_type: String,
    /// What kind of category it is: `categories`, `resolutions`, `performance impact`.
    pub header: String,
}

/// A project as `GET /projects` lists it, cut to what [`ContentMetadata`] needs.
///
/// Not [`ProjectResponse`]: one response carries a hundred projects, and a field of one of them
/// that the full model does not expect would fail all hundred.
///
/// [`ContentMetadata`]: crate::features::instance::ContentMetadata
#[derive(Deserialize, Debug)]
pub struct ProjectMetadataResponse {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub icon_url: Option<String>,
    /// The id of the project's team.
    #[serde(default)]
    pub team: Option<String>,
    /// The id of the organization that owns the project, if one does.
    pub organization: Option<String>,
}

/// A member of a team as version 3 of `GET /teams` lists it, cut to what names the owner of a
/// project.
#[derive(Deserialize, Debug)]
pub struct TeamMemberResponse {
    pub team_id: String,
    pub user: TeamMemberUserResponse,
    /// Whether the member owns the project. Version 2 says so only by a role named `Owner`;
    /// version 3 lets the role be any title.
    #[serde(default)]
    pub is_owner: bool,
}

#[derive(Deserialize, Debug)]
pub struct TeamMemberUserResponse {
    pub username: String,
}

/// An organization as version 3 of `GET /organizations` lists it, cut to its name.
#[derive(Deserialize, Debug)]
pub struct OrganizationResponse {
    pub id: String,
    pub name: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ProjectResponse {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub categories: Vec<String>,
    #[serde(default)]
    pub client_side: Option<String>,
    #[serde(default)]
    pub server_side: Option<String>,
    pub body: String,
    pub status: String,
    pub requested_status: Option<serde_json::Value>,
    #[serde(default)]
    pub additional_categories: Vec<String>,
    pub issues_url: Option<String>,
    pub source_url: Option<String>,
    pub wiki_url: Option<String>,
    pub discord_url: Option<String>,
    pub donation_urls: Vec<Option<serde_json::Value>>,
    pub organization: Option<serde_json::Value>,
    pub project_type: String,
    #[serde(default)]
    pub downloads: Option<i64>,
    pub icon_url: Option<String>,
    pub color: Option<i64>,
    pub thread_id: String,
    pub monetization_status: String,
    pub team: String,
    pub body_url: Option<String>,
    pub moderator_message: Option<serde_json::Value>,
    pub published: String,
    #[serde(default)]
    pub updated: Option<String>,
    pub approved: Option<String>,
    pub queued: Option<String>,
    pub followers: i64,
    #[serde(default)]
    pub license: Option<License>,
    pub versions: Vec<String>,
    #[serde(default)]
    pub game_versions: Vec<String>,
    #[serde(default)]
    pub loaders: Vec<String>,
    pub gallery: Vec<Option<serde_json::Value>>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct License {
    pub id: String,
    #[serde(default)]
    pub name: Option<String>,
    pub url: Option<String>,
}

/// A version as `GET /versions` lists it, cut to what [`ContentVersionMetadata`] needs: a
/// hundred versions in one response, read as leniently as [`ProjectMetadataResponse`].
///
/// [`ContentVersionMetadata`]: crate::features::instance::ContentVersionMetadata
#[derive(Deserialize, Debug)]
pub struct VersionMetadataResponse {
    pub id: String,
    pub version_number: String,
    #[serde(default)]
    pub name: Option<String>,
}

/// A version as `GET /versions` lists it, cut to what it depends on.
#[derive(Deserialize, Debug)]
pub struct VersionDependenciesResponse {
    pub id: String,
    pub project_id: String,
    pub dependencies: Vec<ModrinthDependencyResponse>,
}

/// The files to look up by `POST /version_files`.
#[derive(Serialize, Debug)]
pub struct VersionFilesRequest<'a> {
    /// Hex digests, all of `algorithm`.
    pub hashes: &'a [&'a str],
    pub algorithm: &'a str,
}

/// The version a file is of, as `POST /version_files` tells it, cut to what it is.
#[derive(Deserialize, Debug)]
pub struct FileVersionResponse {
    pub id: String,
    pub project_id: String,
    pub loaders: Vec<String>,
    pub files: Vec<VersionFileKindResponse>,
}

/// A file of a version, cut to what it is for.
#[derive(Deserialize, Debug)]
pub struct VersionFileKindResponse {
    pub hashes: Hashes,
    /// What an additional file is (`sources-jar`, `required-resource-pack`); none for the mod.
    pub file_type: Option<String>,
}

impl FileVersionResponse {
    /// The file with this digest, unless it is known to come along with the mod and not be it.
    pub fn main_file(&self, sha1: &str) -> Option<&VersionFileKindResponse> {
        let file = self.files.iter().find(|file| file.hashes.sha1 == sha1)?;
        let is_main = file
            .file_type
            .as_deref()
            .is_none_or(|kind| kind == "unknown");
        is_main.then_some(file)
    }
}

/// An entry of a list the API answers, parsed if it can be: an entry of an unexpected shape is
/// [`Self::Odd`] rather than failing the whole list.
#[derive(Deserialize, Debug)]
#[serde(untagged)]
pub enum Lenient<T> {
    Parsed(T),
    Odd(serde::de::IgnoredAny),
}

impl<T> Lenient<T> {
    pub fn parsed(self) -> Option<T> {
        match self {
            Self::Parsed(value) => Some(value),
            Self::Odd(_) => None,
        }
    }
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ProjectVersionResponse {
    pub id: String,
    pub project_id: String,
    pub author_id: String,
    pub name: String,
    pub version_number: String,
    pub changelog: Option<String>,
    pub dependencies: Vec<ModrinthDependencyResponse>,
    pub game_versions: Vec<String>,
    pub version_type: ModrinthVersionType,
    pub loaders: Vec<String>,
    pub featured: bool,
    pub status: ModrinthVersionStatus,
    pub requested_status: Option<ModrinthRequestedStatus>,
    pub date_published: String,
    pub downloads: i64,
    pub changelog_url: Option<String>,
    pub files: Vec<File>,
}

/// One of a project's `donation_urls`; `id` names the site.
#[derive(Deserialize, Debug, Clone)]
pub struct ModrinthDonationResponse {
    pub id: String,
    pub url: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ModrinthDependencyResponse {
    pub version_id: Option<String>,
    pub project_id: Option<String>,
    pub file_name: Option<String>,
    pub dependency_type: ModrinthDependencyType,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "lowercase")]
pub enum ModrinthVersionType {
    Release,
    Beta,
    Alpha,
    /// A value this version of the launcher does not know: one version with it must not fail
    /// the whole list.
    #[serde(other)]
    Unknown,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "lowercase")]
pub enum ModrinthVersionStatus {
    Listed,
    Archived,
    Draft,
    Unlisted,
    Scheduled,
    /// A value this version of the launcher does not know: one version with it must not fail
    /// the whole list.
    #[serde(other)]
    Unknown,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "lowercase")]
pub enum ModrinthRequestedStatus {
    Listed,
    Archived,
    Draft,
    Unlisted,
    /// A value this version of the launcher does not know: one version with it must not fail
    /// the whole list.
    #[serde(other)]
    Unknown,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "lowercase")]
pub enum ModrinthDependencyType {
    Required,
    Optional,
    Incompatible,
    Embedded,
    /// A value this version of the launcher does not know: one version with it must not fail
    /// the whole list.
    #[serde(other)]
    Unknown,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct File {
    pub hashes: Hashes,
    pub url: String,
    pub filename: String,
    pub primary: bool,
    pub size: i64,
    #[expect(clippy::struct_field_names, reason = "the name is the API field")]
    pub file_type: Option<serde_json::Value>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Hashes {
    pub sha1: String,
    pub sha512: String,
}

// --- Modpack Index (mrpack) ---

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ModrinthIndex {
    pub format_version: u32,
    pub game: String,
    pub version_id: String,
    pub name: String,
    pub summary: Option<String>,
    pub files: Vec<ModrinthIndexFile>,
    pub dependencies: ModrinthDependencies,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ModrinthIndexFile {
    pub path: String,
    pub hashes: Hashes,
    pub env: Option<ModrinthEnv>,
    pub downloads: Vec<String>,
    pub file_size: u64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ModrinthDependencies {
    pub minecraft: String,
    #[serde(flatten)]
    pub loaders: HashMap<String, String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ModrinthEnv {
    pub client: String,
    pub server: String,
}
