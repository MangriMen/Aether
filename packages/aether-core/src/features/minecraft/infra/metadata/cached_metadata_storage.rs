use std::time::Duration;

use async_trait::async_trait;

use crate::{
    features::minecraft::{
        MetadataStorage, MinecraftDomainError, ModLoader, StandsIn, modded, vanilla,
    },
    shared::{cache::domain::Cache, cache::infra::CachedResource, request_client::Retries},
};

use super::{loader_manifest_key, version_manifest_key};

const CACHE_TTL: Duration = Duration::from_hours(168);

pub struct CachedMetadataStorage<C: Cache, S: MetadataStorage> {
    cached_resource: CachedResource<C>,
    storage: S,
}

impl<C: Cache, S: MetadataStorage> CachedMetadataStorage<C, S> {
    pub fn new(cache: C, storage: S) -> Self {
        Self {
            cached_resource: CachedResource::new(cache),
            storage,
        }
    }
}

#[async_trait]
impl<C: Cache, S: MetadataStorage> MetadataStorage for CachedMetadataStorage<C, S> {
    async fn get_version_manifest(
        &self,
        retries: Retries,
        stands_in: StandsIn<'_, vanilla::VersionManifest>,
    ) -> Result<vanilla::VersionManifest, MinecraftDomainError> {
        self.cached_resource
            .get_or_stale(
                version_manifest_key(),
                |retries| self.storage.get_version_manifest(retries, None),
                retries,
                stands_in,
                "version-manifest",
                CACHE_TTL,
            )
            .await
    }

    async fn get_loader_version_manifest(
        &self,
        loader: ModLoader,
        retries: Retries,
        stands_in: StandsIn<'_, modded::Manifest>,
    ) -> Result<modded::Manifest, MinecraftDomainError> {
        self.cached_resource
            .get_or_stale(
                loader_manifest_key(loader),
                |retries| {
                    self.storage
                        .get_loader_version_manifest(loader, retries, None)
                },
                retries,
                stands_in,
                &format!("loader manifest {}", loader.as_meta_str()),
                CACHE_TTL,
            )
            .await
    }
}

#[cfg(test)]
mod tests {
    use std::{
        sync::{Arc, Mutex},
        time::SystemTime,
    };

    use sqlx::{SqlitePool, pool::PoolOptions};

    use crate::{
        core::migrations::run_migrations,
        features::minecraft::{
            GameVersion, LoaderVersionId, LoaderVersionPreference, LoaderVersionResolver,
            LoaderVersionService,
        },
        shared::cache::{domain::CachedValue, infra::SqliteCache},
    };

    use super::*;

    /// The meta server: what it lists, or `None` while it is out of reach.
    #[derive(Clone, Default)]
    struct Server {
        listed: Arc<Mutex<Option<Vec<&'static str>>>>,
        asked: Arc<Mutex<Vec<Retries>>>,
    }

    impl Server {
        fn lists(&self, ids: &[&'static str]) {
            *self.listed.lock().unwrap() = Some(ids.to_vec());
        }

        fn asked(&self) -> Vec<Retries> {
            std::mem::take(&mut *self.asked.lock().unwrap())
        }

        fn answer(&self, retries: Retries) -> Result<Vec<&'static str>, MinecraftDomainError> {
            self.asked.lock().unwrap().push(retries);
            self.listed
                .lock()
                .unwrap()
                .clone()
                .ok_or(MinecraftDomainError::DefaultLoaderNotFound)
        }
    }

    fn versions(ids: &[&str]) -> vanilla::VersionManifest {
        vanilla::VersionManifest {
            latest: vanilla::LatestVersion {
                release: String::new(),
                snapshot: String::new(),
            },
            versions: ids
                .iter()
                .map(|id| vanilla::Version {
                    id: (*id).to_owned(),
                    type_: vanilla::VersionType::Release,
                    url: String::new(),
                    time: chrono::DateTime::UNIX_EPOCH,
                    release_time: chrono::DateTime::UNIX_EPOCH,
                    sha1: String::new(),
                    compliance_level: 0,
                    original_sha1: None,
                })
                .collect(),
        }
    }

