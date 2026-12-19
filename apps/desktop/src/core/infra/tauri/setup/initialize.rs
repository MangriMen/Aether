use std::sync::Arc;

use aether_core::features::events::SharedEventEmitter;
use aether_core::features::process::ProcessFeature;
use aether_core::features::settings::LocationInfo;
use log::error;
use sqlx::{SqlitePool, migrate::MigrateError};
use tauri::{App, AppHandle, Manager};

use super::fatal::exit_with_error;
use super::migrations::StartupMigrationError;

use crate::core::app::build_container;
use crate::core::{
    AppSettingsStorageState, ContainerState, EventEmitterState, InitializePluginsUseCase,
    WindowLabel, WindowManager, WindowManagerState,
};
use crate::features::settings::{AppSettings, AppSettingsStorage};

use super::{
    legacy, legacy_import, listeners::setup_listeners, migrations::run_migrations,
    sqlite::create_pool, state::create_location_info, state::register_state,
    watchdog::run_window_is_visible_watch_dog,
};

fn migration_error_message(error: &StartupMigrationError) -> String {
    match error {
        StartupMigrationError::Migrate(MigrateError::VersionMissing(_)) => "The database was created by a newer version of Aether and cannot be opened by this one. \
             Update Aether and try again."
            .to_owned(),
        other => format!("Failed to update the database: {other}"),
    }
}

pub fn initialize_app<R: tauri::Runtime>(app: &mut App<R>) {
    let app_handle = app.handle();

    let location_info = Arc::new(create_location_info(app_handle));

    let pool = tauri::async_runtime::block_on(async {
        let pool = create_pool(location_info.db_path())
            .await
            .unwrap_or_else(|err| {
                exit_with_error(&format!(
                    "Failed to open the database. Make sure Aether is not already running \
                     and its data folder is writable.\n\n{err}"
                ))
            });

        if let Err(error) = run_migrations(pool.clone()).await {
            exit_with_error(&migration_error_message(&error));
        }

        pool
    });

    register_state(app_handle, location_info.clone(), pool.clone());

    post_initialize(app_handle.clone(), location_info, pool);
}

fn post_initialize<R: tauri::Runtime>(
    app_handle: AppHandle<R>,
    location_info: Arc<LocationInfo>,
    pool: SqlitePool,
) {
    let app_settings_storage_state = app_handle.state::<AppSettingsStorageState>();
    let app_settings_storage = app_settings_storage_state.inner().clone();

    let window_manager_state = app_handle.state::<WindowManagerState<R>>();
    let event_emitter_state = app_handle.state::<EventEmitterState<R>>();

    let window_manager = window_manager_state.inner().clone();
    let event_emitter = event_emitter_state.inner().clone();

    let core_event_emitter: SharedEventEmitter = event_emitter.clone();

    let legacy_roots = legacy::legacy_roots(&app_handle, &location_info);

    tauri::async_runtime::spawn(async move {
        // Off the main thread, which runs the event loop the dialogs need, and before the
        // container, which reads what the import writes.
        legacy::log_legacy_data(&legacy_roots, &location_info).await;
        legacy_import::run_and_report(&legacy_roots, &pool).await;

        let container = build_container(location_info, core_event_emitter, pool)
            .await
            .unwrap_or_else(|err| exit_with_error(&format!("Failed to initialize Aether: {err}")));

        // Before the container is managed, so that no command finds the games an earlier
        // launcher left running missing: they are not launched twice, removed or updated under.
        let pending_adoptions = container.adopt_game_processes_use_case().execute().await;

        app_handle.manage(ContainerState(container.clone()));

        // Before the window, so that games are taken over while it loads.
        tauri::async_runtime::spawn(pending_adoptions);

        let main_window_label = WindowLabel::Main;

        let app_settings = app_settings_storage.get().await.unwrap_or_else(|err| {
            exit_with_error(&format!("Failed to read the app settings: {err}"))
        });

        window_manager
            .create_window(
                main_window_label,
                app_settings.transparent,
                app_settings.window_effect,
            )
            .await
            .unwrap_or_else(|err| {
                exit_with_error(&format!(
                    "Failed to create the main window. Make sure the WebView2 runtime is \
                     installed.\n\n{err}"
                ))
            });

        app_settings_storage
            .upsert(AppSettings {
                is_actual_transparent: app_settings.transparent,
                ..app_settings
            })
            .await
            .unwrap_or_else(|err| error!("Failed to set actual transparent: {err}"));

        tauri::async_runtime::spawn(async move {
            if let Err(err) = InitializePluginsUseCase::execute(container).await {
                error!("Failed to initialize plugins: {err}");
            }
        });

        setup_listeners(
            app_settings_storage.clone(),
            window_manager.clone(),
            event_emitter,
        );

        let main_window = window_manager
            .get_window(main_window_label)
            .expect("Main window handle disappeared after successful creation");

        run_window_is_visible_watch_dog(main_window).await;
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn should_explain_a_database_from_a_newer_version_on_one_line() {
        let message = migration_error_message(&StartupMigrationError::Migrate(
            MigrateError::VersionMissing(1),
        ));

        assert!(message.contains("newer version of Aether"));
        assert!(message.contains("Update Aether"));
    }
}
