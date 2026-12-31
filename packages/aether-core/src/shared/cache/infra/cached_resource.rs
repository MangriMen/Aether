use std::{
    collections::HashMap,
    sync::{Mutex, PoisonError},
    time::Duration,
};

use tokio::time::Instant;
use tracing::warn;

use crate::shared::{
    cache::domain::{Cache, CacheKey, CachedValue},
    request_client::Retries,
};

/// How long after a failed refresh a stale value stands in without another try, so that the
/// steps of one launch do not each wait for a network that is not there.
const FAILED_REFRESH_PAUSE: Duration = Duration::from_mins(5);

/// How long a row outlives its `ttl` before the cache drops it.
///
/// Freshness is judged here, by [`CachedValue::updated_at`] against `ttl`; the row is kept far
/// longer, since the cache hides an expired row and a stale value must stay readable to stand in
/// for a fetch that fails.
const STALE_ROW_LIFETIME: Duration = Duration::from_hours(90 * 24);

/// A value fetched once and then read from the cache until it is older than its `ttl`. A stale
/// value is fetched again, and returned still when that fetch fails.
pub struct CachedResource<C: Cache> {
    cache: C,
    /// When the last refresh of a key failed, kept for this process only.
    failed_refreshes: Mutex<HashMap<String, Instant>>,
}

impl<C: Cache> CachedResource<C> {
    pub fn new(cache: C) -> Self {
        Self {
            cache,
            failed_refreshes: Mutex::default(),
        }
    }

    /// [`Self::get_cached`] for a value someone waits on. A stale one is refreshed with
    /// [`Retries::Brief`], having itself to fall back on; with nothing cached, or a value that
    /// lacks what `stands_in` looks for, the fetch gets `retries`.
    ///
    /// `stands_in` says whether the stale value has what the caller is after. If it does and
    /// the refresh failed lately, it is returned without another try. `None` always tries:
    /// the caller wants the newest.
    pub async fn get_or_stale<T, Fetch, Fut, E>(
        &self,
        key: CacheKey<CachedValue<T>>,
        fetch: Fetch,
        retries: Retries,
        stands_in: Option<&(dyn Fn(&T) -> bool + Send + Sync)>,
        context: &str,
        ttl: Duration,
    ) -> Result<T, E>
    where
        T: serde::Serialize + serde::de::DeserializeOwned + Clone + Send + Sync + 'static,
        Fetch: FnOnce(Retries) -> Fut,
        Fut: std::future::Future<Output = Result<T, E>>,
        E: std::fmt::Display,
    {
        let Some(cached) = self.cache.get::<CachedValue<T>>(&key).await else {
            let value = fetch(retries).await?;
            self.store(&key, &value, ttl).await;
            return Ok(value);
        };

        if !cached.is_expired(ttl) {
            return Ok(cached.value);
        }

        let id = format!("{}/{}", key.namespace(), key.id().as_ref());
        let failed_lately = self
            .failed_refreshes
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get(&id)
            .is_some_and(|at| at.elapsed() < FAILED_REFRESH_PAUSE);
        let has_wanted = stands_in.map(|has| has(&cached.value));
        if failed_lately && has_wanted == Some(true) {
            return Ok(cached.value);
        }

        // A value without what the caller is after is nothing to fall back on.
        let fetched = fetch(if has_wanted == Some(false) {
            retries
        } else {
            Retries::Brief
        })
        .await;
        {
            let mut failed = self
                .failed_refreshes
                .lock()
                .unwrap_or_else(PoisonError::into_inner);
            match &fetched {
                Ok(_) => failed.remove(&id),
                Err(_) => failed.insert(id, Instant::now()),
            };
        }
        match fetched {
            Ok(value) => {
                self.store(&key, &value, ttl).await;
                Ok(value)
            }
            Err(err) => {
                warn!("Could not refresh {context}, using the cached copy: {err}");
                Ok(cached.value)
            }
        }
    }

