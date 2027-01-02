use sha2::{Digest, Sha384};
use sqlx::{
    AssertSqlSafe, SqlitePool,
    migrate::{Migrate, MigrateError, Migration, Migrator},
};

/// Run all `SQLx` migrations for the `aether-core` library.
///
/// Uses the custom migrations table `_sqlx_migrations_aether_core` (configured
/// via `sqlx.toml`) so that library migrations are completely independent from
/// application-level migrations, even when both target the same database.
///
/// Fails with [`MigrateError::VersionMissing`] when the database was migrated by a newer
/// version of the library.
pub async fn run_migrations(pool: &SqlitePool) -> Result<(), MigrateError> {
    run_migrator(pool, &sqlx::migrate!("./migrations")).await
}

/// Runs `migrator` on a database whose migrations may have been applied from files with other
/// line endings.
///
/// `SQLx` compares the checksums of the files byte by byte, and the Windows builds up to 0.10.5
/// had them with CRLF. Without this the launcher would not start on a database of such a build.
pub async fn run_migrator(pool: &SqlitePool, migrator: &Migrator) -> Result<(), MigrateError> {
    accept_other_line_endings(pool, migrator).await?;
    migrator.run(pool).await
}

/// Replaces the stored checksums that differ from those of `migrator` in the line endings only.
/// Any other difference is left for the migrator to report.
async fn accept_other_line_endings(
    pool: &SqlitePool,
    migrator: &Migrator,
) -> Result<(), MigrateError> {
    let table = migrator.table_name.as_ref();
    let mut tx = pool.begin().await?;
    tx.ensure_migrations_table(table).await?;

    for applied in tx.list_applied_migrations(table).await? {
        let Some(migration) = migrator.iter().find(|m| m.version == applied.version) else {
            continue;
        };
        if applied.checksum == migration.checksum
            || !checksums_of_line_endings(migration).contains(&applied.checksum.to_vec())
        {
            continue;
        }
        // Runtime form: the table is of sqlx itself, and its name depends on the migrator.
        sqlx::query(AssertSqlSafe(format!(
            "UPDATE {table} SET checksum = ? WHERE version = ?"
        )))
        .bind(migration.checksum.as_ref())
        .bind(migration.version)
        .execute(&mut *tx)
        .await?;
        tracing::info!(
            version = migration.version,
            "Accepted a migration applied with other line endings"
        );
    }

    tx.commit().await?;
    Ok(())
}

/// The checksums of the migration with LF and with CRLF.
fn checksums_of_line_endings(migration: &Migration) -> [Vec<u8>; 2] {
    let lf = migration.sql.as_str().replace("\r\n", "\n");
    let crlf = lf.replace('\n', "\r\n");
    [lf, crlf].map(|sql| Sha384::digest(sql).to_vec())
}

#[cfg(test)]
mod tests {
    use sqlx::{Row, SqlitePool, sqlite::SqliteConnectOptions};

    use super::*;
    use crate::features::instance::{
        ContentPath, FileSide, InstanceGroup, InstanceGroupId, InstanceGroupName,
        InstanceGroupStorage, InstanceId, InstanceStorage, PackStorage, PinnedInstanceStorage,
        infra::{
            ModrinthContentProvider, SqliteInstanceGroupStorage, SqliteInstanceStorage,
            SqlitePackStorage, SqlitePinnedInstanceStorage,
        },
    };

    /// The last migration of 0.10.5.
    const LAST_OF_0_10_5: i64 = 20_260_508_194_654;

    /// A database as 0.10.5 left it on Windows: its migrations only, applied from CRLF files.
    async fn pool_of_0_10_5(migrator: &Migrator) -> SqlitePool {
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(SqliteConnectOptions::new().filename(":memory:"))
            .await
            .unwrap();
        migrator.run_to(LAST_OF_0_10_5, &pool).await.unwrap();
        for migration in migrator.iter().filter(|m| m.version <= LAST_OF_0_10_5) {
            let [_, crlf] = checksums_of_line_endings(migration);
            store_checksum(&pool, migration.version, &crlf).await;
        }
        pool
    }

    async fn store_checksum(pool: &SqlitePool, version: i64, checksum: &[u8]) {
        sqlx::query("UPDATE _sqlx_migrations_aether_core SET checksum = ? WHERE version = ?")
            .bind(checksum)
            .bind(version)
            .execute(pool)
            .await
            .unwrap();
    }

    async fn checksums(pool: &SqlitePool) -> Vec<(i64, Vec<u8>)> {
        sqlx::query_as(
            "SELECT version, checksum FROM _sqlx_migrations_aether_core ORDER BY version",
        )
        .fetch_all(pool)
        .await
        .unwrap()
    }

