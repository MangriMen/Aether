use sqlx::SqlitePool;

/// Service records of the launcher in the `app_meta` table, such as the legacy import marks.
#[derive(Clone)]
pub struct LegacyMarker {
    pool: SqlitePool,
}

impl LegacyMarker {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    pub async fn get(&self, key: &str) -> Result<Option<String>, sqlx::Error> {
        let row = sqlx::query!("SELECT value FROM app_meta WHERE key = ?", key)
            .fetch_optional(&self.pool)
            .await?;
        Ok(row.map(|row| row.value))
    }

    pub async fn set(&self, key: &str, value: &str) -> Result<(), sqlx::Error> {
        sqlx::query!(
            r#"INSERT INTO app_meta (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')"#,
            key,
            value
        )
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn should_store_and_overwrite_a_marker() {
        // One connection: every connection to an in-memory database gets its own copy.
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        crate::core::migrations::run_migrations(&pool)
            .await
            .unwrap();
        let marker = LegacyMarker::new(pool);

        assert_eq!(marker.get("legacy_import").await.unwrap(), None);

        marker.set("legacy_import", "0.9.0").await.unwrap();
        assert_eq!(
            marker.get("legacy_import").await.unwrap().as_deref(),
            Some("0.9.0")
        );

        marker.set("legacy_import", "0.10.0").await.unwrap();
        assert_eq!(
            marker.get("legacy_import").await.unwrap().as_deref(),
            Some("0.10.0")
        );
    }
}
