//! [`ContentMetadataCache`] over the shared key-value [`Cache`] (`universal_cache` in
//! production).
//!
//! Staleness is the app's to judge ([`CachedContentMetadata::is_stale`]), by the time an item
//! was fetched, kept inside the value. The row itself does not expire ([`ROW_TTL`]): the cache
//! hides expired rows, and a stale item must stay readable however long the app was offline —
//! then it is the only name and icon there is. A row is a few hundred bytes; what is no longer
//! installed is left for the user to clear.
//!
//! Versions are kept the same way, in a namespace of their own; and so are authors.

use std::{
    collections::HashMap,
    fmt,
    hash::Hash,
    time::{Duration, SystemTime},
};

use async_trait::async_trait;
use serde::{Deserialize, Serialize, de::DeserializeOwned};

use crate::{
    features::instance::{
        ContentAuthor, ContentId, ContentMetadata, ContentVersionDependency,
        ContentVersionDependencyType, ContentVersionId, ContentVersionMetadata, InvalidContentId,
        ProviderId, VersionRequirements,
        app::{
            CachedContentAuthor, CachedContentMetadata, CachedContentVersionMetadata,
            CachedMetadata, CachedVersionRequirements, ContentMetadataCache,
        },
    },
    shared::{
        cache::{Cache, CacheId, CacheKey, CachedValue},
        web_url::parse_optional_url,
    },
};

/// One namespace for all providers, the provider in the key: a namespace is static, provider
/// ids are not.
const NAMESPACE: &str = "content_metadata";

/// The life of a row, of projects and of versions alike: in effect for ever. Not
/// [`Duration::MAX`]: the cache turns a life it cannot add to the clock into none.
const ROW_TTL: Duration = Duration::from_hours(100 * 365 * 24);

/// The namespace of versions, the provider in the key as in [`NAMESPACE`].
const VERSION_NAMESPACE: &str = "content_version_metadata";

/// The namespace of authors, the provider in the key as in [`NAMESPACE`].
const AUTHOR_NAMESPACE: &str = "content_author_metadata";

/// The namespace of what versions require, the provider in the key as in [`NAMESPACE`].
const REQUIREMENTS_NAMESPACE: &str = "content_version_requirements";

/// Every namespace this cache stores in, for the app to let the user clear them.
pub const NAMESPACES: [&str; 4] = [
    NAMESPACE,
    VERSION_NAMESPACE,
    AUTHOR_NAMESPACE,
    REQUIREMENTS_NAMESPACE,
];

/// A required dependency as stored.
#[derive(Serialize, Deserialize)]
struct RequiredRecord {
    version_id: Option<String>,
    content_id: Option<String>,
    file_name: Option<String>,
}

/// [`VersionRequirements`] as stored.
#[derive(Serialize, Deserialize)]
struct VersionRequirementsRecord {
    version_id: String,
    content_id: String,
    required: Vec<RequiredRecord>,
}

impl From<&VersionRequirements> for VersionRequirementsRecord {
    fn from(value: &VersionRequirements) -> Self {
        Self {
            version_id: value.version_id.to_string(),
            content_id: value.content_id.to_string(),
            required: value
                .required
                .iter()
                .map(|dependency| RequiredRecord {
                    version_id: dependency.version_id.as_ref().map(ToString::to_string),
                    content_id: dependency.content_id.as_ref().map(ToString::to_string),
                    file_name: dependency.file_name.clone(),
                })
                .collect(),
        }
    }
}

impl TryFrom<VersionRequirementsRecord> for VersionRequirements {
    type Error = InvalidContentId;

    fn try_from(value: VersionRequirementsRecord) -> Result<Self, Self::Error> {
        Ok(Self {
            version_id: value.version_id.try_into()?,
            content_id: value.content_id.try_into()?,
            required: value
                .required
                .into_iter()
                .map(|record| {
                    Ok(ContentVersionDependency {
                        version_id: record.version_id.map(TryInto::try_into).transpose()?,
                        content_id: record.content_id.map(TryInto::try_into).transpose()?,
                        file_name: record.file_name,
                        dependency_type: ContentVersionDependencyType::Required,
                    })
                })
                .collect::<Result<_, InvalidContentId>>()?,
        })
    }
}

/// [`ContentAuthor`] as stored.
#[derive(Serialize, Deserialize)]
struct ContentAuthorRecord {
    author_ref: String,
    name: String,
}

