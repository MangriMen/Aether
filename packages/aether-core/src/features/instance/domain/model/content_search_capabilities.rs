use super::{ContentSearchSort, ContentType};

/// What a provider's search of one type of content can be narrowed and ordered by: which filters
/// of [`ContentSearchParams`](super::ContentSearchParams) it heeds.
#[expect(
    clippy::struct_excessive_bools,
    reason = "each filter is supported or not on its own"
)]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ContentSearchCapabilities {
    pub game_versions: bool,
    pub loaders: ContentLoaderFilter,
    /// What to offer as [`category_groups`](super::ContentSearchParams::category_groups), a group
    /// of names for each group here.
    pub category_groups: Vec<ContentCategoryGroup>,
    /// The provider has more categories than [`Self::category_groups`] lists, but could not name
    /// them now. Asking again later may help.
    pub categories_unavailable: bool,
    pub environments: bool,
    pub open_source: bool,
    /// Starts with [`ContentSearchSort::Relevance`], the order of a search that asks for none.
    pub sorts: Vec<ContentSearchSort>,
    /// Whether a search tells how many items it found.
    pub total_count: bool,
}

/// How many loaders a search can be asked for at once.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ContentLoaderFilter {
    None,
    One,
    /// Any number, for content that runs on any one of them.
    Several,
}

/// Categories of one kind, such as the resolutions of resource packs.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ContentCategoryGroup {
    pub id: String,
    /// The provider's name of the group to show. `None` when it has only the id.
    pub name: Option<String>,
    pub categories: Vec<ContentCategory>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ContentCategory {
    /// What a search takes in [`category_groups`](super::ContentSearchParams::category_groups).
    pub id: String,
    /// The provider's name of the category to show. `None` when it has only the id.
    pub name: Option<String>,
}

impl ContentSearchCapabilities {
    /// What every provider is taken to support while it has not said otherwise.
    pub fn basic(content_type: ContentType) -> Self {
        Self {
            game_versions: true,
            loaders: if content_type.depends_on_loader() {
                ContentLoaderFilter::One
            } else {
                ContentLoaderFilter::None
            },
            category_groups: Vec::new(),
            categories_unavailable: false,
            environments: false,
            open_source: false,
            sorts: vec![ContentSearchSort::Relevance],
            total_count: false,
        }
    }
}
