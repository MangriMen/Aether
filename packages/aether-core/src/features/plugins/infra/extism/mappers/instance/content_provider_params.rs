use aether_core_plugin_api::v0::{
    ContentEnvironmentDto, ContentSearchParamsDto, ContentSearchResultDto, ContentSearchSortDto,
    ModLoaderDto,
};

use super::UnknownValue;
use crate::features::instance::{
    ContentEnvironment, ContentSearchParams, ContentSearchResult, ContentSearchSort,
};

impl From<ContentSearchParams> for ContentSearchParamsDto {
    fn from(value: ContentSearchParams) -> Self {
        let loaders: Vec<ModLoaderDto> = value.loaders.into_iter().map(Into::into).collect();
        Self {
            content_type: value.content_type.into(),
            provider_id: value.provider_id.into(),
            page: value.page.get(),
            page_size: value.page_size.get(),
            query: value.query,
            game_versions: value
                .game_versions
                .map(|versions| versions.into_iter().map(String::from).collect()),
            // Not the first of several: a plugin that reads only this would hide what fits the
            // others, and showing too much is the lesser harm.
            loader: match loaders[..] {
                [loader] => Some(loader),
                _ => None,
            },
            loaders,
            category_groups: value.category_groups,
            environments: value.environments.into_iter().map(Into::into).collect(),
            open_source: value.open_source,
            sort: value.sort.into(),
        }
    }
}

impl From<ContentEnvironment> for ContentEnvironmentDto {
    fn from(value: ContentEnvironment) -> Self {
        match value {
            ContentEnvironment::Client => Self::Client,
            ContentEnvironment::Server => Self::Server,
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

impl TryFrom<ContentSearchSortDto> for ContentSearchSort {
    type Error = UnknownValue;

    fn try_from(value: ContentSearchSortDto) -> Result<Self, Self::Error> {
        match value {
            ContentSearchSortDto::Relevance => Ok(Self::Relevance),
            ContentSearchSortDto::Downloads => Ok(Self::Downloads),
            ContentSearchSortDto::Follows => Ok(Self::Follows),
            ContentSearchSortDto::Newest => Ok(Self::Newest),
            ContentSearchSortDto::Updated => Ok(Self::Updated),
            ContentSearchSortDto::Unknown => Err(UnknownValue {
                kind: "search order",
                expected: &["relevance", "downloads", "follows", "newest", "updated"],
            }),
        }
    }
}

impl From<ContentSearchResult> for ContentSearchResultDto {
    fn from(value: ContentSearchResult) -> Self {
        Self {
            page: value.page.get(),
            page_size: value.page_size.get(),
            page_count: value.page_count,
            total_count: value.total_count,
            provider_id: value.provider_id.into(),
            items: value.items.into_iter().map(Into::into).collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use aether_core_plugin_api::v0::{ContentTypeDto, ProviderIdDto, wire};
    use rstest::rstest;
    use serde::Deserialize;

    use super::*;
    use crate::features::{
        instance::{ContentType, PageIndex, PageSize, ProviderId},
        minecraft::{GameVersion, ModLoader},
    };

    /// The search as a plugin built before the filters reads it.
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct OldSearchParams {
        content_type: ContentTypeDto,
        provider_id: ProviderIdDto,
        page: u32,
        page_size: u32,
        query: Option<String>,
        game_versions: Option<Vec<String>>,
        loader: Option<ModLoaderDto>,
    }

    fn search(loaders: Vec<ModLoader>) -> ContentSearchParams {
        ContentSearchParams {
            content_type: ContentType::Mod,
            provider_id: ProviderId::from_parts("curseforge", "catalog").unwrap(),
            page: PageIndex::parse(2).unwrap(),
            page_size: PageSize::parse(20).unwrap(),
            query: Some("jei".into()),
            game_versions: Some(vec![GameVersion::from_static("1.21.1")]),
            loaders,
            category_groups: vec![vec!["magic".into(), "food".into()], vec!["16x".into()]],
            environments: vec![ContentEnvironment::Client, ContentEnvironment::Server],
            open_source: true,
            sort: ContentSearchSort::Updated,
        }
    }

    #[rstest]
    #[case::none(vec![], None)]
    #[case::one(vec![ModLoader::Fabric], Some(ModLoaderDto::Fabric))]
    #[case::several(vec![ModLoader::Fabric, ModLoader::Quilt], None)]
    fn should_give_an_old_plugin_the_loader_when_exactly_one_is_asked_for(
        #[case] loaders: Vec<ModLoader>,
        #[case] expected: Option<ModLoaderDto>,
    ) {
        let bytes = wire::encode(&ContentSearchParamsDto::from(search(loaders))).unwrap();

        let old: OldSearchParams = wire::decode(&bytes).unwrap();

        assert_eq!(old.loader, expected);
        assert_eq!(old.content_type, ContentTypeDto::Mod);
        assert_eq!(old.provider_id.plugin_id, "curseforge");
        assert_eq!((old.page, old.page_size), (2, 20));
        assert_eq!(old.query.as_deref(), Some("jei"));
        assert_eq!(old.game_versions.unwrap(), ["1.21.1"]);
    }

    #[test]
    fn should_give_a_plugin_every_filter_when_all_are_set() {
        let dto = ContentSearchParamsDto::from(search(vec![ModLoader::Fabric, ModLoader::Quilt]));

        assert_eq!(dto.loaders, [ModLoaderDto::Fabric, ModLoaderDto::Quilt]);
        assert_eq!(dto.category_groups, [vec!["magic", "food"], vec!["16x"]]);
        assert_eq!(
            dto.environments,
            [ContentEnvironmentDto::Client, ContentEnvironmentDto::Server]
        );
        assert!(dto.open_source);
        assert_eq!(dto.sort, ContentSearchSortDto::Updated);
    }
}
