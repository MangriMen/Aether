use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::v0::{ContentItemDto, ProviderIdDto};

#[derive(Debug, Clone, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentSearchResultDto {
    /// The page the items are of, counted from 1 (the host refuses `0`, also for an empty result).
    pub page: u32,
    /// How many items a page holds, 1 to 1000 (the host refuses anything else).
    pub page_size: u32,
    /// How many pages the search has; `0` for no results.
    pub page_count: u32,
    /// How many items fit the search on all its pages. Absent when unknown.
    #[serde(default)]
    pub total_count: Option<u32>,
    /// Not read by the host: the result is always the provider's that was searched, whatever
    /// this names. Echo the `providerId` of the search.
    pub provider_id: ProviderIdDto,
    pub items: Vec<ContentItemDto>,
}
