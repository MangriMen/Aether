use crate::features::instance::{ContentItem, ContentVersionId, ProviderId};

#[derive(Clone, Debug)]
pub struct ContentCompatibilityCheckParams {
    pub provider_id: ProviderId,
    pub content_item: ContentItem,
    /// Answer for this version alone instead of any version of the item. A provider that cannot
    /// tell versions apart answers for the item.
    pub version_id: Option<ContentVersionId>,
}
