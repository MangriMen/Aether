use crate::features::java::{
    JavaApplicationError, JavaInstallationService, JavaStorage, infra::SqliteJavaStorage,
};
use std::path::Path;
use tracing::{info, warn};

use super::run::StepOutcome;

/// The Java index of 0.8, in the Java directory.
pub(super) const LEGACY_JAVA_INDEX: &str = "java_versions.json";

/// Finds the Java installs a 0.8 data directory has and stores them, when the table is empty.
/// Only a data directory with the 0.8 index is searched: discovery is for its installs, not for
/// every start on which the table happens to be empty. The index stays: it is removed once the
/// whole import is done.
pub async fn migrate_java_to_sqlite(
    java_dir: &Path,
    installation_service: &dyn JavaInstallationService,
    sqlite_storage: &SqliteJavaStorage,
) -> crate::Result<StepOutcome> {
    if !java_dir.join(LEGACY_JAVA_INDEX).exists() {
        return Ok(StepOutcome::default());
    }

    let existing_java = sqlite_storage
        .list()
        .await
        .map_err(JavaApplicationError::from)?;

    if !existing_java.is_empty() {
        return Ok(StepOutcome::default());
    }

    info!(
        "Java storage is empty. Starting discovery in {:?}...",
        java_dir
    );

    // Instead of json migration run scanning
    let discovered_java = match installation_service
        .discover_installations(&[java_dir.to_path_buf()])
        .await
    {
        Ok(list) if !list.is_empty() => list,
        Ok(_) => {
            info!("No Java installations found in {:?}", java_dir);
            return Ok(StepOutcome::default());
        }
        Err(e) => {
            // Installed Java is found again when a game needs it, so nothing is lost.
            warn!(
                "Failed to discover Java installations during migration: {}",
                e
            );
            return Ok(StepOutcome::default());
        }
    };

    info!(
        "Found {} Java installations. Migrating to SQLite...",
        discovered_java.len()
    );

    let mut imported = 0;
    for java in discovered_java {
        let version_name = java.version().to_string();
        let major = java.major_version();

        match sqlite_storage.upsert(java).await {
            Ok(_) => imported += 1,
            Err(e) => warn!(
                "Failed to save Java {} (major: {}) to SQLite: {}",
                version_name, major, e
            ),
        }
    }

    info!("Java discovery and migration to SQLite completed successfully.");

    Ok(StepOutcome::imported(imported))
}
