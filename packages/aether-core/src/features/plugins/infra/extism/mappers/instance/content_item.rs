use aether_core_plugin_api::v0::{
    ContentDonationLinkDto, ContentItemDto, ContentLicenseDto, ContentLinksDto,
    ContentSideSupportDto, ModLoaderDto,
};

use super::UnknownValue;
use crate::features::instance::{
    ContentDonationLink, ContentItem, ContentLicense, ContentLinks, ContentSideSupport,
};
use crate::features::minecraft::{GameVersion, ModLoader};
use crate::shared::web_url::{display_icon_url, display_url};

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
            url: display_url("license of a plugin's content item", value.url),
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

/// A side the launcher does not know is as good as not told.
fn side_support(value: Option<ContentSideSupportDto>) -> Option<ContentSideSupport> {
    match value? {
        ContentSideSupportDto::Required => Some(ContentSideSupport::Required),
        ContentSideSupportDto::Optional => Some(ContentSideSupport::Optional),
        ContentSideSupportDto::Unsupported => Some(ContentSideSupport::Unsupported),
        ContentSideSupportDto::Unknown => None,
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
            issues: display_url("issue tracker of a plugin's content item", value.issues),
            source: display_url("source of a plugin's content item", value.source),
            wiki: display_url("wiki of a plugin's content item", value.wiki),
            discord: display_url("Discord invite of a plugin's content item", value.discord),
            donations: value
                .donations
                .into_iter()
                .filter_map(|link| {
                    Some(ContentDonationLink {
                        platform: link.platform,
                        url: display_url(
                            "donation page of a plugin's content item",
                            Some(link.url),
                        )?,
                    })
                })
                .collect(),
        }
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
            url: value.url.map(String::from),
            icon_url: value.icon_url.map(String::from),
            versions: value.versions,
            content_type: value.content_type.into(),
            downloads: value.downloads,
            date_updated: value.date_updated,
            categories: value.categories,
            loaders: value.loaders.into_iter().map(ModLoaderDto::from).collect(),
            also_datapack: value.also_datapack,
            game_versions: value.game_versions.into_iter().map(String::from).collect(),
            license: value.license.map(Into::into),
            client_side: value.client_side.map(Into::into),
            server_side: value.server_side.map(Into::into),
            links: Some(value.links.into()),
        }
    }
}

impl TryFrom<ContentItemDto> for ContentItem {
    type Error = UnknownValue;

    fn try_from(value: ContentItemDto) -> Result<Self, Self::Error> {
        Ok(Self {
            url: display_url("page of a plugin's content item", value.url),
            icon_url: display_icon_url("icon of a plugin's content item", value.icon_url),
            id: value.id,
            slug: value.slug,
            name: value.name,
            description: value.description,
            long_description: value.long_description,
            author: value.author,
            versions: value.versions,
            content_type: value.content_type.try_into()?,
            downloads: value.downloads,
            date_updated: value.date_updated,
            categories: value.categories,
            // A loader the launcher does not know costs the item only that entry.
            loaders: value
                .loaders
                .into_iter()
                .filter_map(|loader| ModLoader::try_from(loader).ok())
                .collect(),
            also_datapack: value.also_datapack,
            game_versions: GameVersion::parse_list(value.game_versions, "plugin content item"),
            license: value.license.map(Into::into),
            client_side: side_support(value.client_side),
            server_side: side_support(value.server_side),
            links: value.links.map_or_default(Into::into),
        })
    }
}

#[cfg(test)]
mod tests {
    use aether_core_plugin_api::v0::{ContentTypeDto, wire};

    use super::*;
    use crate::shared::web_url::{HttpUrl, HttpsUrl};

    fn dto(url: Option<&str>, icon_url: Option<&str>) -> ContentItemDto {
        ContentItemDto {
            id: "238222".into(),
            slug: "jei".into(),
            name: "JEI".into(),
            description: None,
            long_description: None,
            author: "mezz".into(),
            url: url.map(Into::into),
            icon_url: icon_url.map(Into::into),
            versions: Vec::new(),
            content_type: ContentTypeDto::Mod,
            downloads: None,
            date_updated: None,
            categories: Vec::new(),
            loaders: Vec::new(),
            also_datapack: false,
            game_versions: Vec::new(),
            license: None,
            client_side: None,
            server_side: None,
            links: None,
        }
    }

    /// An answer as a plugin built before the catalog fields writes it, without their keys.
    #[test]
    fn should_read_an_item_with_no_catalog_fields_when_the_plugin_sends_none_of_them() {
        let bytes = wire::encode(&serde_json::json!({
            "id": "238222", "slug": "jei", "name": "JEI", "description": null,
            "longDescription": null, "author": "mezz", "versions": [], "contentType": "mod"
        }))
        .unwrap();

        let item = ContentItem::try_from(wire::decode::<ContentItemDto>(&bytes).unwrap()).unwrap();

        assert_eq!(item.downloads, None);
        assert_eq!(item.date_updated, None);
        assert_eq!(item.categories, Vec::<String>::new());
        assert_eq!(item.loaders, Vec::new());
        assert_eq!(item.game_versions, Vec::<GameVersion>::new());
        assert_eq!(item.license, None);
        assert_eq!(item.client_side, None);
        assert_eq!(item.server_side, None);
        assert_eq!(item.links, ContentLinks::default());
    }