    #[tokio::test]
    async fn should_upgrade_when_the_migrations_were_applied_with_crlf() {
        let migrator = sqlx::migrate!("./migrations");
        let pool = pool_of_0_10_5(&migrator).await;

        run_migrations(&pool).await.unwrap();

        let expected: Vec<_> = migrator
            .iter()
            .map(|m| (m.version, m.checksum.to_vec()))
            .collect();
        assert_eq!(checksums(&pool).await, expected);
    }

    #[tokio::test]
    async fn should_refuse_when_a_migration_differs_in_more_than_line_endings() {
        let pool = pool_of_0_10_5(&sqlx::migrate!("./migrations")).await;
        let other = Sha384::digest("CREATE TABLE other (id INTEGER);\r\n").to_vec();
        store_checksum(&pool, LAST_OF_0_10_5, &other).await;

        let result = run_migrations(&pool).await;

        assert!(matches!(
            result,
            Err(MigrateError::VersionMismatch(LAST_OF_0_10_5))
        ));
        assert!(checksums(&pool).await.contains(&(LAST_OF_0_10_5, other)));
    }

    const PACKS: &str = include_str!("../../migrations/20260507192000_packs.sql");
    const INSTALLED_BY: &str =
        include_str!("../../migrations/20261013120000_pack_files_installed_by.sql");
    const SLASHES: &str =
        include_str!("../../migrations/20261020120000_pack_files_forward_slashes.sql");

    /// Which of the instances stored by an older build have their pack still to be delivered.
    #[tokio::test]
    async fn should_mark_the_pack_as_not_delivered_when_its_instance_is_not_installed() {
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(SqliteConnectOptions::new().filename(":memory:"))
            .await
            .unwrap();
        sqlx::raw_sql(include_str!(
            "../../migrations/20260505171728_instances.sql"
        ))
        .execute(&pool)
        .await
        .unwrap();
        for (id, stage, version) in [
            ("cut-short", "pack_installing", Some("v1")),
            ("game-cut-short", "installing", Some("2024/06")),
            ("reset", "not_installed", Some("")),
            ("whole", "installed", Some("v1")),
            ("no-pack", "not_installed", None),
        ] {
            sqlx::query(
                "INSERT INTO instances
                    (id, name, install_stage, game_version, loader, created_at, modified_at)
                 VALUES (?, 'n', ?, '1.21.1', 'fabric', '2026-01-01', '2026-01-01')",
            )
            .bind(id)
            .bind(stage)
            .execute(&pool)
            .await
            .unwrap();
            if let Some(version) = version {
                sqlx::query("INSERT INTO instance_pack_info VALUES (?, 'p#p', 'pack', ?)")
                    .bind(id)
                    .bind(version)
                    .execute(&pool)
                    .await
                    .unwrap();
            }
        }

        sqlx::raw_sql(include_str!(
            "../../migrations/20261227120000_pack_delivery.sql"
        ))
        .execute(&pool)
        .await
        .unwrap();

        let rows: Vec<(String, bool, Option<String>)> = sqlx::query_as(
            "SELECT instance_id, delivery_pending, pending_version_id
             FROM instance_pack_info ORDER BY instance_id",
        )
        .fetch_all(&pool)
        .await
        .unwrap();
        assert_eq!(
            rows,
            [
                ("cut-short".to_owned(), true, Some("v1".to_owned())),
                (
                    "game-cut-short".to_owned(),
                    true,
                    Some("2024/06".to_owned())
                ),
                ("reset".to_owned(), true, Some(String::new())),
                ("whole".to_owned(), false, None),
            ]
        );
    }

    /// The pack tables as they were before the migration, with foreign keys enforced as in the app.
    async fn pool_before() -> SqlitePool {
        let options = SqliteConnectOptions::new()
            .filename(":memory:")
            .foreign_keys(true);
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        for sql in [
            "CREATE TABLE instances (id TEXT PRIMARY KEY)",
            PACKS,
            INSTALLED_BY,
            "INSERT INTO instances (id) VALUES ('i')",
            "INSERT INTO packs (instance_id) VALUES ('i')",
        ] {
            sqlx::raw_sql(sql).execute(&pool).await.unwrap();
        }
        pool
    }

    /// In a transaction, as the migrator runs it: the deferred foreign keys last until its commit.
    async fn apply_slashes(pool: &SqlitePool) {
        let mut tx = pool.begin().await.unwrap();
        sqlx::raw_sql(SLASHES).execute(&mut *tx).await.unwrap();
        tx.commit().await.unwrap();
    }

