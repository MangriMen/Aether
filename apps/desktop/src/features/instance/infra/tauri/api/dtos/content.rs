use aether_core::features::{
    instance::{
        AtomicInstallParams, BaseContentParams, ContentCategory, ContentCategoryGroup,
        ContentDonationLink, ContentEnvironment, ContentInstallParams, ContentItem, ContentLicense,
        ContentLinks, ContentLoaderFilter, ContentSearchCapabilities,
        ContentSearchCapabilitiesParams, ContentSearchParams, ContentSearchResult,
        ContentSearchSort, ContentSideSupport, CreatedInstance, InstanceError, InstanceId,
        ModpackInstallParams, NewInstanceContent, PageIndex, PageSize, ProviderId,
    },
    minecraft::GameVersion,
};
use aether_core::shared::web_url::display_url;
use serde::{Deserialize, Serialize};
use serde_with::{DisplayFromStr, serde_as};
use specta::Type;

use crate::features::{instance::infra::ContentTypeDto, minecraft::infra::ModLoaderDto};

#[serde_as]
#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentSearchParamsDto {
    pub content_type: ContentTypeDto,

    pub provider_id: ProviderIdDto,

    #[specta(type = String)]
    #[serde_as(as = "DisplayFromStr")]
    pub page: i64,

    #[specta(type = String)]
    #[serde_as(as = "DisplayFromStr")]
    pub page_size: i64,

    #[specta(optional)]
    pub query: Option<String>,

    #[specta(optional)]
    pub game_versions: Option<Vec<String>>,

    #[specta(optional)]
    pub loaders: Option<Vec<ModLoaderDto>>,

    /// A result fits every group, by any name in it.
    #[specta(optional)]
    pub category_groups: Option<Vec<Vec<String>>>,

    #[specta(optional)]
    pub environments: Option<Vec<ContentEnvironmentDto>>,

    #[specta(optional)]
    pub open_source: Option<bool>,

    #[specta(optional)]
    pub sort: Option<ContentSearchSortDto>,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Type)]
#[serde(rename_all = "snake_case")]
pub enum ContentEnvironmentDto {
    Client,
    Server,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Type)]
#[serde(rename_all = "snake_case")]
pub enum ContentSearchSortDto {
    Relevance,
    Downloads,
    Follows,
    Newest,
    Updated,
}

#[serde_as]
#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentSearchResultDto {
    #[specta(type = String)]
    #[serde_as(as = "DisplayFromStr")]
    pub page: i64,

    #[specta(type = String)]
    #[serde_as(as = "DisplayFromStr")]
    pub page_size: i64,

    #[specta(type = String)]
    #[serde_as(as = "DisplayFromStr")]
    pub page_count: i64,

    pub total_count: Option<u32>,

    pub provider_id: ProviderIdDto,

    pub items: Vec<ContentItemDto>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentSearchCapabilitiesParamsDto {
    pub provider_id: ProviderIdDto,
    pub content_type: ContentTypeDto,
}

/// What the search of a provider can filter by for one type of content. A filter that is not here
/// is not to be offered.
#[expect(
    clippy::struct_excessive_bools,
    reason = "each filter is supported or not on its own"
)]
#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentSearchCapabilitiesDto {
    pub game_versions: bool,
    pub loaders: ContentLoaderFilterDto,
    /// What is picked in one group goes to the search as one group of `categoryGroups`.
    pub category_groups: Vec<ContentCategoryGroupDto>,
    /// There are more categories, but they could not be listed now. Worth asking again later.
    pub categories_unavailable: bool,
    pub environments: bool,
    pub open_source: bool,
    /// Never empty: `relevance` comes first.
    pub sorts: Vec<ContentSearchSortDto>,
    /// Whether the search tells `totalCount`.
    pub total_count: bool,
}

