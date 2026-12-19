//! Data of version 0.8 or older that the current version did not take. Stays after the legacy
//! import is removed; until then it only logs what it finds, as the import still takes it.

use std::path::Path;

use aether_core::features::legacy::infra::{
    LegacyRoots, LegacyState, detect_legacy, legacy_import_marker_state,
};
use aether_core::features::settings::LocationInfo;

// TODO: fill in with the release that carries the import, in the commit that removes it.
#[expect(
    dead_code,
    reason = "used once the import is removed in the release after the bridge"
)]
const BRIDGE_VERSION: &str = "";
#[expect(
    dead_code,
    reason = "used once the import is removed in the release after the bridge"
)]
const BRIDGE_URL: &str = "";

/// Logs the legacy data found before the import takes it.
pub async fn log_legacy_data(location_info: &LocationInfo) {
    let roots = LegacyRoots::new(location_info.config_dir().to_path_buf());
    let marker = legacy_import_marker_state(&location_info.db_path()).await;
    if let LegacyState::Found(found) = detect_legacy(&roots, marker) {
        tracing::info!("Found legacy data to import: {found:?}");
    }
}

/// What the user is told once the legacy data was set aside in `backup_dir`.
#[expect(
    dead_code,
    reason = "called once the import is removed in the release after the bridge"
)]
fn quarantine_message(backup_dir: &Path) -> String {
    format!(
        "Aether found data from version 0.8 or older that this version cannot read. It was moved \
         to {}. To keep it, install Aether v{BRIDGE_VERSION} ({BRIDGE_URL}), run it once, then \
         update.",
        backup_dir.display()
    )
}
