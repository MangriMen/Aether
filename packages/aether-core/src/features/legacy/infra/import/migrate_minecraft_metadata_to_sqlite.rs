use std::path::Path;

use tracing::{info, warn};

use crate::shared::io::infra::remove_dir_all;

use super::run::StepOutcome;

/// Removes the Minecraft metadata cache of 0.8 (`cache/minecraft`): the metadata is cached in
/// SQLite now, and fetched again when needed.
pub async fn migrate_minecraft_metadata_to_sqlite(cache_dir: &Path) -> StepOutcome {
    let minecraft_metadata_cache = cache_dir.join("minecraft");

    if minecraft_metadata_cache.exists() {
        match remove_dir_all(minecraft_metadata_cache).await {
            Ok(()) => {
                info!("Legacy Minecraft metadata found and removed");
            }
            Err(err) => {
                // A leftover cache takes room but is never read.
                warn!("Failed to remove legacy Minecraft metadata: {err}");
            }
        }
    }

    StepOutcome::default()
}
