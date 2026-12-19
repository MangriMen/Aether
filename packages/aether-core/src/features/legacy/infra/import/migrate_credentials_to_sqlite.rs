use std::path::{Path, PathBuf};

use tracing::{info, warn};

use crate::{
    features::auth::{
        AuthApplicationError, Credential, CredentialsStorage, infra::SqliteCredentialsStorage,
    },
    shared::io::domain::IoError,
};

use super::fs_credentials_storage::FsCredentialsStorage;

/// Where earlier builds archived the legacy files they had imported.
const MIGRATED_DIR_NAME: &str = "migrated";

/// How a migration that did not fail ended.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LegacyCredentialsOutcome {
    /// Nothing left to report.
    Done,
    /// The file could not be parsed, so no accounts were taken from it; it was deleted.
    UnreadableRemoved,
    /// Accounts are in the database, but a plaintext file could not be deleted.
    PlaintextNotRemoved(PathBuf),
}

/// What becomes of the accounts of the file when the database already has accounts.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WhenAccountsStored {
    /// The file is one an earlier build left after it imported it: it is deleted unread, so that
    /// an account removed since is not brought back.
    Discard,
    /// No build imported the file (the old data directory of 0.8 on Linux): the accounts the
    /// database does not have (by id) are added, inactive, so that none is lost.
    AddMissing,
}

/// Moves legacy `credentials.json` into `SQLite`. The file holds plaintext tokens, so it is
/// deleted once the database is the source of truth, or when it cannot be parsed. A parse error is
/// never returned: its text can quote a token.
pub async fn migrate_credentials_to_sqlite(
    fs_storage: &FsCredentialsStorage,
    sqlite_storage: &SqliteCredentialsStorage,
    when_stored: WhenAccountsStored,
) -> crate::Result<LegacyCredentialsOutcome> {
    let old_path = fs_storage.get_file_path();
    let mut not_removed: Option<PathBuf> = None;

    // Earlier versions archived the file (or set it aside as `.corrupt`); drop those copies.
    let migrated_path = old_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(MIGRATED_DIR_NAME);
    remove(&migrated_path.join("credentials.json"), &mut not_removed).await;
    remove(
        &migrated_path.join("credentials.json.corrupt"),
        &mut not_removed,
    )
    .await;

    // No need to migrate
    if !old_path.exists() {
        return Ok(finish(not_removed, LegacyCredentialsOutcome::Done));
    }

    let stored = sqlite_storage.list().await?;
    if !stored.is_empty() && when_stored == WhenAccountsStored::Discard {
        remove(&old_path, &mut not_removed).await;
        return Ok(finish(not_removed, LegacyCredentialsOutcome::Done));
    }

    let old_credentials = match fs_storage.read_legacy().await {
        Ok(value) => value,
        Err(IoError::DeserializationError(_)) => {
            // Unparsable: it would fail the same way on every start, and it holds plaintext tokens.
            remove(&old_path, &mut not_removed).await;
            return Ok(finish(
                not_removed,
                LegacyCredentialsOutcome::UnreadableRemoved,
            ));
        }
        // Busy, permission, timeout...: may succeed next start, so keep the file.
        Err(err) => return Err(AuthApplicationError::from(err).into()),
    };

    let to_store = if stored.is_empty() {
        keep_first_active(old_credentials)
    } else {
        // The active account stays the one the database has.
        old_credentials
            .into_iter()
            .filter(|old| !stored.iter().any(|kept| kept.id() == old.id()))
            .map(|mut old| {
                old.deactivate();
                old
            })
            .collect()
    };

    if to_store.is_empty() {
        remove(&old_path, &mut not_removed).await;
        return Ok(finish(not_removed, LegacyCredentialsOutcome::Done));
    }

    info!("Legacy credentials found. Starting migration to SQLite...");

    sqlite_storage.upsert_all(to_store).await?;

    remove(&old_path, &mut not_removed).await;

    Ok(finish(not_removed, LegacyCredentialsOutcome::Done))
}

/// Remembers the first plaintext file that could not be deleted.
async fn remove(path: &Path, not_removed: &mut Option<PathBuf>) {
    if !remove_legacy_file(path).await && not_removed.is_none() {
        *not_removed = Some(path.to_path_buf());
    }
}

