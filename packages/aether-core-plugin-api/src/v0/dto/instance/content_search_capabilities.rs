use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::v0::{ContentSearchSortDto, ContentTypeDto};

/// The input of `getSearchCapabilities`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetSearchCapabilitiesParamsDto {
    /// The type of content that is searched for.
    pub content_type: ContentTypeDto,
}

/// The answer of `getSearchCapabilities`: which filters of `ContentSearchParamsDto` the search
/// heeds for one type of content. What is left out is not supported, and the user is not offered
/// it.
#[expect(
    clippy::struct_excessive_bools,
    reason = "each filter is supported or not on its own"
)]
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SearchCapabilitiesDto {
    /// The search reads `gameVersions`.
    pub game_versions: bool,
    /// The search reads `loader`: the user can pick one loader.
    pub loader: bool,
    /// The search reads `loaders`: the user can pick several.
    pub loaders: bool,
    /// The categories to offer. What the user picks in one group comes as one group of
    /// `categoryGroups` of the search.
    pub category_groups: Vec<ContentCategoryGroupDto>,
    /// There are more categories, but they could not be listed now: the network is down, for one.
    pub categories_unavailable: bool,
    /// The search reads `environments`.
    pub environments: bool,
    /// The search reads `openSource`.
    pub open_source: bool,
    /// The values of `sort` the search tells apart. `relevance` is offered always, as a search
    /// that asks for no order has it.
    pub sorts: Vec<ContentSearchSortDto>,
    /// The search answers with `totalCount`.
    pub total_count: bool,
}

/// Categories of one kind, such as the resolutions of resource packs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentCategoryGroupDto {
    pub id: String,
    /// The name to show. Without it the launcher shows its own name for the id, or the id.
    #[serde(default)]
    pub name: Option<String>,
    /// In the order to show them in.
    pub categories: Vec<ContentCategoryDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentCategoryDto {
    /// What the search gets in `categoryGroups`.
    pub id: String,
    /// The name to show. Without it the launcher shows its own name for the id, or the id.
    #[serde(default)]
    pub name: Option<String>,
}