    async fn store<T>(&self, key: &CacheKey<CachedValue<T>>, value: &T, ttl: Duration)
    where
        T: serde::Serialize + Clone + Send + Sync,
    {
        let row_ttl = ttl.saturating_add(STALE_ROW_LIFETIME);
        self.cache
            .set(key, &CachedValue::new(value.clone()), row_ttl)
            .await;
    }

    pub async fn get_cached<T, Fut, KeyFn, ContextFn, E>(
        &self,
        key_fn: KeyFn,
        fetch_fn: Fut,
        context_fn: ContextFn,
        ttl: Duration,
    ) -> Result<T, E>
    where
        T: serde::Serialize + serde::de::DeserializeOwned + Clone + Send + Sync + 'static,
        Fut: std::future::Future<Output = Result<T, E>>,
        KeyFn: Fn() -> CacheKey<CachedValue<T>>,
        ContextFn: Fn() -> String,
    {
        let key = key_fn();
        let cached_opt = self.cache.get::<CachedValue<T>>(&key).await;

        if let Some(cached) = &cached_opt
            && !cached.is_expired(ttl)
        {
            return Ok(cached.value.clone());
        }

        match fetch_fn.await {
            Ok(value) => {
                self.store(&key, &value, ttl).await;
                Ok(value)
            }
            Err(err) => {
                if let Some(cached) = cached_opt {
                    warn!("Failed to fetch {}. Returning expired cached", context_fn());
                    return Ok(cached.value.clone());
                }
                Err(err)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use std::time::SystemTime;

    use sqlx::{SqlitePool, pool::PoolOptions};

    use crate::{
        core::migrations::run_migrations,
        shared::cache::{domain::CacheId, infra::SqliteCache},
    };

    use super::*;

    async fn create_resource() -> CachedResource<SqliteCache> {
        let options = sqlx::sqlite::SqliteConnectOptions::new()
            .filename(":memory:")
            .create_if_missing(true);
        let pool: SqlitePool = PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .expect("Failed to create in-memory SQLite pool");
        run_migrations(&pool).await.unwrap();

        CachedResource::new(SqliteCache::new(pool))
    }

    fn key() -> CacheKey<CachedValue<String>> {
        CacheKey::new("test", CacheId::Static("resource"))
    }

    async fn get(
        resource: &CachedResource<SqliteCache>,
        fetched: Result<&str, &str>,
        ttl: Duration,
    ) -> Result<String, String> {
        resource
            .get_cached(
                key,
                async { fetched.map(str::to_owned).map_err(str::to_owned) },
                || "resource".to_owned(),
                ttl,
            )
            .await
    }

    /// Puts `value` in the cache as fetched an hour ago.
    async fn seed_old(resource: &CachedResource<SqliteCache>, value: &str) {
        let old = CachedValue {
            value: value.to_owned(),
            updated_at: SystemTime::now() - Duration::from_hours(1),
        };
        resource
            .cache
            .set(&key(), &old, Duration::from_hours(24))
            .await;
    }

    #[tokio::test]
    async fn should_return_the_stale_value_when_the_fetch_fails() {
        let resource = create_resource().await;
        seed_old(&resource, "old").await;

        let tried = std::sync::atomic::AtomicBool::new(false);

        let result: Result<String, String> = resource
            .get_cached(
                key,
                async {
                    tried.store(true, std::sync::atomic::Ordering::SeqCst);
                    Err("offline".to_owned())
                },
                || "resource".to_owned(),
                Duration::from_mins(1),
            )
            .await;

        assert!(
            tried.load(std::sync::atomic::Ordering::SeqCst),
            "a stale value is fetched again"
        );
        assert_eq!(result.unwrap(), "old");
    }

    #[tokio::test]
    async fn should_fetch_again_when_the_value_is_stale() {
        let resource = create_resource().await;
        seed_old(&resource, "old").await;

        assert_eq!(
            get(&resource, Ok("new"), Duration::from_mins(1))
                .await
                .unwrap(),
            "new"
        );
        assert_eq!(
            get(&resource, Err("offline"), Duration::from_hours(1))
                .await
                .unwrap(),
            "new"
        );
    }
}