/// Deletes a legacy credentials file that must not stay on disk. Returns `true` when the file is
/// gone (a missing file counts), `false` when removal failed; the failure is logged either way.
async fn remove_legacy_file(path: &Path) -> bool {
    match tokio::fs::remove_file(path).await {
        Ok(()) => {
            info!("Legacy credentials file removed: {path:?}");
            true
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => true,
        Err(err) => {
            warn!("Failed to remove legacy credentials file {path:?}: {err}");
            false
        }
    }
}

/// A plaintext file that could not be deleted must reach the user, not only the log.
fn finish(
    not_removed: Option<PathBuf>,
    outcome: LegacyCredentialsOutcome,
) -> LegacyCredentialsOutcome {
    match not_removed {
        Some(path) => LegacyCredentialsOutcome::PlaintextNotRemoved(path),
        None => outcome,
    }
}

/// The database holds one active account, but an old file may list several.
fn keep_first_active(mut credentials: Vec<Credential>) -> Vec<Credential> {
    let mut seen_active = false;
    for credential in &mut credentials {
        if credential.is_active() {
            if seen_active {
                credential.deactivate();
            }
            seen_active = true;
        }
    }
    credentials
}

#[cfg(test)]
mod tests {
    use sqlx::sqlite::SqliteConnectOptions;

    use crate::features::auth::tests::fixtures::CredentialsBuilder;

    use super::*;

    async fn sqlite() -> SqliteCredentialsStorage {
        let options = SqliteConnectOptions::new()
            .filename(":memory:")
            .create_if_missing(true);
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        crate::core::migrations::run_migrations(&pool)
            .await
            .unwrap();
        SqliteCredentialsStorage::new(pool)
    }

    async fn legacy_file(dir: &Path, credentials: &[Credential]) -> FsCredentialsStorage {
        let fs = FsCredentialsStorage::new(dir);
        fs.upsert_all(credentials.to_vec()).await.unwrap();
        fs
    }

    #[test]
    fn should_keep_only_the_first_active_account_when_several_are_active() {
        let first = CredentialsBuilder::new("First").with_active(true).build();
        let second = CredentialsBuilder::new("Second").with_active(true).build();
        let third = CredentialsBuilder::new("Third").build();

        let result = keep_first_active(vec![first.clone(), second, third]);

        let active: Vec<_> = result
            .iter()
            .filter(|c| c.is_active())
            .map(Credential::id)
            .collect();
        assert_eq!(active, vec![first.id()]);
    }

    #[tokio::test]
    async fn should_return_false_when_the_file_cannot_be_removed() {
        let dir = tempfile::tempdir().unwrap();
        // A directory in place of the file makes the removal fail with a non-NotFound error.
        let path = dir.path().join("credentials.json");
        std::fs::create_dir(&path).unwrap();

        let removed = remove_legacy_file(&path).await;

        assert!(!removed);
        assert!(path.exists());
        assert!(remove_legacy_file(&dir.path().join("missing.json")).await);
    }

    #[tokio::test]
    async fn should_delete_the_old_file_without_keeping_a_copy_after_migration() {
        let dir = tempfile::tempdir().unwrap();
        let account = CredentialsBuilder::new("Alice").with_active(true).build();
        let fs = legacy_file(dir.path(), std::slice::from_ref(&account)).await;
        let sqlite = sqlite().await;

        migrate_credentials_to_sqlite(&fs, &sqlite, WhenAccountsStored::Discard)
            .await
            .unwrap();

        assert!(!fs.get_file_path().exists());
        assert!(
            !dir.path()
                .join("migrated")
                .join("credentials.json")
                .exists()
        );
        let stored = sqlite.list().await.unwrap();
        assert_eq!(stored.len(), 1);
        assert_eq!(stored[0].id(), account.id());
    }

    #[tokio::test]
    async fn should_delete_leftovers_in_migrated_even_without_an_old_file() {
        let dir = tempfile::tempdir().unwrap();
        let migrated = dir.path().join("migrated");
        std::fs::create_dir_all(&migrated).unwrap();
        std::fs::write(migrated.join("credentials.json"), "[]").unwrap();
        std::fs::write(migrated.join("credentials.json.corrupt"), "{").unwrap();
        let fs = FsCredentialsStorage::new(dir.path());

        migrate_credentials_to_sqlite(&fs, &sqlite().await, WhenAccountsStored::Discard)
            .await
            .unwrap();

        assert!(!migrated.join("credentials.json").exists());
        assert!(!migrated.join("credentials.json.corrupt").exists());
    }

    #[tokio::test]
    async fn should_delete_the_old_file_and_keep_the_database_when_it_is_populated() {
        let dir = tempfile::tempdir().unwrap();
        let stored = CredentialsBuilder::new("Stored").with_active(true).build();
        let legacy = CredentialsBuilder::new("Legacy").build();
        let fs = legacy_file(dir.path(), &[legacy]).await;
        let sqlite = sqlite().await;
        sqlite.upsert(stored.clone()).await.unwrap();

        migrate_credentials_to_sqlite(&fs, &sqlite, WhenAccountsStored::Discard)
            .await
            .unwrap();

        assert!(!fs.get_file_path().exists());
        let after = sqlite.list().await.unwrap();
        assert_eq!(after.len(), 1);
        assert_eq!(after[0].id(), stored.id());
    }

    #[tokio::test]
    async fn should_delete_an_empty_old_file() {
        let dir = tempfile::tempdir().unwrap();
        let fs = FsCredentialsStorage::new(dir.path());
        std::fs::write(fs.get_file_path(), "[]").unwrap();

        migrate_credentials_to_sqlite(&fs, &sqlite().await, WhenAccountsStored::Discard)
            .await
            .unwrap();

        assert!(!fs.get_file_path().exists());
    }

    #[tokio::test]
    async fn should_delete_an_unparsable_file_and_report_it() {
        let dir = tempfile::tempdir().unwrap();
        let fs = FsCredentialsStorage::new(dir.path());
        std::fs::write(fs.get_file_path(), "{ not json").unwrap();

        let result =
            migrate_credentials_to_sqlite(&fs, &sqlite().await, WhenAccountsStored::Discard).await;

        assert_eq!(result.unwrap(), LegacyCredentialsOutcome::UnreadableRemoved);
        assert!(!fs.get_file_path().exists());
        assert!(
            !dir.path()
                .join("migrated")
                .join("credentials.json.corrupt")
                .exists()
        );
    }

    #[tokio::test]
    async fn should_delete_the_file_without_leaking_a_token_when_a_field_has_the_wrong_type() {
        let dir = tempfile::tempdir().unwrap();
        let fs = FsCredentialsStorage::new(dir.path());
        std::fs::write(
            fs.get_file_path(),
            r#"[{"expires": "SECRET-TOKEN", "username": "Alice"}]"#,
        )
        .unwrap();

        let result =
            migrate_credentials_to_sqlite(&fs, &sqlite().await, WhenAccountsStored::Discard).await;

        assert!(!fs.get_file_path().exists());
        assert!(!format!("{result:?}").contains("SECRET-TOKEN"));
        if let Err(err) = &result {
            assert!(!err.to_string().contains("SECRET-TOKEN"));
        }
        assert_eq!(result.unwrap(), LegacyCredentialsOutcome::UnreadableRemoved);
    }

    #[tokio::test]
    async fn should_delete_a_valid_json_file_with_the_wrong_schema() {
        let dir = tempfile::tempdir().unwrap();
        let fs = FsCredentialsStorage::new(dir.path());
        std::fs::write(fs.get_file_path(), r#"[{"username": "Alice"}]"#).unwrap();

        let result =
            migrate_credentials_to_sqlite(&fs, &sqlite().await, WhenAccountsStored::Discard).await;

        assert_eq!(result.unwrap(), LegacyCredentialsOutcome::UnreadableRemoved);
        assert!(!fs.get_file_path().exists());
    }

    #[tokio::test]
    async fn should_report_the_path_when_a_leftover_in_migrated_cannot_be_removed() {
        let dir = tempfile::tempdir().unwrap();
        let account = CredentialsBuilder::new("Alice").with_active(true).build();
        let fs = legacy_file(dir.path(), std::slice::from_ref(&account)).await;
        let leftover = dir.path().join("migrated").join("credentials.json");
        std::fs::create_dir_all(&leftover).unwrap();
        let sqlite = sqlite().await;

        let result = migrate_credentials_to_sqlite(&fs, &sqlite, WhenAccountsStored::Discard).await;

        assert_eq!(
            result.unwrap(),
            LegacyCredentialsOutcome::PlaintextNotRemoved(leftover)
        );
        // The other steps still ran.
        assert!(!fs.get_file_path().exists());
        assert_eq!(sqlite.list().await.unwrap().len(), 1);
    }

    #[tokio::test]
    async fn should_keep_the_file_when_it_cannot_be_read_for_a_reason_other_than_parsing() {
        let dir = tempfile::tempdir().unwrap();
        let fs = FsCredentialsStorage::new(dir.path());
        // A directory in place of the file: exists, but reading it is an IO error, not a parse one.
        std::fs::create_dir(fs.get_file_path()).unwrap();

        let result =
            migrate_credentials_to_sqlite(&fs, &sqlite().await, WhenAccountsStored::Discard).await;

        assert!(result.is_err());
        assert!(fs.get_file_path().exists());
    }
}
