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
    migrations::run_migrator(&pool, &sqlx::migrate!("./migrations")).await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The migrations of 0.10.5 with their checksums in its Windows binary. The first is of the
    /// desktop app, the others are of `aether-core`.
    const APPLIED_BY_0_10_5: [(i64, &str); 8] = [
        (
            20_260_504_203_107,
            "aed4d753d927d5ec516b2ce1496d9b9859af2245e87e5fe56301f758acd29c276ff4180a4c13b15364f914d92fc613b0",
        ),
        (
            20_260_505_171_710,
            "e0b493852221162582d4cac6a7db95d10dda973a5e08696ba2aadf187cc0d437a41e1ea349450283c72f5c8141b2913c",
        ),
        (
            20_260_505_171_720,
            "be381a76cdc26d0095fbd49c2fb05adaf12a01eec493e95f9a4cb8630f5973525d7a50d507d4af237f9d78f4d97469c5",
        ),
        (
            20_260_505_171_725,
            "c7a51483feda66227ab83fd3116043391216c0c8f0c5c3add0a440380fc5dfd642e7ecfcc2f6df0b24dea8314d2c9bf5",
        ),
        (
            20_260_505_171_728,
            "dfa01c22f3c423d857dbf5c1047c1a518472263f432ec42b22402cb5f319a52f902514bdc10e9884c2749b9c6e81676d",
        ),
        (
            20_260_507_192_000,
            "baf24edf3ab4d832bee40c80e40480974ce35b973f68a7cfbdcb461a54f528003e049bad5f66d83deb70e4a5fd660dad",
        ),
        (
            20_260_507_211_722,
            "e352a230a42528d7f50895e17b10b1b11f623056a0163c4344f4cd11473e3bea87290595626f09fe51be9f85ca8cfd15",
        ),
        (
            20_260_508_194_654,
            "9400c06ae35f56f7a6f96c25b4e99d3e0131d2a4a3fe6b2d9d6ceefc427dbe5e7025de516e65037a8f0336ffda132ad2",
        ),
    ];

    #[tokio::test]
    async fn should_upgrade_when_the_database_is_of_0_10_5_for_windows() {
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        // 0.10.5 kept the migrations of both packages in one table
        sqlx::migrate!("./migrations").run(&pool).await.unwrap();
        sqlx::migrate!("../../packages/aether-core/migrations")
            .set_ignore_missing(true)
            .run_to(APPLIED_BY_0_10_5[7].0, &pool)
            .await
            .unwrap();
        for (version, checksum) in APPLIED_BY_0_10_5 {
            let updated =
                sqlx::query("UPDATE _sqlx_migrations SET checksum = unhex(?) WHERE version = ?")
                    .bind(checksum)
                    .bind(version)
                    .execute(&pool)
                    .await
                    .unwrap();
            assert_eq!(updated.rows_affected(), 1);
        }

        run_migrations(pool.clone()).await.unwrap();

        // The next start finds nothing to accept
        run_migrations(pool).await.unwrap();
    }
}
