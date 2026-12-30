use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::v0::{ContentTypeDto, ModLoaderDto, ProviderIdDto};

/// What to search for. A result fits every filter, and a filter of several values by any one of
/// them; an empty or absent filter asks for nothing.
#[derive(Debug, Clone, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentSearchParamsDto {
    pub content_type: ContentTypeDto,
    pub provider_id: ProviderIdDto,
    pub page: u32,
    pub page_size: u32,
    pub query: Option<String>,
    pub game_versions: Option<Vec<String>>,
    /// The loader when exactly one is asked for, for a plugin that does not read `loaders`. None
    /// means any loader or one of several.
    pub loader: Option<ModLoaderDto>,
    /// All the loaders asked for. A launcher older than this field sends only `loader`.
    #[serde(default)]
    pub loaders: Vec<ModLoaderDto>,
    /// Each group is a filter of its own, such as the theme and the resolution of a resource pack.
    /// The names are the provider's.
    #[serde(default)]
    pub category_groups: Vec<Vec<String>>,
    /// The sides asked for. One alone: content that runs there with nothing installed on the
    /// other. Both: content with a use on the two together.
    #[serde(default)]
    pub environments: Vec<ContentEnvironmentDto>,
    /// Only content under an open source license.
    #[serde(default)]
    pub open_source: bool,
    #[serde(default)]
    pub sort: ContentSearchSortDto,
}

/// A side of the game that content runs on.
#[derive(Debug, Clone, Copy, Serialize, JsonSchema, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ContentEnvironmentDto {
    Client,
    Server,
    /// A value this version of the API does not know: a newer launcher sent it. Skip it.
    #[serde(other)]
    Unknown,
}

/// What comes first in the results of a search.
#[derive(Debug, Clone, Copy, Default, Serialize, JsonSchema, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ContentSearchSortDto {
    /// The best match of the query.
    #[default]
    Relevance,
    Downloads,
    Follows,
    /// The latest published.
    Newest,
    /// The latest updated.
    Updated,
    /// A value this version of the API does not know: a newer launcher sent it. Read it as
    /// `relevance`.
    #[serde(other)]
    Unknown,
}