impl From<&ContentAuthor> for ContentAuthorRecord {
    fn from(value: &ContentAuthor) -> Self {
        Self {
            author_ref: value.author_ref.clone(),
            name: value.name.clone(),
        }
    }
}

impl From<ContentAuthorRecord> for ContentAuthor {
    fn from(value: ContentAuthorRecord) -> Self {
        Self {
            author_ref: value.author_ref,
            name: value.name,
        }
    }
}

/// [`ContentVersionMetadata`] as stored.
#[derive(Serialize, Deserialize)]
struct ContentVersionMetadataRecord {
    version_id: String,
    version_number: String,
    name: Option<String>,
}

impl From<&ContentVersionMetadata> for ContentVersionMetadataRecord {
    fn from(value: &ContentVersionMetadata) -> Self {
        Self {
            version_id: value.version_id.to_string(),
            version_number: value.version_number.clone(),
            name: value.name.clone(),
        }
    }
}

impl TryFrom<ContentVersionMetadataRecord> for ContentVersionMetadata {
    type Error = InvalidContentId;

    fn try_from(value: ContentVersionMetadataRecord) -> Result<Self, Self::Error> {
        Ok(Self {
            version_id: value.version_id.try_into()?,
            version_number: value.version_number,
            name: value.name,
        })
    }
}

/// [`ContentMetadata`] as stored: the domain stays free of serde.
#[derive(Serialize, Deserialize)]
struct ContentMetadataRecord {
    content_id: String,
    slug: String,
    name: String,
    author: Option<String>,
    /// Absent from the rows cached before authors were looked up apart.
    #[serde(default)]
    author_ref: Option<String>,
    icon_url: Option<String>,
}

impl From<&ContentMetadata> for ContentMetadataRecord {
    fn from(value: &ContentMetadata) -> Self {
        Self {
            content_id: value.content_id.to_string(),
            slug: value.slug.clone(),
            name: value.name.clone(),
            author: value.author.clone(),
            author_ref: value.author_ref.clone(),
            icon_url: value.icon_url.as_ref().map(ToString::to_string),
        }
    }
}

impl TryFrom<ContentMetadataRecord> for ContentMetadata {
    type Error = InvalidContentId;

    fn try_from(value: ContentMetadataRecord) -> Result<Self, Self::Error> {
        Ok(Self {
            content_id: value.content_id.try_into()?,
            slug: value.slug,
            name: value.name,
            author: value.author,
            author_ref: value.author_ref,
            // Only shown: a bad icon costs the icon, not the record. Read on every list, so not
            // warned about each time.
            icon_url: parse_optional_url(value.icon_url.as_deref())
                .inspect_err(|err| tracing::debug!("Ignoring a cached content icon: {err}"))
                .ok()
                .flatten(),
        })
    }
}

/// `<provider>:<id>` in `namespace`. A provider id has no `:` ([`is_valid_id`] parts joined by
/// `#`), so no two pairs share a key.
///
/// [`is_valid_id`]: crate::features::instance::is_valid_id
fn key<R>(
    namespace: &'static str,
    provider_id: &ProviderId,
    id: &impl fmt::Display,
) -> CacheKey<CachedValue<R>> {
    CacheKey::new(namespace, CacheId::Named(format!("{provider_id}:{id}")))
}

pub struct UniversalContentMetadataCache<C> {
    cache: C,
}

impl<C: Cache> UniversalContentMetadataCache<C> {
    pub fn new(cache: C) -> Self {
        Self { cache }
    }

    /// The rows of `ids` found in `namespace` for `provider_id`, as items of type `T`, keyed by
    /// id. An id with no row is absent.
    async fn get_records<I, R, T>(
        &self,
        namespace: &'static str,
        provider_id: &ProviderId,
        ids: &[I],
    ) -> HashMap<I, CachedMetadata<T>>
    where
        I: fmt::Display + Clone + Eq + Hash,
        R: DeserializeOwned + Send + Sync + TryInto<T>,
        R::Error: fmt::Display,
    {
        let keys: Vec<_> = ids
            .iter()
            .map(|id| key::<R>(namespace, provider_id, id))
            .collect();
        let found = self.cache.get_many(&keys).await;

        ids.iter()
            .zip(found)
            .filter_map(|(id, cached)| {
                let cached = cached?;
                let metadata = cached
                    .value
                    .try_into()
                    .inspect_err(|err| {
                        tracing::debug!("Ignoring an unreadable cached record of {id}: {err}");
                    })
                    .ok()?;
                Some((
                    id.clone(),
                    CachedMetadata {
                        metadata,
                        fetched_at: cached.updated_at,
                    },
                ))
            })
            .collect()
    }