/// How many loaders one search can ask for.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Type)]
#[serde(rename_all = "snake_case")]
pub enum ContentLoaderFilterDto {
    None,
    One,
    Several,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentCategoryGroupDto {
    pub id: String,
    /// The name the provider gives, if any. In its own language.
    pub name: Option<String>,
    pub categories: Vec<ContentCategoryDto>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentCategoryDto {
    /// What the search takes in `categoryGroups`.
    pub id: String,
    /// The name the provider gives, if any. In its own language.
    pub name: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Hash, Type)]
#[serde(rename_all = "camelCase")]
pub struct ProviderIdDto {
    pub plugin_id: String,
    pub capability_id: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct BaseContentParamsDto {
    pub content_id: String,
    #[specta(optional)]
    pub content_version: Option<String>,
    pub provider_id: ProviderIdDto,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct AtomicInstallParamsDto {
    #[serde(flatten)]
    pub base: BaseContentParamsDto,
    pub instance_id: String,
    pub game_version: String,
    #[specta(optional)]
    pub loader: Option<ModLoaderDto>,
    pub content_type: ContentTypeDto,
    /// The name of the content, for the bar of the install.
    #[specta(optional)]
    pub content_name: Option<String>,
    /// `true` installs the content alone; without it, what the content needs is installed too.
    #[specta(optional)]
    pub skip_dependencies: Option<bool>,
}

/// Content for an instance that is about to be created. Not a modpack: it makes its own.
#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct NewInstanceContentDto {
    #[serde(flatten)]
    pub base: BaseContentParamsDto,
    pub content_type: ContentTypeDto,
    /// The name of the content, for the bar of the install.
    #[specta(optional)]
    pub content_name: Option<String>,
}

#[derive(Serialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct CreatedInstanceDto {
    pub instance_id: String,
    /// `false` when the install failed, which an event has told of, or was called off.
    pub content_installed: bool,
    /// See `install_content`.
    pub installed_as: Option<ContentTypeDto>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ModpackInstallParamsDto {
    #[serde(flatten)]
    pub base: BaseContentParamsDto,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(tag = "type", content = "data", rename_all = "snake_case")]
pub enum ContentInstallParamsDto {
    Atomic(AtomicInstallParamsDto),
    Modpack(ModpackInstallParamsDto),
}

#[serde_as]
#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentItemDto {
    pub id: String,
    pub slug: String,
    pub name: String,
    pub description: Option<String>,
    pub long_description: Option<String>,
    pub author: String,
    pub url: String,
    pub icon_url: String,
    pub versions: Vec<String>,
    pub content_type: ContentTypeDto,
    #[specta(type = Option<String>)]
    #[serde_as(as = "Option<DisplayFromStr>")]
    pub downloads: Option<u64>,
    pub date_updated: Option<String>,
    pub categories: Vec<String>,
    pub loaders: Vec<ModLoaderDto>,
    pub also_datapack: bool,
    pub game_versions: Vec<String>,
    pub license: Option<ContentLicenseDto>,
    pub client_side: Option<ContentSideSupportDto>,
    pub server_side: Option<ContentSideSupportDto>,
    pub links: ContentLinksDto,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentLicenseDto {
    pub id: String,
    pub name: Option<String>,
    pub url: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Type)]
#[serde(rename_all = "snake_case")]
pub enum ContentSideSupportDto {
    Required,
    Optional,
    Unsupported,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentLinksDto {
    pub issues: Option<String>,
    pub source: Option<String>,
    pub wiki: Option<String>,
    pub discord: Option<String>,
    pub donations: Vec<ContentDonationLinkDto>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentDonationLinkDto {
    pub platform: String,
    pub url: String,
}

impl From<ContentLicense> for ContentLicenseDto {
    fn from(value: ContentLicense) -> Self {
        Self {
            id: value.id,
            name: value.name,
            url: value.url.map(String::from),
        }
    }
}

impl From<ContentLicenseDto> for ContentLicense {
    fn from(value: ContentLicenseDto) -> Self {
        Self {
            id: value.id,
            name: value.name,
            url: display_url("license of a content item from the UI", value.url),
        }
    }
}

impl From<ContentSideSupport> for ContentSideSupportDto {
    fn from(value: ContentSideSupport) -> Self {
        match value {
            ContentSideSupport::Required => Self::Required,
            ContentSideSupport::Optional => Self::Optional,
            ContentSideSupport::Unsupported => Self::Unsupported,
        }
    }
}

impl From<ContentSideSupportDto> for ContentSideSupport {
    fn from(value: ContentSideSupportDto) -> Self {
        match value {
            ContentSideSupportDto::Required => Self::Required,
            ContentSideSupportDto::Optional => Self::Optional,
            ContentSideSupportDto::Unsupported => Self::Unsupported,
        }
    }
}

impl From<ContentLinks> for ContentLinksDto {
    fn from(value: ContentLinks) -> Self {
        Self {
            issues: value.issues.map(String::from),
            source: value.source.map(String::from),
            wiki: value.wiki.map(String::from),
            discord: value.discord.map(String::from),
            donations: value
                .donations
                .into_iter()
                .map(|link| ContentDonationLinkDto {
                    platform: link.platform,
                    url: link.url.into(),
                })
                .collect(),
        }
    }
}

impl From<ContentLinksDto> for ContentLinks {
    fn from(value: ContentLinksDto) -> Self {
        Self {
            issues: display_url("issue tracker of a content item from the UI", value.issues),
            source: display_url("source of a content item from the UI", value.source),
            wiki: display_url("wiki of a content item from the UI", value.wiki),
            discord: display_url(
                "Discord invite of a content item from the UI",
                value.discord,
            ),
            donations: value
                .donations
                .into_iter()
                .filter_map(|link| {
                    Some(ContentDonationLink {
                        platform: link.platform,
                        url: display_url(
                            "donation page of a content item from the UI",
                            Some(link.url),
                        )?,
                    })
                })
                .collect(),
        }
    }
}

impl TryFrom<ContentSearchParamsDto> for ContentSearchParams {
    type Error = InstanceError;

    fn try_from(value: ContentSearchParamsDto) -> Result<Self, Self::Error> {
        Ok(Self {
            content_type: value.content_type.into(),
            provider_id: value.provider_id.try_into()?,
            page: PageIndex::parse(value.page)?,
            page_size: PageSize::parse(value.page_size)?,
            query: value.query,
            game_versions: value
                .game_versions
                .map(|versions| {
                    versions
                        .into_iter()
                        .map(GameVersion::try_from)
                        .collect::<Result<_, _>>()
                })
                .transpose()?,
            loaders: into_list(value.loaders),
            // An empty group asks for nothing, but a plugin could read it as "none fits".
            category_groups: value
                .category_groups
                .unwrap_or_default()
                .into_iter()
                .filter(|group| !group.is_empty())
                .collect(),
            environments: into_list(value.environments),
            open_source: value.open_source.unwrap_or_default(),
            sort: value.sort.map_or_default(Into::into),
        })
    }
}

fn into_list<T, U: From<T>>(values: Option<Vec<T>>) -> Vec<U> {
    values.into_iter().flatten().map(U::from).collect()
}

impl From<ContentEnvironmentDto> for ContentEnvironment {
    fn from(value: ContentEnvironmentDto) -> Self {
        match value {
            ContentEnvironmentDto::Client => Self::Client,
            ContentEnvironmentDto::Server => Self::Server,
        }
    }
}

impl From<ContentSearchSortDto> for ContentSearchSort {
    fn from(value: ContentSearchSortDto) -> Self {
        match value {
            ContentSearchSortDto::Relevance => Self::Relevance,
            ContentSearchSortDto::Downloads => Self::Downloads,
            ContentSearchSortDto::Follows => Self::Follows,
            ContentSearchSortDto::Newest => Self::Newest,
            ContentSearchSortDto::Updated => Self::Updated,
        }
    }
}

impl From<ContentSearchSort> for ContentSearchSortDto {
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

impl TryFrom<ContentSearchCapabilitiesParamsDto> for ContentSearchCapabilitiesParams {
    type Error = InstanceError;

    fn try_from(value: ContentSearchCapabilitiesParamsDto) -> Result<Self, Self::Error> {
        Ok(Self {
            provider_id: value.provider_id.try_into()?,
            content_type: value.content_type.into(),
        })
    }
}

impl From<ContentSearchCapabilities> for ContentSearchCapabilitiesDto {
    fn from(value: ContentSearchCapabilities) -> Self {
        Self {
            game_versions: value.game_versions,
            loaders: value.loaders.into(),
            category_groups: value.category_groups.into_iter().map(Into::into).collect(),
            categories_unavailable: value.categories_unavailable,
            environments: value.environments,
            open_source: value.open_source,
            sorts: value.sorts.into_iter().map(Into::into).collect(),
            total_count: value.total_count,
        }
    }
}

impl From<ContentLoaderFilter> for ContentLoaderFilterDto {
    fn from(value: ContentLoaderFilter) -> Self {
        match value {
            ContentLoaderFilter::None => Self::None,
            ContentLoaderFilter::One => Self::One,
            ContentLoaderFilter::Several => Self::Several,
        }
    }
}

impl From<ContentCategoryGroup> for ContentCategoryGroupDto {
    fn from(value: ContentCategoryGroup) -> Self {
        Self {
            id: value.id,
            name: value.name,
            categories: value.categories.into_iter().map(Into::into).collect(),
        }
    }
}

impl From<ContentCategory> for ContentCategoryDto {
    fn from(value: ContentCategory) -> Self {
        Self {
            id: value.id,
            name: value.name,
        }
    }
}

impl From<ContentSearchResult> for ContentSearchResultDto {
    fn from(value: ContentSearchResult) -> Self {
        Self {
            page: value.page.into(),
            page_size: value.page_size.into(),
            page_count: i64::from(value.page_count),
            total_count: value.total_count,
            provider_id: value.provider_id.into(),
            items: value.items.into_iter().map(Into::into).collect(),
        }
    }
}

/// An id that does not parse names no provider, hence [`InstanceError::ContentProviderNotFound`].
impl TryFrom<ProviderIdDto> for ProviderId {
    type Error = InstanceError;

    fn try_from(value: ProviderIdDto) -> Result<Self, Self::Error> {
        Self::from_parts(&value.plugin_id, &value.capability_id).map_err(|_| {
            InstanceError::ContentProviderNotFound {
                plugin_id: value.plugin_id,
                capability_id: value.capability_id,
            }
        })
    }
}

impl From<ProviderId> for ProviderIdDto {
    fn from(value: ProviderId) -> Self {
        Self {
            plugin_id: value.plugin_id.into(),
            capability_id: value.capability_id.into(),
        }
    }
}

impl TryFrom<BaseContentParamsDto> for BaseContentParams {
    type Error = InstanceError;

    fn try_from(value: BaseContentParamsDto) -> Result<Self, Self::Error> {
        Ok(Self {
            content_id: value.content_id.try_into()?,
            content_version: value.content_version.map(TryInto::try_into).transpose()?,
            provider_id: value.provider_id.try_into()?,
        })
    }
}

impl TryFrom<AtomicInstallParamsDto> for AtomicInstallParams {
    type Error = InstanceError;

    fn try_from(value: AtomicInstallParamsDto) -> Result<Self, Self::Error> {
        Ok(Self {
            base: value.base.try_into()?,
            instance_id: InstanceId::try_from(value.instance_id)?,
            game_version: GameVersion::try_from(value.game_version)?,
            loader: value.loader.map(Into::into),
            content_type: value.content_type.into(),
            content_name: value.content_name,
            skip_dependencies: value.skip_dependencies.unwrap_or_default(),
        })
    }
}

impl From<AtomicInstallParams> for AtomicInstallParamsDto {
    fn from(value: AtomicInstallParams) -> Self {
        Self {
            base: BaseContentParamsDto {
                content_id: value.base.content_id.to_string(),
                content_version: value.base.content_version.map(|id| id.to_string()),
                provider_id: value.base.provider_id.into(),
            },
            instance_id: value.instance_id.to_string(),
            game_version: value.game_version.to_string(),
            loader: value.loader.map(Into::into),
            content_type: value.content_type.into(),
            content_name: value.content_name,
            skip_dependencies: Some(value.skip_dependencies),
        }
    }
}

impl TryFrom<NewInstanceContentDto> for NewInstanceContent {
    type Error = InstanceError;

    fn try_from(value: NewInstanceContentDto) -> Result<Self, Self::Error> {
        Ok(Self {
            base: value.base.try_into()?,
            content_type: value.content_type.into(),
            content_name: value.content_name,
        })
    }
}

impl From<CreatedInstance> for CreatedInstanceDto {
    fn from(value: CreatedInstance) -> Self {
        Self {
            instance_id: value.instance_id.to_string(),
            content_installed: value.content.is_some(),
            installed_as: value
                .content
                .and_then(|outcome| outcome.installed_as)
                .map(Into::into),
        }
    }
}

impl TryFrom<ModpackInstallParamsDto> for ModpackInstallParams {
    type Error = InstanceError;

    fn try_from(value: ModpackInstallParamsDto) -> Result<Self, Self::Error> {
        Ok(Self {
            base: value.base.try_into()?,
        })
    }
}

impl TryFrom<ContentInstallParamsDto> for ContentInstallParams {
    type Error = InstanceError;

    fn try_from(value: ContentInstallParamsDto) -> Result<Self, Self::Error> {
        Ok(match value {
            ContentInstallParamsDto::Atomic(x) => Self::Atomic(x.try_into()?),
            ContentInstallParamsDto::Modpack(x) => Self::Modpack(x.try_into()?),
        })
    }
}

impl From<ContentItem> for ContentItemDto {
    fn from(value: ContentItem) -> Self {
        Self {
            id: value.id,
            slug: value.slug,
            name: value.name,
            description: value.description,
            long_description: value.long_description,
            author: value.author,
            url: value.url.map_or_default(String::from),
            icon_url: value.icon_url.map_or_default(String::from),
            versions: value.versions,
            content_type: value.content_type.into(),
            downloads: value.downloads,
            date_updated: value.date_updated,
            categories: value.categories,
            loaders: value.loaders.into_iter().map(Into::into).collect(),
            also_datapack: value.also_datapack,
            game_versions: value.game_versions.into_iter().map(String::from).collect(),
            license: value.license.map(Into::into),
            client_side: value.client_side.map(Into::into),
            server_side: value.server_side.map(Into::into),
            links: value.links.into(),
        }
    }
}

/// The item comes back from the UI as it was sent there, so its links are only checked again.
impl From<ContentItemDto> for ContentItem {
    fn from(value: ContentItemDto) -> Self {
        Self {
            id: value.id,
            slug: value.slug,
            name: value.name,
            description: value.description,
            long_description: value.long_description,
            author: value.author,
            url: display_url("page of a content item from the UI", Some(value.url)),
            icon_url: display_url("icon of a content item from the UI", Some(value.icon_url)),
            versions: value.versions,
            content_type: value.content_type.into(),
            downloads: value.downloads,
            date_updated: value.date_updated,
            categories: value.categories,
            loaders: value.loaders.into_iter().map(Into::into).collect(),
            also_datapack: value.also_datapack,
            game_versions: GameVersion::parse_list(value.game_versions, "content item from the UI"),
            license: value.license.map(Into::into),
            client_side: value.client_side.map(Into::into),
            server_side: value.server_side.map(Into::into),
            links: value.links.into(),
        }
    }
}

#[cfg(test)]
mod tests {
    use aether_core::features::{instance::ContentType, minecraft::ModLoader};
    use aether_core::shared::web_url::HttpUrl;

    use super::*;

    fn base(content_id: &str, content_version: Option<&str>) -> BaseContentParamsDto {
        BaseContentParamsDto {
            content_id: content_id.into(),
            content_version: content_version.map(Into::into),
            provider_id: ProviderIdDto {
                plugin_id: "aether".into(),
                capability_id: "modrinth".into(),
            },
        }
    }

    #[test]
    fn should_refuse_a_content_id_when_it_is_not_a_valid_id() {
        for bad in ["", " a", "a/b", "a%2e"] {
            let result = BaseContentParams::try_from(base(bad, None));

            assert!(
                matches!(result, Err(InstanceError::InvalidContentId { .. })),
                "{bad:?}"
            );
        }
    }

    #[test]
    fn should_refuse_a_content_version_when_it_is_not_a_valid_id() {
        let result = BaseContentParams::try_from(base("AANobbMI", Some("v?1")));

        assert!(matches!(
            result,
            Err(InstanceError::InvalidContentId { .. })
        ));
    }

    #[test]
    fn should_accept_the_ids_of_a_provider_when_they_are_valid() {
        let params = BaseContentParams::try_from(base("AANobbMI", Some("IZskON6d"))).unwrap();

        assert_eq!(params.content_id.as_str(), "AANobbMI");
        assert_eq!(params.content_version.unwrap().as_str(), "IZskON6d");
    }

    fn search(game_versions: &[&str]) -> ContentSearchParamsDto {
        ContentSearchParamsDto {
            content_type: ContentTypeDto::Mod,
            provider_id: base("AANobbMI", None).provider_id,
            page: 1,
            page_size: 20,
            query: None,
            game_versions: Some(game_versions.iter().map(|v| (*v).to_owned()).collect()),
            loaders: None,
            category_groups: None,
            environments: None,
            open_source: None,
            sort: None,
        }
    }

    #[test]
    fn should_refuse_the_search_when_the_page_or_the_page_size_is_zero() {
        let mut dto = search(&[]);
        dto.page = 0;
        let result = ContentSearchParams::try_from(dto);
        assert!(matches!(
            result,
            Err(InstanceError::InvalidPagination {
                field: aether_core::features::instance::PaginationField::Page,
                ..
            })
        ));

        let mut dto = search(&[]);
        dto.page_size = 0;
        let result = ContentSearchParams::try_from(dto);
        assert!(matches!(
            result,
            Err(InstanceError::InvalidPagination {
                field: aether_core::features::instance::PaginationField::PageSize,
                ..
            })
        ));
    }

    #[test]
    fn should_refuse_the_search_when_a_game_version_is_not_a_valid_id() {
        let result = ContentSearchParams::try_from(search(&["1.21.1", "../x"]));

        assert!(matches!(
            result,
            Err(InstanceError::InvalidGameVersion { ref value, .. }) if value == "../x"
        ));
    }

    #[test]
    fn should_keep_the_game_versions_of_the_search_when_they_are_valid() {
        let params = ContentSearchParams::try_from(search(&["1.21.1", "24w14a"])).unwrap();

        assert_eq!(params.game_versions.unwrap(), ["1.21.1", "24w14a"]);
    }

    #[test]
    fn should_keep_each_catalog_field_in_its_place_when_an_item_goes_to_the_ui() {
        let url = |name: &str| HttpUrl::parse(&format!("https://example.com/{name}")).ok();
        let dto = ContentItemDto::from(ContentItem {
            id: "AANobbMI".into(),
            slug: "sodium".into(),
            name: "Sodium".into(),
            description: None,
            long_description: None,
            author: "jellysquid3".into(),
            url: None,
            icon_url: None,
            versions: vec!["IZskON6d".into()],
            content_type: ContentType::Mod,
            downloads: Some(42),
            date_updated: Some("2024-05-01T00:00:00Z".into()),
            categories: vec!["utility".into()],
            loaders: vec![ModLoader::Fabric],
            also_datapack: true,
            game_versions: vec![GameVersion::from_static("1.21.1")],
            license: Some(ContentLicense {
                id: "MIT".into(),
                name: Some("MIT License".into()),
                url: url("license"),
            }),
            client_side: Some(ContentSideSupport::Required),
            server_side: Some(ContentSideSupport::Unsupported),
            links: ContentLinks {
                issues: url("issues"),
                source: url("source"),
                wiki: url("wiki"),
                discord: url("discord"),
                donations: Vec::new(),
            },
        });
        let page = |name: &str| Some(format!("https://example.com/{name}"));

        assert_eq!(dto.versions, ["IZskON6d"]);
        assert_eq!(dto.downloads, Some(42));
        assert_eq!(dto.date_updated.as_deref(), Some("2024-05-01T00:00:00Z"));
        assert_eq!(dto.categories, ["utility"]);
        assert_eq!(dto.loaders, [ModLoaderDto::Fabric]);
        assert!(dto.also_datapack);
        assert_eq!(dto.game_versions, ["1.21.1"]);
        let license = dto.license.unwrap();
        assert_eq!(license.id, "MIT");
        assert_eq!(license.name.as_deref(), Some("MIT License"));
        assert_eq!(license.url, page("license"));
        assert!(matches!(
            dto.client_side,
            Some(ContentSideSupportDto::Required)
        ));
        assert!(matches!(
            dto.server_side,
            Some(ContentSideSupportDto::Unsupported)
        ));
        assert_eq!(dto.links.issues, page("issues"));
        assert_eq!(dto.links.source, page("source"));
        assert_eq!(dto.links.wiki, page("wiki"));
        assert_eq!(dto.links.discord, page("discord"));
    }

    #[test]
    fn should_refuse_an_install_when_its_game_version_is_not_a_valid_id() {
        let result = AtomicInstallParams::try_from(AtomicInstallParamsDto {
            base: base("AANobbMI", None),
            instance_id: "instance".into(),
            game_version: String::new(),
            loader: None,
            content_type: ContentTypeDto::Mod,
            content_name: None,
            skip_dependencies: None,
        });

        assert!(matches!(
            result,
            Err(InstanceError::InvalidGameVersion { .. })
        ));
    }
}