    async fn add_file(pool: &SqlitePool, path: &str, hash: &str) {
        sqlx::query(
            "INSERT INTO pack_files (instance_id, content_path, file_name, hash)
             VALUES ('i', ?, 'a.jar', ?)",
        )
        .bind(path)
        .bind(hash)
        .execute(pool)
        .await
        .unwrap();
        sqlx::query(
            "INSERT INTO pack_file_updates
             (instance_id, content_path, provider_id, content_id, version_id)
             VALUES ('i', ?, 'p#c', 'content', ?)",
        )
        .bind(path)
        .bind(hash)
        .execute(pool)
        .await
        .unwrap();
    }

    async fn rows(pool: &SqlitePool, table: &str) -> Vec<(String, String)> {
        let query = if table == "pack_files" {
            "SELECT content_path, hash FROM pack_files ORDER BY content_path"
        } else {
            "SELECT content_path, version_id FROM pack_file_updates ORDER BY content_path"
        };
        sqlx::query(query)
            .fetch_all(pool)
            .await
            .unwrap()
            .iter()
            .map(|row| (row.get(0), row.get(1)))
            .collect()
    }

    #[tokio::test]
    async fn should_rename_backslash_paths_with_their_updates() {
        let pool = pool_before().await;
        add_file(&pool, r"mods\a.jar", "h1").await;
        add_file(&pool, "mods/b.jar", "h2").await;

        apply_slashes(&pool).await;

        let expected = vec![
            ("mods/a.jar".to_owned(), "h1".to_owned()),
            ("mods/b.jar".to_owned(), "h2".to_owned()),
        ];
        assert_eq!(rows(&pool, "pack_files").await, expected);
        assert_eq!(rows(&pool, "pack_file_updates").await, expected);
    }

