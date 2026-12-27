use std::collections::HashMap;

use async_trait::async_trait;
use sqlx::SqlitePool;

use crate::features::instance::{
    DeliveredFileStorage, DroppedPackFiles, InstanceError, InstanceId, KnownPackFile,
    PackFileDelivery, infra::stored_hash::parse_stored_hash,
};

pub struct SqliteDeliveredFileStorage {
    pool: SqlitePool,
}

impl SqliteDeliveredFileStorage {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl DeliveredFileStorage for SqliteDeliveredFileStorage {
    async fn known_files(
        &self,
        instance_id: &InstanceId,
    ) -> Result<HashMap<String, KnownPackFile>, InstanceError> {
        let rows = sqlx::query!(
            "SELECT path_key, hash, delivered, dropped FROM pack_delivered_files WHERE instance_id = ?",
            instance_id.as_str()
        )
        .fetch_all(&self.pool)
        .await
        .map_err(InstanceError::storage)?;

        let mut known: HashMap<String, KnownPackFile> = HashMap::new();
        for row in rows {
            // Skipped with a warning when it is not a hash: such a file counts as not remembered.
            let Ok(hash) = parse_stored_hash(&row.path_key, &row.hash) else {
                continue;
            };
            let file = known.entry(row.path_key).or_default();
            if row.delivered {
                file.delivered = Some(hash);
                file.dropped = row.dropped;
            } else {
                file.pending.push(hash);
            }
        }
        Ok(known)
    }

