//! What Modrinth's search can filter by. Everything but the list of categories is known here.

use std::time::Duration;

use crate::{
    features::instance::{
        ContentCategory, ContentCategoryGroup, ContentLoaderFilter, ContentSearchCapabilities,
        ContentSearchSort, ContentType,
        infra::content_providers::modrinth::api_client::CategoryResponse,
    },
    shared::cache::{CacheId, CacheKey, CachedValue},
};

/// The namespace Modrinth's categories are cached in, for the app to let the user clear it.
pub const MODRINTH_CATEGORIES_NAMESPACE: &str = "modrinth:categories";

/// Categories are added to Modrinth a few times a year.
pub(super) const CATEGORIES_TTL: Duration = Duration::from_hours(7 * 24);

/// The kind of categories that say what a project is about, which every project type has.
const MAIN_HEADER: &str = "categories";

/// The shader mods a shader runs with. Modrinth has them as categories in a search, but lists them
/// as loaders, together with ones shaders are hardly ever tagged with.
const SHADER_LOADERS: [(&str, &str); 2] = [("iris", "Iris"), ("optifine", "OptiFine")];

pub(super) fn categories_key() -> CacheKey<CachedValue<Vec<CategoryResponse>>> {
    CacheKey::new(MODRINTH_CATEGORIES_NAMESPACE, CacheId::Static("all"))
}

/// `categories` are those of every project type; `None` when they could not be fetched.
pub(super) fn search_capabilities(
    content_type: ContentType,
    categories: Option<&[CategoryResponse]>,
) -> ContentSearchCapabilities {
    let depends_on_loader = content_type.depends_on_loader();

    let mut category_groups = category_groups(content_type, categories.unwrap_or_default());
    if content_type == ContentType::ShaderPack {
        category_groups.push(ContentCategoryGroup {
            id: "loaders".to_owned(),
            name: None,
            categories: SHADER_LOADERS
                .iter()
                .map(|(id, name)| ContentCategory {
                    id: (*id).to_owned(),
                    name: Some((*name).to_owned()),
                })
                .collect(),
        });
    }

    ContentSearchCapabilities {
        game_versions: true,
        loaders: if depends_on_loader {
            ContentLoaderFilter::Several
        } else {
            ContentLoaderFilter::None
        },
        category_groups,
        categories_unavailable: categories.is_none(),
        // Modrinth has the sides of every project, but those of the other types are all the same.
        environments: matches!(content_type, ContentType::Mod | ContentType::Modpack),
        open_source: true,
        sorts: vec![
            ContentSearchSort::Relevance,
            ContentSearchSort::Downloads,
            ContentSearchSort::Follows,
            ContentSearchSort::Newest,
            ContentSearchSort::Updated,
        ],
        total_count: true,
    }
}

/// The categories of `content_type` by their header, the main one first.
fn category_groups(
    content_type: ContentType,
    categories: &[CategoryResponse],
) -> Vec<ContentCategoryGroup> {
    // Modrinth lists no categories for datapacks, which it tags with those of mods.
    let project_type = match content_type {
        ContentType::DataPack => ContentType::Mod,
        other => other,
    }
    .get_name();

    let mut groups: Vec<ContentCategoryGroup> = Vec::new();
    for category in categories
        .iter()
        .filter(|category| category.project_type == project_type)
    {
        let item = ContentCategory {
            id: category.name.clone(),
            name: None,
        };
        match groups.iter_mut().find(|group| group.id == category.header) {
            Some(group) => group.categories.push(item),
            None => groups.push(ContentCategoryGroup {
                id: category.header.clone(),
                name: None,
                categories: vec![item],
            }),
        }
    }

    groups.sort_by_key(|group| group.id != MAIN_HEADER);
    for group in &mut groups {
        // Resolutions come as text: `128x`, `16x`, `256x`.
        group
            .categories
            .sort_by_key(|category| leading_number(&category.id));
    }
    groups
}

/// The number `text` starts with, `None` for one that starts with none.
fn leading_number(text: &str) -> Option<u32> {
    let end = text
        .find(|c: char| !c.is_ascii_digit())
        .unwrap_or(text.len());
    text[..end].parse().ok()
}

#[cfg(test)]
mod tests {
    use rstest::rstest;
    use serde_json::json;

    use super::*;

    /// A cut of the answer of `GET /tag/category`, in its order.
    fn categories() -> Vec<CategoryResponse> {
        let category = |project_type: &str, header: &str, name: &str| json!({ "icon": "<svg/>", "name": name, "project_type": project_type, "header": header });
        serde_json::from_value(json!([
            category("resourcepack", "resolutions", "128x"),
            category("resourcepack", "resolutions", "16x"),
            category("resourcepack", "resolutions", "512x+"),
            category("resourcepack", "resolutions", "8x-"),
            category("mod", "categories", "adventure"),
            category("mod", "categories", "worldgen"),
            category("modpack", "categories", "quests"),
            category("minecraft_java_server", "minecraft_server_meta", "network"),
            category("shader", "features", "bloom"),
            category("resourcepack", "features", "audio"),
            category("shader", "categories", "cartoon"),
            category("resourcepack", "categories", "themed"),
            category("shader", "performance impact", "high"),
            category("shader", "performance impact", "low"),
        ]))
        .unwrap()
    }

    #[rstest]
    #[case::mods(ContentType::Mod, &["categories: adventure worldgen"])]
    #[case::modpacks(ContentType::Modpack, &["categories: quests"])]
    #[case::datapacks_by_those_of_mods(
        ContentType::DataPack,
        &["categories: adventure worldgen"]
    )]
    #[case::resource_packs(
        ContentType::ResourcePack,
        &["categories: themed", "resolutions: 8x- 16x 128x 512x+", "features: audio"]
    )]
    #[case::shaders(
        ContentType::ShaderPack,
        &[
            "categories: cartoon",
            "features: bloom",
            "performance impact: high low",
            "loaders: iris optifine",
        ]
    )]
    fn should_group_the_categories_of_the_content_type_when_modrinth_lists_them(
        #[case] content_type: ContentType,
        #[case] expected: &[&str],
    ) {
        let capabilities = search_capabilities(content_type, Some(&categories()));

        let groups: Vec<String> = capabilities
            .category_groups
            .iter()
            .map(|group| {
                let ids: Vec<_> = group.categories.iter().map(|c| c.id.as_str()).collect();
                format!("{}: {}", group.id, ids.join(" "))
            })
            .collect();
        assert_eq!(groups, expected);
        assert!(!capabilities.categories_unavailable);
    }

    #[rstest]
    #[case::mods(ContentType::Mod, ContentLoaderFilter::Several, true)]
    #[case::modpacks(ContentType::Modpack, ContentLoaderFilter::Several, true)]
    #[case::datapacks(ContentType::DataPack, ContentLoaderFilter::None, false)]
    #[case::resource_packs(ContentType::ResourcePack, ContentLoaderFilter::None, false)]
    #[case::shaders(ContentType::ShaderPack, ContentLoaderFilter::None, false)]
    fn should_offer_loaders_and_sides_only_when_they_tell_the_content_apart(
        #[case] content_type: ContentType,
        #[case] loaders: ContentLoaderFilter,
        #[case] environments: bool,
    ) {
        let capabilities = search_capabilities(content_type, Some(&categories()));

        assert_eq!(capabilities.loaders, loaders);
        assert_eq!(capabilities.environments, environments);
    }
}
