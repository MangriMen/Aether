use std::ops::Deref;

use uuid::Uuid;

use crate::{
    features::minecraft::{GameVersion, ModLoader},
    shared::web_url::{HttpUrl, HttpsUrl},
};

use super::{
    ContentId, ContentInstallOutcome, ContentType, ContentVersionId, InstanceId, PageIndex,
    PageSize, ProviderId,
};

/// A result fits every filter, and a filter of several values by any one of them. An empty filter
/// asks for nothing.
#[derive(Clone, Debug)]
pub struct ContentSearchParams {
    pub content_type: ContentType,
    pub provider_id: ProviderId,
    pub page: PageIndex,
    pub page_size: PageSize,
    pub query: Option<String>,
    pub game_versions: Option<Vec<GameVersion>>,
    pub loaders: Vec<ModLoader>,
    /// Each group is a filter of its own, such as the theme and the resolution of a resource pack.
    /// The names are the provider's.
    pub category_groups: Vec<Vec<String>>,
    /// One side alone: content that runs there with nothing installed on the other. Both:
    /// content with a use on the two together.
    pub environments: Vec<ContentEnvironment>,
    /// Only content under an open source license.
    pub open_source: bool,
    pub sort: ContentSearchSort,
}

/// A side of the game that content runs on.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ContentEnvironment {
    Client,
    Server,
}

/// What comes first in the results of a search.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum ContentSearchSort {
    /// The best match of the query.
    #[default]
    Relevance,
    Downloads,
    Follows,
    /// The latest published.
    Newest,
    /// The latest updated.
    Updated,
}

#[derive(Clone, Debug)]
pub struct ContentSearchResult {
    pub page: PageIndex,
    pub page_size: PageSize,
    pub page_count: u32,
    /// How many items fit the search on all its pages. `None` when the provider does not say.
    pub total_count: Option<u32>,
    pub provider_id: ProviderId,
    pub items: Vec<ContentItem>,
}

#[derive(Clone, Debug)]
pub struct BaseContentParams {
    pub content_id: ContentId,
    pub content_version: Option<ContentVersionId>,
    pub provider_id: ProviderId,
}

#[derive(Clone, Debug)]
pub struct AtomicInstallParams {
    pub base: BaseContentParams,
    pub instance_id: InstanceId,
    pub game_version: GameVersion,
    pub loader: Option<ModLoader>,
    pub content_type: ContentType,
    /// What the caller knows the content by, to show the install under. Told and not asked of the
    /// provider: an install that fails for want of a connection has a name too.
    pub content_name: Option<String>,
    /// Install the content alone, whatever it needs: the way around a library whose file is
    /// broken where it is downloaded from.
    pub skip_dependencies: bool,
}

impl Deref for AtomicInstallParams {
    type Target = BaseContentParams;

    fn deref(&self) -> &Self::Target {
        &self.base
    }
}

/// Content for an instance that is about to be created: what the instance runs says the rest of
/// [`AtomicInstallParams`].
#[derive(Clone, Debug)]
pub struct NewInstanceContent {
    pub base: BaseContentParams,
    pub content_type: ContentType,
    /// See [`AtomicInstallParams::content_name`].
    pub content_name: Option<String>,
}

/// An instance created for content.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CreatedInstance {
    pub instance_id: InstanceId,
    /// `None` when the content was not installed: the instance is there all the same.
    pub content: Option<ContentInstallOutcome>,
}

#[derive(Clone, Debug)]
pub struct ModpackInstallParams {
    pub base: BaseContentParams,
}

impl Deref for ModpackInstallParams {
    type Target = BaseContentParams;

    fn deref(&self) -> &Self::Target {
        &self.base
    }
}

#[derive(Clone, Debug)]
pub enum ContentInstallParams {
    Atomic(AtomicInstallParams),
    Modpack(ModpackInstallParams),
}

impl ContentInstallParams {
    pub fn provider(&self) -> &ProviderId {
        match self {
            Self::Atomic(p) => &p.base.provider_id,
            Self::Modpack(p) => &p.base.provider_id,
        }
    }
}

/// A content install in progress.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ContentInstall {
    /// Tells this run from any other, an earlier one of the same content included.
    pub install_id: Uuid,
    pub provider_id: ProviderId,
    pub content_id: ContentId,
    /// The instance the content goes into; `None` for a modpack, which creates its own.
    pub instance_id: Option<InstanceId>,
}

#[derive(Clone, Debug)]
pub struct ContentItem {
    pub id: String,
    pub slug: String,
    pub name: String,
    pub description: Option<String>,
    pub long_description: Option<String>,
    pub author: String,
    /// The content's page, to link to.
    pub url: Option<HttpUrl>,
    pub icon_url: Option<HttpsUrl>,
    /// The provider's own list, whose meaning differs by where the item came from. See
    /// [`Self::game_versions`] for game versions.
    pub versions: Vec<String>,
    pub content_type: ContentType,
    pub downloads: Option<u64>,
    /// As the provider writes it, RFC 3339 for Modrinth.
    pub date_updated: Option<String>,
    /// Without the loaders, which are in [`Self::loaders`].
    pub categories: Vec<String>,
    /// Empty when the provider does not say, or names none the launcher knows: not "runs on
    /// nothing".
    pub loaders: Vec<ModLoader>,
    /// The content runs on [`Self::loaders`] and also comes as a datapack, which needs none of
    /// them.
    pub also_datapack: bool,
    pub game_versions: Vec<GameVersion>,
    pub license: Option<ContentLicense>,
    pub client_side: Option<ContentSideSupport>,
    pub server_side: Option<ContentSideSupport>,
    pub links: ContentLinks,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ContentLicense {
    /// An SPDX identifier or the provider's own.
    pub id: String,
    pub name: Option<String>,
    pub url: Option<HttpUrl>,
}

/// Whether content is needed on one side of the game.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ContentSideSupport {
    Required,
    Optional,
    Unsupported,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ContentLinks {
    pub issues: Option<HttpUrl>,
    pub source: Option<HttpUrl>,
    pub wiki: Option<HttpUrl>,
    pub discord: Option<HttpUrl>,
    /// Where the authors take support.
    pub donations: Vec<ContentDonationLink>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ContentDonationLink {
    /// The provider's id of the site, such as `patreon`.
    pub platform: String,
    pub url: HttpsUrl,
}