    /// Put `records` of `provider_id` in `namespace`, each under the id it is paired with, as
    /// fetched at `fetched_at`; replacing what was there. Whether they were written.
    async fn put_records<I: fmt::Display, R>(
        &self,
        namespace: &'static str,
        provider_id: &ProviderId,
        records: Vec<(&I, R)>,
        fetched_at: SystemTime,
    ) -> bool
    where
        R: Serialize + Send + Sync,
    {
        let entries: Vec<_> = records
            .into_iter()
            .map(|(id, record)| {
                let value = CachedValue {
                    value: record,
                    updated_at: fetched_at,
                };
                (key(namespace, provider_id, id), value)
            })
            .collect();
        self.cache.set_many(&entries, ROW_TTL).await
    }

    async fn put_versions_at(
        &self,
        provider_id: &ProviderId,
        items: &[ContentVersionMetadata],
        fetched_at: SystemTime,
    ) -> bool {
        let records = items
            .iter()
            .map(|item| {
                let record = ContentVersionMetadataRecord::from(item);
                (&item.version_id, record)
            })
            .collect();
        self.put_records(VERSION_NAMESPACE, provider_id, records, fetched_at)
            .await
    }

    async fn put_authors_at(
        &self,
        provider_id: &ProviderId,
        items: &[ContentAuthor],
        fetched_at: SystemTime,
    ) -> bool {
        let records = items
            .iter()
            .map(|item| (&item.author_ref, ContentAuthorRecord::from(item)))
            .collect();
        self.put_records(AUTHOR_NAMESPACE, provider_id, records, fetched_at)
            .await
    }
}

#[async_trait]
impl<C: Cache> ContentMetadataCache for UniversalContentMetadataCache<C> {
    async fn get_many(
        &self,
        provider_id: &ProviderId,
        content_ids: &[ContentId],
    ) -> HashMap<ContentId, CachedContentMetadata> {
        self.get_records::<_, ContentMetadataRecord, _>(NAMESPACE, provider_id, content_ids)
            .await
    }

    async fn put_keyed_at(
        &self,
        provider_id: &ProviderId,
        items: &[(ContentId, ContentMetadata)],
        fetched_at: SystemTime,
    ) -> bool {
        let records = items
            .iter()
            .map(|(content_id, item)| (content_id, ContentMetadataRecord::from(item)))
            .collect();
        self.put_records(NAMESPACE, provider_id, records, fetched_at)
            .await
    }

    async fn get_versions(
        &self,
        provider_id: &ProviderId,
        version_ids: &[ContentVersionId],
    ) -> HashMap<ContentVersionId, CachedContentVersionMetadata> {
        self.get_records::<_, ContentVersionMetadataRecord, _>(
            VERSION_NAMESPACE,
            provider_id,
            version_ids,
        )
        .await
    }

    async fn put_versions(
        &self,
        provider_id: &ProviderId,
        items: &[ContentVersionMetadata],
    ) -> bool {
        self.put_versions_at(provider_id, items, SystemTime::now())
            .await
    }

    async fn get_requirements(
        &self,
        provider_id: &ProviderId,
        version_ids: &[ContentVersionId],
    ) -> HashMap<ContentVersionId, CachedVersionRequirements> {
        self.get_records::<_, VersionRequirementsRecord, _>(
            REQUIREMENTS_NAMESPACE,
            provider_id,
            version_ids,
        )
        .await
    }

    async fn put_requirements(
        &self,
        provider_id: &ProviderId,
        items: &[VersionRequirements],
    ) -> bool {
        let records = items
            .iter()
            .map(|item| (&item.version_id, VersionRequirementsRecord::from(item)))
            .collect();
        self.put_records(
            REQUIREMENTS_NAMESPACE,
            provider_id,
            records,
            SystemTime::now(),
        )
        .await
    }

    async fn get_authors(
        &self,
        provider_id: &ProviderId,
        author_refs: &[String],
    ) -> HashMap<String, CachedContentAuthor> {
        self.get_records::<_, ContentAuthorRecord, _>(AUTHOR_NAMESPACE, provider_id, author_refs)
            .await
    }

    async fn put_authors(&self, provider_id: &ProviderId, items: &[ContentAuthor]) -> bool {
        self.put_authors_at(provider_id, items, SystemTime::now())
            .await
    }
}

