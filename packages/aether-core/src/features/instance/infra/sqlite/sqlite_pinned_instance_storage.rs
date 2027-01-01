use async_trait::async_trait;
use sqlx::SqlitePool;
use tracing::warn;

use crate::features::instance::{InstanceError, InstanceId, PinnedInstanceStorage};

pub struct SqlitePinnedInstanceStorage {
    pool: SqlitePool,
}

impl SqlitePinnedInstanceStorage {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl PinnedInstanceStorage for SqlitePinnedInstanceStorage {
    async fn get(&self) -> Result<Option<InstanceId>, InstanceError> {
        let stored = sqlx::query_scalar!("SELECT instance_id FROM pinned_instance")
            .fetch_optional(&self.pool)
            .await
            .map_err(InstanceError::storage)?;

        Ok(stored.and_then(|id| {
            InstanceId::try_from(id)
                .inspect_err(|e| warn!("The pinned instance has no usable id: {e}"))
                .ok()
        }))
    }

    async fn pin(&self, id: &InstanceId) -> Result<(), InstanceError> {
        let id = id.as_str();
        // One statement, so of two pins at once the later one stands alone.
        let written = sqlx::query!(
            "INSERT INTO pinned_instance (slot, instance_id)
             SELECT 1, id FROM instances WHERE id = ?
             ON CONFLICT(slot) DO UPDATE SET instance_id = excluded.instance_id",
            id
        )
        .execute(&self.pool)
        .await
        .map_err(InstanceError::storage)?;

        if written.rows_affected() == 0 {
            return Err(InstanceError::NotFound {
                instance_id: id.to_owned(),
            });
        }
        Ok(())
    }

    async fn unpin(&self, id: &InstanceId) -> Result<(), InstanceError> {
        let id = id.as_str();
        sqlx::query!("DELETE FROM pinned_instance WHERE instance_id = ?", id)
            .execute(&self.pool)
            .await
            .map(|_| ())
            .map_err(InstanceError::storage)
    }
}

#[cfg(test)]
mod tests {
    use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};

    use super::*;
    use crate::features::instance::infra::SqliteInstanceStorage;
    use crate::features::instance::{
        BrokenInstanceSource, Instance, InstanceBuilder, InstanceName, InstanceStorage,
    };
    use crate::features::minecraft::{GameVersion, ModLoader};

    fn instance(id: &str) -> Instance {
        InstanceBuilder::new(
            InstanceId::try_from(id).unwrap(),
            InstanceName::parse(id).unwrap(),
            GameVersion::parse("1.21.1").unwrap(),
            ModLoader::Fabric,
        )
        .build()
    }

    fn id(value: &str) -> InstanceId {
        InstanceId::try_from(value).unwrap()
    }

    async fn setup(ids: &[&str]) -> (SqliteInstanceStorage, SqlitePinnedInstanceStorage) {
        let instances = SqliteInstanceStorage::in_memory().await;
        for each in ids {
            instances.upsert(&instance(each)).await.unwrap();
        }
        let pins = SqlitePinnedInstanceStorage::new(instances.pool().clone());
        (instances, pins)
    }

    #[tokio::test]
    async fn should_replace_previous_pin_when_another_instance_is_pinned() {
        let (_instances, pins) = setup(&["a", "b"]).await;
        assert_eq!(pins.get().await.unwrap(), None);

        pins.pin(&id("a")).await.unwrap();
        pins.pin(&id("b")).await.unwrap();
        pins.pin(&id("b")).await.unwrap();

        assert_eq!(pins.get().await.unwrap(), Some(id("b")));
    }

    #[tokio::test]
    async fn should_keep_previous_pin_when_pinned_instance_does_not_exist() {
        let (_instances, pins) = setup(&["a"]).await;
        pins.pin(&id("a")).await.unwrap();

        let result = pins.pin(&id("gone")).await;

        assert!(matches!(result, Err(InstanceError::NotFound { .. })));
        assert_eq!(pins.get().await.unwrap(), Some(id("a")));
    }

    #[tokio::test]
    async fn should_keep_pin_when_other_instance_is_unpinned() {
        let (_instances, pins) = setup(&["a", "b"]).await;
        pins.pin(&id("a")).await.unwrap();

        pins.unpin(&id("b")).await.unwrap();
        assert_eq!(pins.get().await.unwrap(), Some(id("a")));

        pins.unpin(&id("a")).await.unwrap();
        assert_eq!(pins.get().await.unwrap(), None);
    }

    #[tokio::test]
    async fn should_drop_pin_when_instance_or_broken_record_is_removed() {
        let (instances, pins) = setup(&["a", "b"]).await;

        pins.pin(&id("a")).await.unwrap();
        instances.remove(&id("a")).await.unwrap();
        assert_eq!(pins.get().await.unwrap(), None);
        instances.upsert(&instance("a")).await.unwrap();
        assert_eq!(pins.get().await.unwrap(), None);

        pins.pin(&id("b")).await.unwrap();
        instances.remove_record("b").await.unwrap();
        assert_eq!(pins.get().await.unwrap(), None);
    }

    #[tokio::test]
    async fn should_keep_pin_when_instance_is_written_again() {
        let (instances, pins) = setup(&["a"]).await;
        pins.pin(&id("a")).await.unwrap();

        instances.upsert(&instance("a")).await.unwrap();
        instances
            .update(
                &id("a"),
                Box::new(|instance| {
                    instance.time_played += 1;
                    Ok(true)
                }),
            )
            .await
            .unwrap();

        assert_eq!(pins.get().await.unwrap(), Some(id("a")));
    }

    #[tokio::test]
    async fn should_keep_one_pin_when_pins_run_concurrently() {
        let dir = tempfile::tempdir().unwrap();
        let options = SqliteConnectOptions::new()
            .filename(dir.path().join("app.db"))
            .create_if_missing(true);
        let pool = SqlitePoolOptions::new()
            .max_connections(4)
            .connect_with(options)
            .await
            .unwrap();
        crate::core::migrations::run_migrations(&pool)
            .await
            .unwrap();
        let instances = SqliteInstanceStorage::new(pool.clone());
        for each in ["a", "b"] {
            instances.upsert(&instance(each)).await.unwrap();
        }
        let pins = SqlitePinnedInstanceStorage::new(pool.clone());
        let (a, b) = (id("a"), id("b"));

        for _ in 0..20 {
            let (first, second) = tokio::join!(pins.pin(&a), pins.pin(&b));
            first.unwrap();
            second.unwrap();

            let rows: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM pinned_instance")
                .fetch_one(&pool)
                .await
                .unwrap();
            assert_eq!(rows, 1);
        }
        pool.close().await;
    }
}
