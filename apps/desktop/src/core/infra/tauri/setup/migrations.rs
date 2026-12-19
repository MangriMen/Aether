use aether_core::core::migrations;
use sqlx::{SqlitePool, migrate::MigrateError};

use super::migrations_table::migrate_legacy_migrations_table;

#[derive(Debug, thiserror::Error)]
pub enum StartupMigrationError {
    #[error(transparent)]
    Migrate(#[from] MigrateError),

    #[error("Failed to prepare the database: {0}")]
    Database(#[from] sqlx::Error),
}

pub async fn run_migrations(pool: SqlitePool) -> Result<(), StartupMigrationError> {
    // ── Legacy migration split (one-time for existing databases) ──
    migrate_legacy_migrations_table(&pool).await?;

    // Run aether-core (library) migrations with custom table `_sqlx_migrations_aether_core`
    migrations::run_migrations(&pool).await?;

    // Run desktop (application) migrations in the default `_sqlx_migrations` table
    sqlx::migrate!("./migrations").run(&pool).await?;

    Ok(())
}