    #[test]
    fn should_keep_the_links_when_they_are_web_urls() {
        let item = ContentItem::try_from(dto(
            Some("http://example.com/jei"),
            Some("https://media.forgecdn.net/jei.png"),
        ))
        .unwrap();

        assert_eq!(
            item.url.as_ref().map(HttpUrl::as_str),
            Some("http://example.com/jei")
        );
        assert_eq!(
            item.icon_url.as_ref().map(HttpsUrl::as_str),
            Some("https://media.forgecdn.net/jei.png")
        );
    }

    /// A page is a link the UI opens and an icon one the host fetches: a script, a file or a
    /// cleartext icon is dropped, and the item is kept without it. So is an empty string, which
    /// a plugin written before the links were optional sends for none.
    #[test]
    fn should_keep_the_item_without_a_link_when_the_link_is_not_a_web_url() {
        for (url, icon_url) in [
            (
                Some("javascript:alert(1)"),
                Some("http://example.com/jei.png"),
            ),
            (
                Some("file:///C:/Users/me/page.html"),
                Some("data:image/png;base64,AAAA"),
            ),
            (Some(""), Some("")),
            (None, None),
        ] {
            let item = ContentItem::try_from(dto(url, icon_url)).unwrap();

            assert_eq!(item.name, "JEI");
            assert_eq!(item.url, None, "{url:?}");
            assert_eq!(item.icon_url, None, "{icon_url:?}");
        }
    }

    #[test]
    fn should_keep_each_catalog_field_in_its_place_when_the_plugin_sends_all_of_them() {
        let item = ContentItem::try_from(ContentItemDto {
            downloads: Some(42),
            date_updated: Some("2024-05-01T00:00:00Z".into()),
            categories: vec!["utility".into()],
            loaders: vec![ModLoaderDto::Fabric],
            also_datapack: true,
            game_versions: vec!["1.21.1".into()],
            license: Some(ContentLicenseDto {
                id: "MIT".into(),
                name: Some("MIT License".into()),
                url: Some("https://example.com/license".into()),
            }),
            client_side: Some(ContentSideSupportDto::Required),
            server_side: Some(ContentSideSupportDto::Unsupported),
            links: Some(ContentLinksDto {
                issues: Some("https://example.com/issues".into()),
                source: Some("https://example.com/source".into()),
                wiki: Some("https://example.com/wiki".into()),
                discord: Some("https://example.com/discord".into()),
                donations: vec![
                    ContentDonationLinkDto {
                        platform: "ko-fi".into(),
                        url: "https://example.com/donate".into(),
                    },
                    ContentDonationLinkDto {
                        platform: "paypal".into(),
                        url: "http://example.com/plain".into(),
                    },
                ],
            }),
            ..dto(None, None)
        })
        .unwrap();
        let url = |value: &Option<HttpUrl>| value.as_ref().map(HttpUrl::as_str).map(str::to_owned);
        let page = |name: &str| Some(format!("https://example.com/{name}"));

        assert_eq!(item.downloads, Some(42));
        assert_eq!(item.date_updated.as_deref(), Some("2024-05-01T00:00:00Z"));
        assert_eq!(item.categories, ["utility"]);
        assert_eq!(item.loaders, [ModLoader::Fabric]);
        assert!(item.also_datapack);
        assert_eq!(item.game_versions, ["1.21.1"]);
        let license = item.license.unwrap();
        assert_eq!(license.id, "MIT");
        assert_eq!(license.name.as_deref(), Some("MIT License"));
        assert_eq!(url(&license.url), page("license"));
        assert_eq!(item.client_side, Some(ContentSideSupport::Required));
        assert_eq!(item.server_side, Some(ContentSideSupport::Unsupported));
        assert_eq!(url(&item.links.issues), page("issues"));
        assert_eq!(url(&item.links.source), page("source"));
        assert_eq!(url(&item.links.wiki), page("wiki"));
        assert_eq!(url(&item.links.discord), page("discord"));
        let donations: Vec<_> = item
            .links
            .donations
            .iter()
            .map(|link| (link.platform.as_str(), link.url.as_str()))
            .collect();
        assert_eq!(donations, [("ko-fi", "https://example.com/donate")]);
    }

    #[test]
    fn should_send_no_link_as_absent_when_mapped_for_a_plugin() {
        let item = ContentItem::try_from(dto(None, None)).unwrap();

        let dto = ContentItemDto::from(item);

        assert_eq!(dto.url, None);
        assert_eq!(dto.icon_url, None);
    }
}
