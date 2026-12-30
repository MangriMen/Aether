use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::v0::{ContentItemDto, ProviderIdDto};

#[derive(Serialize, JsonSchema, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ContentCompatibilityCheckParamsDto {
    pub provider_id: ProviderIdDto,
    pub content_item: ContentItemDto,
    /// Answer for this version alone instead of any version of the item. A provider that cannot
    /// tell versions apart answers for the item.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version_id: Option<String>,
}