    /// The pin has a table of its own: the instances and what hangs off them are as they were.
    #[tokio::test]
    async fn should_keep_instances_when_a_database_with_data_gets_the_pin() {
        let options = SqliteConnectOptions::new()
            .filename(":memory:")
            .foreign_keys(true);
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        sqlx::migrate!("./migrations")
            .run_to(20_261_231_120_000, &pool)
            .await
            .unwrap();
        sqlx::raw_sql(
            "INSERT INTO instances
                (id, name, install_stage, game_version, loader, created_at, modified_at)
             VALUES ('i', 'n', 'installed', '1.21.1', 'fabric',
                '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
             INSERT INTO instance_pack_info (instance_id, provider_id, modpack_id, version_id)
             VALUES ('i', 'p#p', 'pack', 'v1');",
        )
        .execute(&pool)
        .await
        .unwrap();

        run_migrations(&pool).await.unwrap();

        let id = InstanceId::try_from("i").unwrap();
        let pins = SqlitePinnedInstanceStorage::new(pool.clone());
        assert_eq!(pins.get().await.unwrap(), None);
        pins.pin(&id).await.unwrap();
        assert_eq!(pins.get().await.unwrap(), Some(id.clone()));
        let instance = SqliteInstanceStorage::new(pool).get(&id).await.unwrap();
        assert_eq!(instance.pack_info.unwrap().modpack_id.as_str(), "pack");
    }

    /// The groups have tables of their own: the instances, their pack and the pin stay.
    #[tokio::test]
    async fn should_keep_instances_when_a_database_with_data_gets_the_groups() {
        let options = SqliteConnectOptions::new()
            .filename(":memory:")
            .foreign_keys(true);
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        sqlx::migrate!("./migrations")
            .run_to(20_270_102_120_000, &pool)
            .await
            .unwrap();
        sqlx::raw_sql(
            "INSERT INTO instances
                (id, name, install_stage, game_version, loader, created_at, modified_at)
             VALUES ('i', 'n', 'installed', '1.21.1', 'fabric',
                '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
             INSERT INTO instance_pack_info (instance_id, provider_id, modpack_id, version_id)
             VALUES ('i', 'p#p', 'pack', 'v1');
             INSERT INTO pinned_instance (slot, instance_id) VALUES (1, 'i');",
        )
        .execute(&pool)
        .await
        .unwrap();

        run_migrations(&pool).await.unwrap();

        let id = InstanceId::try_from("i").unwrap();
        let groups = SqliteInstanceGroupStorage::new(pool.clone());
        assert_eq!(groups.list().await.unwrap(), []);
        let group = InstanceGroup {
            id: InstanceGroupId::generate(),
            name: InstanceGroupName::parse("Main").unwrap(),
            instance_ids: vec![id.clone()],
        };
        groups.create(&group).await.unwrap();
        assert_eq!(groups.list().await.unwrap(), [group]);
        let pins = SqlitePinnedInstanceStorage::new(pool.clone());
        assert_eq!(pins.get().await.unwrap(), Some(id.clone()));
        let instance = SqliteInstanceStorage::new(pool).get(&id).await.unwrap();
        assert_eq!(instance.pack_info.unwrap().modpack_id.as_str(), "pack");
    }

    /// An instance from before the column keeps the cube of its id, and what hangs off it stays.
    #[tokio::test]
    async fn should_leave_the_cube_unset_when_the_instance_is_of_an_older_build() {
        let options = SqliteConnectOptions::new()
            .filename(":memory:")
            .foreign_keys(true);
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        sqlx::migrate!("./migrations")
            .run_to(20_270_102_130_000, &pool)
            .await
            .unwrap();
        sqlx::raw_sql(
            "INSERT INTO instances
                (id, name, install_stage, game_version, loader, created_at, modified_at)
             VALUES ('i', 'n', 'installed', '1.21.1', 'fabric',
                '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
             INSERT INTO pinned_instance (slot, instance_id) VALUES (1, 'i');",
        )
        .execute(&pool)
        .await
        .unwrap();

        run_migrations(&pool).await.unwrap();

        let id = InstanceId::try_from("i").unwrap();
        let pins = SqlitePinnedInstanceStorage::new(pool.clone());
        assert_eq!(pins.get().await.unwrap(), Some(id.clone()));
        let instance = SqliteInstanceStorage::new(pool).get(&id).await.unwrap();
        assert_eq!(instance.cube_seed(), None);
    }

    /// Nothing tells whether the user chose a file recorded before the reason was kept.
    #[tokio::test]
    async fn should_keep_the_records_and_tell_no_reason_when_they_are_of_an_older_build() {
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(SqliteConnectOptions::new().filename(":memory:"))
            .await
            .unwrap();
        sqlx::migrate!("./migrations")
            .run_to(20_261_228_120_000, &pool)
            .await
            .unwrap();
        let provider = ModrinthContentProvider::provider_id();
        let hash = "a".repeat(40);
        sqlx::raw_sql(
            "INSERT INTO instances
                (id, name, install_stage, game_version, loader, created_at, modified_at)
             VALUES ('i', 'n', 'installed', '1.21.1', 'fabric', '2026-01-01', '2026-01-01');
             INSERT INTO packs (instance_id) VALUES ('i');",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query(
            "INSERT INTO pack_files (instance_id, content_path, file_name, name, hash, side,
                update_provider_id, installed_by_provider_id, installed_by_content_id)
             VALUES ('i', 'mods/a.jar', 'a.jar', 'A', ?1, 'client', ?2, ?2, 'a')",
        )
        .bind(&hash)
        .bind(provider.to_string())
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query("INSERT INTO pack_file_updates VALUES ('i', 'mods/a.jar', ?, 'a', 'v1')")
            .bind(provider.to_string())
            .execute(&pool)
            .await
            .unwrap();

        run_migrations(&pool).await.unwrap();

        let files = SqlitePackStorage::new(pool)
            .get_pack_files(&InstanceId::try_from("i").unwrap())
            .await
            .unwrap();
        assert_eq!(files.len(), 1);
        let file = &files[&ContentPath::parse("mods/a.jar").unwrap()];
        assert_eq!(file.install_reason, None);
        assert_eq!(file.name.as_deref(), Some("A"));
        assert_eq!(file.hash.to_string(), format!("sha1:{hash}"));
        assert_eq!(file.side, Some(FileSide::Client));
        let origin = file.installed_by.as_ref().unwrap();
        assert_eq!(origin.provider_id, provider);
        assert_eq!(origin.content_id.as_str(), "a");
        let update = &file.update.as_ref().unwrap()[&provider];
        assert_eq!(update.version.as_ref().unwrap().as_str(), "v1");
    }

    #[tokio::test]
    async fn should_keep_the_slash_row_when_both_spellings_exist() {
        let pool = pool_before().await;
        add_file(&pool, r"mods\a.jar", "old").await;
        add_file(&pool, "mods/a.jar", "kept").await;

        apply_slashes(&pool).await;

        let expected = vec![("mods/a.jar".to_owned(), "kept".to_owned())];
        assert_eq!(rows(&pool, "pack_files").await, expected);
        assert_eq!(rows(&pool, "pack_file_updates").await, expected);
    }

    #[tokio::test]
    async fn should_not_move_the_updates_of_a_dropped_row_onto_its_slash_twin() {
        let pool = pool_before().await;
        add_file(&pool, r"mods\a.jar", "old").await;
        sqlx::query(
            "INSERT INTO pack_files (instance_id, content_path, file_name, hash)
             VALUES ('i', 'mods/a.jar', 'a.jar', 'kept')",
        )
        .execute(&pool)
        .await
        .unwrap();

        apply_slashes(&pool).await;

        assert_eq!(
            rows(&pool, "pack_files").await,
            vec![("mods/a.jar".to_owned(), "kept".to_owned())]
        );
        assert!(rows(&pool, "pack_file_updates").await.is_empty());
    }
}