    async fn begin_delivery(
        &self,
        instance_id: &InstanceId,
        files: &[PackFileDelivery],
    ) -> Result<(), InstanceError> {
        let mut tx = self.pool.begin().await.map_err(InstanceError::storage)?;

        for file in files {
            if let Some(base) = &file.base {
                let base = base.to_string();
                sqlx::query!(
                    "INSERT OR IGNORE INTO pack_delivered_files (instance_id, path_key, hash, delivered) VALUES (?, ?, ?, 1)",
                    instance_id.as_str(),
                    file.path_key,
                    base
                )
                .execute(&mut *tx)
                .await
                .map_err(InstanceError::storage)?;
            }

            // Left as it is when it is the delivered one.
            let hash = file.sha1.to_string();
            sqlx::query!(
                "INSERT OR IGNORE INTO pack_delivered_files (instance_id, path_key, hash, delivered) VALUES (?, ?, ?, 0)",
                instance_id.as_str(),
                file.path_key,
                hash
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;
        }

        tx.commit().await.map_err(InstanceError::storage)
    }

    async fn forget_pending(
        &self,
        instance_id: &InstanceId,
        files: &[PackFileDelivery],
    ) -> Result<(), InstanceError> {
        let mut tx = self.pool.begin().await.map_err(InstanceError::storage)?;

        for file in files {
            let hash = file.sha1.to_string();
            sqlx::query!(
                "DELETE FROM pack_delivered_files WHERE instance_id = ? AND path_key = ? AND hash = ? AND delivered = 0",
                instance_id.as_str(),
                file.path_key,
                hash
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;
        }

        tx.commit().await.map_err(InstanceError::storage)
    }

    async fn finish_delivery(
        &self,
        instance_id: &InstanceId,
        files: &[PackFileDelivery],
        dropped: &DroppedPackFiles,
    ) -> Result<(), InstanceError> {
        let mut tx = self.pool.begin().await.map_err(InstanceError::storage)?;

        let gone = dropped
            .forget
            .iter()
            .chain(dropped.keep.iter().map(|(path_key, _)| path_key));
        for path_key in gone {
            sqlx::query!(
                "DELETE FROM pack_delivered_files WHERE instance_id = ? AND path_key = ?",
                instance_id.as_str(),
                path_key
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;
        }

        for path_key in &dropped.returned {
            sqlx::query!(
                "UPDATE pack_delivered_files SET dropped = 0 WHERE instance_id = ? AND path_key = ?",
                instance_id.as_str(),
                path_key
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;
        }

        for (path_key, delivered) in &dropped.keep {
            let hash = delivered.to_string();
            sqlx::query!(
                "INSERT INTO pack_delivered_files (instance_id, path_key, hash, delivered, dropped) VALUES (?, ?, ?, 1, 1)",
                instance_id.as_str(),
                path_key,
                hash
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;
        }

        for file in files {
            sqlx::query!(
                "DELETE FROM pack_delivered_files WHERE instance_id = ? AND path_key = ?",
                instance_id.as_str(),
                file.path_key
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;

            let hash = file.sha1.to_string();
            sqlx::query!(
                "INSERT INTO pack_delivered_files (instance_id, path_key, hash, delivered) VALUES (?, ?, ?, 1)",
                instance_id.as_str(),
                file.path_key,
                hash
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;
        }

        tx.commit().await.map_err(InstanceError::storage)
    }

    async fn unmark_dropped(
        &self,
        instance_id: &InstanceId,
        path_key: &str,
    ) -> Result<(), InstanceError> {
        sqlx::query!(
            "UPDATE pack_delivered_files SET dropped = 0 WHERE instance_id = ? AND path_key = ?",
            instance_id.as_str(),
            path_key
        )
        .execute(&self.pool)
        .await
        .map(drop)
        .map_err(InstanceError::storage)
    }

    async fn forget_delivered(&self, instance_id: &InstanceId) -> Result<(), InstanceError> {
        sqlx::query!(
            "DELETE FROM pack_delivered_files WHERE instance_id = ?",
            instance_id.as_str()
        )
        .execute(&self.pool)
        .await
        .map(drop)
        .map_err(InstanceError::storage)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        features::{
            instance::{
                InstanceBuilder, InstanceName, InstanceStorage, infra::SqliteInstanceStorage,
            },
            minecraft::{GameVersion, ModLoader},
        },
        shared::hash::{FileHash, HashAlgorithm},
    };

    fn delivery(path_key: &str, digit: char, base: Option<char>) -> PackFileDelivery {
        PackFileDelivery {
            path_key: path_key.to_owned(),
            sha1: hash(digit),
            base: base.map(hash),
        }
    }

    fn hash(digit: char) -> FileHash {
        FileHash::new(HashAlgorithm::Sha1, digit.to_string().repeat(40)).unwrap()
    }

    /// With foreign keys on, as in the application, and an instance without a row in `packs`: a
    /// pack of nothing but configs has none.
    async fn storage_with_instance() -> (SqlitePool, SqliteDeliveredFileStorage, InstanceId) {
        let instances = SqliteInstanceStorage::in_memory().await;
        let pool = instances.pool().clone();
        let instance_id = InstanceId::try_from("instance").unwrap();
        let instance = InstanceBuilder::new(
            instance_id.clone(),
            InstanceName::parse("Instance").unwrap(),
            GameVersion::from_static("1.21.1"),
            ModLoader::Fabric,
        )
        .build();
        instances.upsert(&instance).await.unwrap();
        let storage = SqliteDeliveredFileStorage::new(pool.clone());
        (pool, storage, instance_id)
    }

    #[tokio::test]
    async fn should_know_every_pending_file_until_a_delivery_is_finished() {
        let (_, storage, id) = storage_with_instance().await;

        storage
            .begin_delivery(&id, &[delivery("a", '2', Some('1'))])
            .await
            .unwrap();
        // The third is the delivered one again: it stays that.
        for digit in ['3', '1'] {
            storage
                .begin_delivery(&id, &[delivery("a", digit, None)])
                .await
                .unwrap();
        }

        let known = storage.known_files(&id).await.unwrap();
        assert_eq!(known["a"].delivered, Some(hash('1')));
        assert_eq!(known["a"].pending.len(), 2);
        assert!(known["a"].holds(&hash('2')) && known["a"].holds(&hash('3')));

        storage
            .finish_delivery(
                &id,
                &[delivery("a", '3', None)],
                &DroppedPackFiles::default(),
            )
            .await
            .unwrap();

        let known = storage.known_files(&id).await.unwrap();
        assert_eq!(
            known["a"],
            KnownPackFile {
                delivered: Some(hash('3')),
                pending: Vec::new(),
                dropped: false,
            }
        );
    }

    #[tokio::test]
    async fn should_forget_only_the_pending_files_named_when_a_delivery_is_undone() {
        let (_, storage, id) = storage_with_instance().await;
        storage
            .finish_delivery(
                &id,
                &[delivery("a", '1', None)],
                &DroppedPackFiles::default(),
            )
            .await
            .unwrap();
        for digit in ['2', '3'] {
            storage
                .begin_delivery(&id, &[delivery("a", digit, None)])
                .await
                .unwrap();
        }

        storage
            .forget_pending(&id, &[delivery("a", '3', None), delivery("a", '1', None)])
            .await
            .unwrap();

        assert_eq!(
            storage.known_files(&id).await.unwrap()["a"],
            KnownPackFile {
                delivered: Some(hash('1')),
                pending: vec![hash('2')],
                dropped: false,
            }
        );
    }

    #[tokio::test]
    async fn should_forget_the_files_when_the_instance_is_removed() {
        let (pool, storage, id) = storage_with_instance().await;
        storage
            .finish_delivery(
                &id,
                &[delivery("a", '1', None)],
                &DroppedPackFiles::default(),
            )
            .await
            .unwrap();

        SqliteInstanceStorage::new(pool).remove(&id).await.unwrap();

        assert!(storage.known_files(&id).await.unwrap().is_empty());
    }
}
