use std::path::Path;

use sqlx::{
    Connection, SqlitePool,
    sqlite::{SqliteConnectOptions, SqliteConnection},
};

/// The mark set once every step of the legacy import is done.
pub const LEGACY_IMPORT_KEY: &str = "legacy_import";

/// Whether the database says the legacy import is done.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MarkerState {
    Set,
    Unset,
    /// The database could not be read. Not a reason to take files away from the user.
    Unknown,
}

/// Reads the mark of the legacy import from the database file with a connection of its own, so it
/// works before the migrations ran: a file that is missing, or has no `app_meta` table yet, has no
/// mark. A database that cannot be opened is [`MarkerState::Unknown`], and is logged.
pub async fn legacy_import_marker_state(db_path: &Path) -> MarkerState {
    match read_import_mark(db_path).await {
        Ok(true) => MarkerState::Set,
        Ok(false) => MarkerState::Unset,
        Err(err) => {
            tracing::warn!(
                "Failed to read the mark of the legacy import from {}: {err}",
                db_path.display()
            );
            MarkerState::Unknown
        }
    }
}

async fn read_import_mark(db_path: &Path) -> Result<bool, sqlx::Error> {
    if !db_path.is_file() {
        return Ok(false);
    }
    let options = SqliteConnectOptions::new()
        .filename(db_path)
        .read_only(true);
    let mut conn = SqliteConnection::connect_with(&options).await?;
    // A runtime query: the table may not exist yet, which `query!` cannot express.
    let tables: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'app_meta'",
    )
    .fetch_one(&mut conn)
    .await?;
    // A database that already has the core migrations table belongs to 0.9 or later, whose data
    // lives in it. The files such a version left behind are not 0.8 data, and its database must
    // never be set aside.
    let current: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = '_sqlx_migrations_aether_core'",
    )
    .fetch_one(&mut conn)
    .await?;
    if current > 0 {
        conn.close().await?;
        return Ok(true);
    }
    let marked = if tables == 0 {
        false
    } else {
        sqlx::query!(
            "SELECT value FROM app_meta WHERE key = ?",
            LEGACY_IMPORT_KEY
        )
        .fetch_optional(&mut conn)
        .await?
        .is_some()
    };
    conn.close().await?;
    Ok(marked)
}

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

    async fn database_with(statements: &[&'static str]) -> (tempfile::TempDir, std::path::PathBuf) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("app.db");
        let options = SqliteConnectOptions::new()
            .filename(&path)
            .create_if_missing(true);
        let mut conn = SqliteConnection::connect_with(&options).await.unwrap();
        for statement in statements {
            sqlx::query(*statement).execute(&mut conn).await.unwrap();
        }
        conn.close().await.unwrap();
        (dir, path)
    }

    #[tokio::test]
    async fn should_report_a_set_mark_when_the_database_has_the_core_migrations_table() {
        let (_dir, path) =
            database_with(&["CREATE TABLE _sqlx_migrations_aether_core (version INTEGER)"]).await;

        assert_eq!(legacy_import_marker_state(&path).await, MarkerState::Set);
    }

    #[tokio::test]
    async fn should_report_an_unset_mark_when_the_database_has_no_core_migrations_table() {
        let (_dir, path) =
            database_with(&["CREATE TABLE _sqlx_migrations (version INTEGER)"]).await;

        assert_eq!(legacy_import_marker_state(&path).await, MarkerState::Unset);
    }
}