#[cfg(test)]
mod tests {
    use sqlx::{SqlitePool, pool::PoolOptions};

    use crate::shared::web_url::HttpsUrl;

    use crate::{
        core::migrations::run_migrations,
        features::instance::app::{
            CONTENT_AUTHOR_TTL, CONTENT_METADATA_TTL, CONTENT_VERSION_METADATA_TTL,
        },
        shared::cache::infra::SqliteCache,
    };

    use super::*;

    async fn create_cache() -> UniversalContentMetadataCache<SqliteCache> {
        let options = sqlx::sqlite::SqliteConnectOptions::new()
            .filename(":memory:")
            .create_if_missing(true);
        let pool: SqlitePool = PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .expect("Failed to create in-memory SQLite pool");
        run_migrations(&pool).await.unwrap();

        UniversalContentMetadataCache::new(SqliteCache::new(pool))
    }

    fn provider(capability_id: &str) -> ProviderId {
        ProviderId::from_parts("aether", capability_id).unwrap()
    }

    fn metadata(content_id: &str, name: &str) -> ContentMetadata {
        ContentMetadata {
            content_id: content_id.try_into().unwrap(),
            slug: name.to_lowercase(),
            name: name.into(),
            author: None,
            author_ref: Some(format!("team:{content_id}")),
            icon_url: Some(
                HttpsUrl::parse(&format!(
                    "https://cdn.modrinth.com/data/{content_id}/abc.png"
                ))
                .unwrap(),
            ),
        }
    }

    fn keyed(item: ContentMetadata) -> (ContentId, ContentMetadata) {
        (item.content_id.clone(), item)
    }

    fn ids<T: TryFrom<String>>(ids: &[&str]) -> Vec<T>
    where
        T::Error: std::fmt::Debug,
    {
        ids.iter()
            .map(|&id| T::try_from(id.to_owned()).unwrap())
            .collect()
    }

    #[tokio::test]
    async fn should_return_only_the_cached_items_when_some_ids_are_missing() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        cache
            .put_many(
                &modrinth,
                &[
                    metadata("AANobbMI", "Sodium"),
                    metadata("P7dR8mSH", "Fabric API"),
                ],
            )
            .await;

        let found = cache
            .get_many(&modrinth, &ids(&["AANobbMI", "unknown", "P7dR8mSH"]))
            .await;