    /// The loader builds `ids` of game version `1.21`.
    fn loaders(ids: &[&str]) -> modded::Manifest {
        modded::Manifest {
            game_versions: vec![modded::Version {
                id: "1.21".to_owned(),
                stable: true,
                loaders: ids
                    .iter()
                    .map(|id| modded::LoaderVersion {
                        id: (*id).to_owned(),
                        url: String::new(),
                        stable: true,
                    })
                    .collect(),
                version_group: None,
            }],
            version_groups: vec![],
        }
    }

    #[async_trait]
    impl MetadataStorage for Server {
        async fn get_version_manifest(
            &self,
            retries: Retries,
            _: StandsIn<'_, vanilla::VersionManifest>,
        ) -> Result<vanilla::VersionManifest, MinecraftDomainError> {
            self.answer(retries).map(|ids| versions(&ids))
        }

        async fn get_loader_version_manifest(
            &self,
            _: ModLoader,
            retries: Retries,
            _: StandsIn<'_, modded::Manifest>,
        ) -> Result<modded::Manifest, MinecraftDomainError> {
            self.answer(retries).map(|ids| loaders(&ids))
        }
    }

    async fn pool() -> SqlitePool {
        let options = sqlx::sqlite::SqliteConnectOptions::new()
            .filename(":memory:")
            .create_if_missing(true);
        let pool: SqlitePool = PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        run_migrations(&pool).await.unwrap();
        pool
    }

    /// A storage whose cached lists, of `1.21` and its loader `old`, are past their time.
    async fn stale_storage(server: &Server) -> CachedMetadataStorage<SqliteCache, Server> {
        let cache = SqliteCache::new(pool().await);
        let updated_at = SystemTime::now() - CACHE_TTL - Duration::from_hours(1);
        let row_ttl = CACHE_TTL * 10;
        cache
            .set(
                &version_manifest_key(),
                &CachedValue {
                    value: versions(&["1.21"]),
                    updated_at,
                },
                row_ttl,
            )
            .await;
        cache
            .set(
                &loader_manifest_key(ModLoader::Fabric),
                &CachedValue {
                    value: loaders(&["old"]),
                    updated_at,
                },
                row_ttl,
            )
            .await;
        CachedMetadataStorage::new(cache, server.clone())
    }

    /// The version list, asked for on behalf of an install or launch of `wanted`.
    async fn listed_for(
        storage: &CachedMetadataStorage<SqliteCache, Server>,
        wanted: &str,
    ) -> Vec<String> {
        let has = |manifest: &vanilla::VersionManifest| {
            manifest.versions.iter().any(|it| it.id == wanted)
        };
        storage
            .get_version_manifest(Retries::Full, Some(&has))
            .await
            .unwrap()
            .versions
            .into_iter()
            .map(|it| it.id)
            .collect()
    }

    #[tokio::test]
    async fn should_retry_briefly_and_return_the_stale_list_when_offline() {
        let server = Server::default();
        let storage = stale_storage(&server).await;

        let listed = listed_for(&storage, "1.21").await;

        assert_eq!(listed, ["1.21"]);
        assert_eq!(server.asked(), [Retries::Brief]);
    }

    #[tokio::test]
    async fn should_not_ask_again_when_the_refresh_just_failed() {
        let server = Server::default();
        let storage = stale_storage(&server).await;
        listed_for(&storage, "1.21").await;
        server.asked();

        let listed = listed_for(&storage, "1.21").await;

        assert_eq!(listed, ["1.21"]);
        assert_eq!(server.asked(), []);
    }

