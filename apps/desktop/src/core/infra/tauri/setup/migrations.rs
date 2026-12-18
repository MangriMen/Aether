use aether_core::core::migrations;
use sqlx::{SqlitePool, migrate::MigrateError};
use tauri::AppHandle;

use super::{fatal::show_warning, migrations_table::migrate_legacy_migrations_table, state};

#[derive(Debug, thiserror::Error)]
pub enum StartupMigrationError {
    #[error(transparent)]
    Migrate(#[from] MigrateError),

    #[error("Failed to prepare the database: {0}")]
    Database(#[from] sqlx::Error),

    #[error("Failed to move the old settings into the database: {0}")]
    State(crate::Error),
}

pub async fn run_migrations<R: tauri::Runtime>(
    app_handle: AppHandle<R>,
    pool: SqlitePool,
) -> Result<(), StartupMigrationError> {
    // ── Legacy migration split (one-time for existing databases) ──
    migrate_legacy_migrations_table(&pool).await?;

    // Run aether-core (library) migrations with custom table `_sqlx_migrations_aether_core`
    migrations::run_migrations(&pool).await?;

    // Run desktop (application) migrations in the default `_sqlx_migrations` table
    sqlx::migrate!("./migrations").run(&pool).await?;

    // Moving the old app settings must not keep the launcher from starting: the legacy file is
    // archived only after a successful write, so a failure leaves it for the next start.
    if let Err(error) = state::migrate(app_handle, pool).await {
        let error = StartupMigrationError::State(error);
        tracing::error!("{error}");
        show_warning(&format!(
            "{error}\n\nYour old files are kept (a file that cannot be \
             read is renamed to *.corrupt in the migrated folder). Until the move succeeds your \
             settings may be missing."
        ));
    }

    Ok(())
}