        assert_eq!(found.len(), 2);
        assert_eq!(
            found[&ContentId::try_from("AANobbMI").unwrap()].metadata,
            metadata("AANobbMI", "Sodium")
        );
        assert_eq!(
            found[&ContentId::try_from("P7dR8mSH").unwrap()]
                .metadata
                .name,
            "Fabric API"
        );
        assert!(!found[&ContentId::try_from("AANobbMI").unwrap()].is_stale(SystemTime::now()));
    }

    #[tokio::test]
    async fn should_keep_providers_apart_when_they_share_a_content_id() {
        let cache = create_cache().await;
        cache
            .put_many(&provider("modrinth"), &[metadata("same", "Modrinth one")])
            .await;
        cache
            .put_many(&provider("other"), &[metadata("same", "Other one")])
            .await;

        let modrinth = cache.get_many(&provider("modrinth"), &ids(&["same"])).await;
        let other = cache.get_many(&provider("other"), &ids(&["same"])).await;
        let none = cache.get_many(&provider("third"), &ids(&["same"])).await;

        assert_eq!(
            modrinth[&ContentId::try_from("same").unwrap()]
                .metadata
                .name,
            "Modrinth one"
        );
        assert_eq!(
            other[&ContentId::try_from("same").unwrap()].metadata.name,
            "Other one"
        );
        assert!(none.is_empty());
    }

    #[tokio::test]
    async fn should_still_return_an_item_when_it_is_stale() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        let fetched_at = SystemTime::now() - CONTENT_METADATA_TTL - Duration::from_hours(24);
        cache
            .put_keyed_at(
                &modrinth,
                &[keyed(metadata("AANobbMI", "Sodium"))],
                fetched_at,
            )
            .await;

        let found = cache.get_many(&modrinth, &ids(&["AANobbMI"])).await;

        let item = &found[&ContentId::try_from("AANobbMI").unwrap()];
        assert_eq!(item.metadata.name, "Sodium");
        assert_eq!(item.fetched_at, fetched_at);
        assert!(item.is_stale(SystemTime::now()));
    }

    #[tokio::test]
    async fn should_replace_an_item_and_renew_it_when_put_again() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        let long_ago = SystemTime::now() - CONTENT_METADATA_TTL - Duration::from_hours(24);
        cache
            .put_keyed_at(
                &modrinth,
                &[keyed(metadata("AANobbMI", "Old name"))],
                long_ago,
            )
            .await;

        cache
            .put_many(&modrinth, &[metadata("AANobbMI", "Sodium")])
            .await;
        let found = cache.get_many(&modrinth, &ids(&["AANobbMI"])).await;

        assert_eq!(
            found[&ContentId::try_from("AANobbMI").unwrap()]
                .metadata
                .name,
            "Sodium"
        );
        assert!(!found[&ContentId::try_from("AANobbMI").unwrap()].is_stale(SystemTime::now()));
    }

    #[tokio::test]
    async fn should_find_an_item_by_the_id_it_was_put_under_when_that_is_not_its_own() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        let sodium = metadata("AANobbMI", "Sodium");

        cache
            .put_keyed(
                &modrinth,
                &[(ContentId::try_from("sodium").unwrap(), sodium.clone())],
            )
            .await;
        let found = cache
            .get_many(&modrinth, &ids(&["sodium", "AANobbMI"]))
            .await;

        assert_eq!(found.len(), 1);
        assert_eq!(
            found[&ContentId::try_from("sodium").unwrap()].metadata,
            sodium
        );
    }

    fn version(version_id: &str, version_number: &str) -> ContentVersionMetadata {
        ContentVersionMetadata {
            version_id: version_id.try_into().unwrap(),
            version_number: version_number.into(),
            name: Some(format!("Sodium {version_number}")),
        }
    }

    #[tokio::test]
    async fn should_return_only_the_cached_versions_when_some_ids_are_missing() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        cache
            .put_versions(&modrinth, &[version("IZskON6d", "0.5.8")])
            .await;

        let found = cache
            .get_versions(&modrinth, &ids(&["IZskON6d", "unknown"]))
            .await;
        let other = cache
            .get_versions(&provider("other"), &ids(&["IZskON6d"]))
            .await;

        assert_eq!(found.len(), 1);
        assert_eq!(
            found[&ContentVersionId::try_from("IZskON6d").unwrap()].metadata,
            version("IZskON6d", "0.5.8")
        );
        assert!(
            !found[&ContentVersionId::try_from("IZskON6d").unwrap()].is_stale(SystemTime::now())
        );
        assert!(other.is_empty());
    }

    #[tokio::test]
    async fn should_keep_versions_apart_from_projects_when_they_share_an_id() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        cache
            .put_many(&modrinth, &[metadata("same", "Sodium")])
            .await;
        cache
            .put_versions(&modrinth, &[version("same", "0.5.8")])
            .await;

        let projects = cache.get_many(&modrinth, &ids(&["same"])).await;
        let versions = cache.get_versions(&modrinth, &ids(&["same"])).await;

        assert_eq!(
            projects[&ContentId::try_from("same").unwrap()]
                .metadata
                .name,
            "Sodium"
        );
        assert_eq!(
            versions[&ContentVersionId::try_from("same").unwrap()]
                .metadata
                .version_number,
            "0.5.8"
        );
    }

    #[tokio::test]
    async fn should_still_return_a_version_when_it_is_stale() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        let fetched_at =
            SystemTime::now() - CONTENT_VERSION_METADATA_TTL - Duration::from_hours(24);
        cache
            .put_versions_at(&modrinth, &[version("IZskON6d", "0.5.8")], fetched_at)
            .await;

        let found = cache.get_versions(&modrinth, &ids(&["IZskON6d"])).await;

        let item = &found[&ContentVersionId::try_from("IZskON6d").unwrap()];
        assert_eq!(item.metadata.version_number, "0.5.8");
        assert_eq!(item.fetched_at, fetched_at);
        assert!(item.is_stale(SystemTime::now()));
    }

    /// A row cached before authors were looked up apart has no `author_ref`.
    #[tokio::test]
    async fn should_still_load_a_project_when_it_was_cached_without_an_author_ref() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        let old_row = serde_json::json!({
            "content_id": "AANobbMI", "slug": "sodium", "name": "Sodium",
            "description": null, "author": "jellysquid3", "icon_url": null
        });
        cache
            .put_records(
                NAMESPACE,
                &modrinth,
                vec![(&ContentId::try_from("AANobbMI").unwrap(), old_row)],
                SystemTime::now(),
            )
            .await;

        let found = cache.get_many(&modrinth, &ids(&["AANobbMI"])).await;

        let item = &found[&ContentId::try_from("AANobbMI").unwrap()].metadata;
        assert_eq!(item.name, "Sodium");
        assert_eq!(item.author.as_deref(), Some("jellysquid3"));
        assert_eq!(item.author_ref, None);
    }

    #[tokio::test]
    async fn should_still_load_a_project_when_it_was_cached_with_a_description() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        let old_row = serde_json::json!({
            "content_id": "AANobbMI", "slug": "sodium", "name": "Sodium",
            "description": "Fast renderer", "author": "jellysquid3", "icon_url": null
        });
        cache
            .put_records(
                NAMESPACE,
                &modrinth,
                vec![(&ContentId::try_from("AANobbMI").unwrap(), old_row)],
                SystemTime::now(),
            )
            .await;

        let found = cache.get_many(&modrinth, &ids(&["AANobbMI"])).await;

        let item = &found[&ContentId::try_from("AANobbMI").unwrap()].metadata;
        assert_eq!(item.name, "Sodium");
        assert_eq!(item.author.as_deref(), Some("jellysquid3"));
    }

    #[rstest::rstest]
    #[case::http("http://example.com/icon.png")]
    #[case::empty("")]
    #[tokio::test]
    async fn should_load_a_project_without_its_icon_when_the_cached_icon_is_not_https(
        #[case] icon_url: &str,
    ) {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        let row = serde_json::json!({
            "content_id": "AANobbMI", "slug": "sodium", "name": "Sodium",
            "description": null, "author": null, "icon_url": icon_url
        });
        cache
            .put_records(
                NAMESPACE,
                &modrinth,
                vec![(&ContentId::try_from("AANobbMI").unwrap(), row)],
                SystemTime::now(),
            )
            .await;

        let found = cache.get_many(&modrinth, &ids(&["AANobbMI"])).await;

        let item = &found[&ContentId::try_from("AANobbMI").unwrap()].metadata;
        assert_eq!(item.name, "Sodium");
        assert_eq!(item.icon_url, None);
    }

    fn author(author_ref: &str, name: &str) -> ContentAuthor {
        ContentAuthor {
            author_ref: author_ref.into(),
            name: name.into(),
        }
    }

    #[tokio::test]
    async fn should_return_only_the_cached_authors_when_some_refs_are_missing() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        cache
            .put_authors(
                &modrinth,
                &[
                    author("team:abc", "jellysquid3"),
                    author("organization:xyz", "CaffeineMC"),
                ],
            )
            .await;

        let found = cache
            .get_authors(
                &modrinth,
                &ids(&["team:abc", "team:gone", "organization:xyz"]),
            )
            .await;
        let other = cache
            .get_authors(&provider("other"), &ids(&["team:abc"]))
            .await;

        assert_eq!(found.len(), 2);
        assert_eq!(
            found["team:abc"].metadata,
            author("team:abc", "jellysquid3")
        );
        assert_eq!(found["organization:xyz"].metadata.name, "CaffeineMC");
        assert!(!found["team:abc"].is_stale(SystemTime::now()));
        assert!(other.is_empty());
    }

    #[tokio::test]
    async fn should_keep_authors_apart_from_projects_when_they_share_an_id() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        cache
            .put_many(&modrinth, &[metadata("same", "Sodium")])
            .await;
        cache
            .put_authors(&modrinth, &[author("same", "jellysquid3")])
            .await;

        let projects = cache.get_many(&modrinth, &ids(&["same"])).await;
        let authors = cache.get_authors(&modrinth, &ids(&["same"])).await;

        assert_eq!(
            projects[&ContentId::try_from("same").unwrap()]
                .metadata
                .name,
            "Sodium"
        );
        assert_eq!(authors["same"].metadata.name, "jellysquid3");
    }

    #[tokio::test]
    async fn should_still_return_an_author_when_it_is_stale() {
        let cache = create_cache().await;
        let modrinth = provider("modrinth");
        let fetched_at = SystemTime::now() - CONTENT_AUTHOR_TTL - Duration::from_hours(24);
        cache
            .put_authors_at(&modrinth, &[author("team:abc", "jellysquid3")], fetched_at)
            .await;

        let found = cache.get_authors(&modrinth, &ids(&["team:abc"])).await;

        let item = &found["team:abc"];
        assert_eq!(item.metadata.name, "jellysquid3");
        assert_eq!(item.fetched_at, fetched_at);
        assert!(item.is_stale(SystemTime::now()));
    }
}