    #[tokio::test]
    async fn should_ask_again_when_the_pause_after_a_failure_is_over() {
        let server = Server::default();
        let storage = stale_storage(&server).await;
        listed_for(&storage, "1.21").await;
        server.asked();

        tokio::time::pause();
        tokio::time::advance(Duration::from_mins(6)).await;
        tokio::time::resume();
        listed_for(&storage, "1.21").await;

        assert_eq!(server.asked(), [Retries::Brief]);
    }

    #[tokio::test]
    async fn should_ask_again_when_the_stale_list_lacks_the_wanted_version() {
        let server = Server::default();
        let storage = stale_storage(&server).await;
        listed_for(&storage, "1.21").await;
        server.asked();
        server.lists(&["1.22", "1.21"]);

        let listed = listed_for(&storage, "1.22").await;

        assert_eq!(listed, ["1.22", "1.21"]);
        assert_eq!(server.asked(), [Retries::Full]);
    }

    #[tokio::test]
    async fn should_ask_again_when_the_newest_list_is_wanted() {
        let server = Server::default();
        let storage = stale_storage(&server).await;
        listed_for(&storage, "1.21").await;
        server.asked();
        server.lists(&["1.22", "1.21"]);

        let listed = storage
            .get_version_manifest(Retries::Brief, None)
            .await
            .unwrap();

        assert_eq!(listed.versions.len(), 2);
        assert_eq!(server.asked(), [Retries::Brief]);
    }

    #[tokio::test]
    async fn should_keep_the_full_retries_when_nothing_is_cached() {
        let server = Server::default();
        let storage = CachedMetadataStorage::new(SqliteCache::new(pool().await), server.clone());

        for _ in 0..2 {
            assert!(
                storage
                    .get_version_manifest(Retries::Full, None)
                    .await
                    .is_err()
            );
        }

        assert_eq!(server.asked(), [Retries::Full, Retries::Full]);
    }

    async fn loader_of(
        resolver: &LoaderVersionResolver,
        preference: LoaderVersionPreference,
    ) -> String {
        resolver
            .resolve(
                &GameVersion::from_static("1.21"),
                &ModLoader::Fabric,
                Some(&preference),
            )
            .await
            .unwrap()
            .unwrap()
            .id
    }

    fn exact(id: &'static str) -> LoaderVersionPreference {
        LoaderVersionPreference::Exact(LoaderVersionId::from_static(id))
    }

    #[tokio::test]
    async fn should_ask_for_a_loader_build_only_when_the_stale_list_lacks_it() {
        let server = Server::default();
        let resolver = LoaderVersionResolver::new(Arc::new(stale_storage(&server).await));
        loader_of(&resolver, exact("old")).await;
        server.asked();

        loader_of(&resolver, exact("old")).await;
        assert_eq!(server.asked(), []);

        server.lists(&["new", "old"]);
        assert_eq!(loader_of(&resolver, exact("new")).await, "new");
        assert_eq!(server.asked(), [Retries::Full]);
    }

    #[tokio::test]
    async fn should_retry_in_full_when_the_latest_loader_is_to_be_kept() {
        let server = Server::default();
        let resolver = LoaderVersionResolver::new(Arc::new(stale_storage(&server).await));
        loader_of(&resolver, LoaderVersionPreference::Latest).await;
        server.asked();

        let kept = resolver
            .resolve_for_keeps(
                &GameVersion::from_static("1.21"),
                &ModLoader::Fabric,
                Some(&LoaderVersionPreference::Latest),
            )
            .await
            .unwrap()
            .unwrap();

        assert_eq!(kept.id, "old");
        assert_eq!(server.asked(), [Retries::Full]);
    }

    #[tokio::test]
    async fn should_ask_again_when_the_latest_loader_is_wanted() {
        let server = Server::default();
        let resolver = LoaderVersionResolver::new(Arc::new(stale_storage(&server).await));
        loader_of(&resolver, LoaderVersionPreference::Latest).await;
        server.lists(&["new", "old"]);

        let latest = loader_of(&resolver, LoaderVersionPreference::Latest).await;

        assert_eq!(latest, "new");
    }
}
