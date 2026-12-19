//! Data of version 0.8 or older that the current version did not take. Stays after the legacy
//! import is removed; until then it only logs what it finds, as the import still takes it.

use std::path::{Path, PathBuf};

use aether_core::features::legacy::infra::{
    LegacyRoots, LegacyState, detect_legacy, legacy_import_marker_state,
};
use aether_core::features::settings::LocationInfo;
use tauri::{AppHandle, Manager};

use super::state::data_dir_override;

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

/// The directories legacy data may be in: the data directory in use, and the one 0.8 used when it
/// is another.
///
/// 0.8 kept its data in the app data directory, later builds in the app config directory. On
/// Linux these differ (`~/.local/share/aether.launcher` and `~/.config/aether.launcher`);
/// elsewhere they are one directory. The `launcherDir` and `metadataDir` of the `settings.json` of
/// 0.8 add none: no 0.8 build could set them to anything but its app data directory.
pub fn legacy_roots<R: tauri::Runtime>(
    app_handle: &AppHandle<R>,
    location_info: &LocationInfo,
) -> LegacyRoots {
    let root = location_info.config_dir().to_path_buf();
    let overridden = data_dir_override().is_some();
    let path = app_handle.path();
    let old_roots = match (path.app_data_dir(), path.app_config_dir()) {
        (Ok(app_data_dir), Ok(app_config_dir)) => {
            old_roots(app_data_dir, &app_config_dir, overridden)
        }
        (Err(err), _) | (_, Err(err)) => {
            tracing::warn!("Failed to resolve the data directory of 0.8: {err}");
            Vec::new()
        }
    };
    LegacyRoots { root, old_roots }
}

/// The data directory of 0.8, `app_data_dir`, when it is not the one in use. A data directory
/// `overridden` for a debug build holds data of its own: the real data of the user is not
/// legacy data of it.
fn old_roots(app_data_dir: PathBuf, app_config_dir: &Path, overridden: bool) -> Vec<PathBuf> {
    if overridden || app_data_dir == app_config_dir {
        Vec::new()
    } else {
        vec![app_data_dir]
    }
}

/// Logs the legacy data found before the import takes it.
pub async fn log_legacy_data(roots: &LegacyRoots, location_info: &LocationInfo) {
    let marker = legacy_import_marker_state(&location_info.db_path()).await;
    if let LegacyState::Found(found) = detect_legacy(roots, marker) {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn should_not_use_an_old_root_when_the_data_dir_is_overridden() {
        let app_data_dir = PathBuf::from("home/.local/share/aether.launcher");
        let app_config_dir = Path::new("home/.config/aether.launcher");

        assert!(old_roots(app_data_dir.clone(), app_config_dir, true).is_empty());
        // Without the override, the old one is used only where it is another directory.
        assert_eq!(
            old_roots(app_data_dir.clone(), app_config_dir, false),
            vec![app_data_dir.clone()]
        );
        assert!(old_roots(app_data_dir.clone(), &app_data_dir, false).is_empty());
    }
}
