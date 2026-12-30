use std::{path::PathBuf, sync::Arc};

use aether_core::{features::settings::LocationInfo, shared::cache::infra::AssetPreview};
use sqlx::SqlitePool;
use tauri::{AppHandle, Manager};

use crate::{
    core::{
        AppSettingsStorageState, CloseConfirmationState, EventEmitterState, PreventExitState,
        TauriWindowManager, WindowManagerState,
    },
    features::{
        events::infra::TauriEventEmitter, settings::infra::SqliteAppSettingsStorage,
        update::infra::TauriUpdateService,
    },
    shared::IdempotencyManager,
};

pub fn register_state<R: tauri::Runtime>(
    app_handle: &AppHandle<R>,
    location_info: Arc<LocationInfo>,
    pool: SqlitePool,
) {
    let app_settings_storage: AppSettingsStorageState =
        Arc::new(SqliteAppSettingsStorage::new(pool.clone()));

    let window_manager: WindowManagerState<R> =
        Arc::new(TauriWindowManager::new(app_handle.clone()));

    let event_emitter: EventEmitterState<R> = Arc::new(TauriEventEmitter::new(app_handle.clone()));

    let tauri_update_service = Arc::new(TauriUpdateService::new(
        app_handle.clone(),
        event_emitter.clone(),
    ));

    let prevent_exit_state = PreventExitState::new(false);

    let idempotency_manager = IdempotencyManager::default();

    app_handle.manage(location_info);
    app_handle.manage(pool);
    app_handle.manage(app_settings_storage);
    app_handle.manage(window_manager);
    app_handle.manage(event_emitter);
    app_handle.manage(tauri_update_service);
    app_handle.manage(prevent_exit_state);
    app_handle.manage(CloseConfirmationState::default());
    app_handle.manage(idempotency_manager);
    app_handle.manage(AssetPreview::default());
}

pub fn create_location_info<R: tauri::Runtime>(app_handle: &AppHandle<R>) -> LocationInfo {
    let launcher_dir = launcher_dir(app_handle);

    LocationInfo::new(launcher_dir.clone(), launcher_dir)
}

/// The directory all of the launcher's data lives in: the app config directory, unless
/// [`data_dir_override`] names another.
fn launcher_dir<R: tauri::Runtime>(app_handle: &AppHandle<R>) -> PathBuf {
    data_dir_override().unwrap_or_else(|| {
        app_handle
            .path()
            .app_config_dir()
            .expect("Failed to resolve app config directory")
    })
}

/// The data directory a debug build was pointed at with `AETHER_DATA_DIR`, to run against data of
/// its own (tests, trying a change) without touching the user's. A release build ignores it: it
/// is no way to point the launcher somewhere else.
pub(super) fn data_dir_override() -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    if let Some(dir) = std::env::var_os("AETHER_DATA_DIR").filter(|dir| !dir.is_empty()) {
        return Some(dir.into());
    }

    None
}
