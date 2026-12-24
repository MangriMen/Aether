use std::env;

use tauri::{Builder, Wry};

use crate::core::infra::tauri::setup::protocols::{ASSET_PROTOCOL, handle_asset_request};
use crate::features::{
    auth, events, game_log, instance, java, minecraft, plugins, process, settings, update,
};
use crate::shared::specta::get_all_features_builders;

use super::{
    super::api, super::window::get_main_window_state_flags, events::handle_app_events,
    initialize::initialize_app, log::default_log_builder, pipe::Pipe,
};

/// Entry point for the Tauri runtime
/// Orchestrates the build process and starts the event loop
pub fn launch_app() -> crate::Result<()> {
    super::fatal::install_panic_hook();

    // Another global subscriber would only cost the span traces of errors.
    let capture_error =
        tracing::subscriber::set_global_default(super::span_capture::span_capture());

    let app = build_app()?;
    // The logger is up only once the app is built; the release build has no console to print to.
    if let Err(err) = capture_error {
        tracing::warn!(error = %err, "Span capture is off, error logs carry no span trace");
    }

    app.run(handle_app_events);
    Ok(())
}

fn build_app() -> crate::Result<tauri::App> {
    create_app()
        .build(tauri::generate_context!())
        .map_err(|e| crate::Error::LaunchError(e.to_string()))
}

fn create_app() -> Builder<Wry> {
    let builders_with_name = get_all_features_builders();

    #[cfg(debug_assertions)]
    crate::shared::specta::export_specta_builders(&builders_with_name);

    Builder::default()
        .pipe(configure_single_instance)
        .setup(move |app| {
            for (_, builder) in &builders_with_name {
                builder.mount_events(app)?;
            }

            initialize_app(app);

            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol(ASSET_PROTOCOL, |context, request, responder| {
            let app_handle = context.app_handle().clone();

            tauri::async_runtime::spawn(async move {
                handle_asset_request(app_handle, request, responder).await;
            });
        })
        .pipe(configure_system_plugins)
        .pipe(configure_feature_plugins)
}

/// Must be the first plugin: a second copy has to exit before anything opens the database.
/// A debug build may run next to a release one (and against its own `AETHER_DATA_DIR`).
fn configure_single_instance(builder: Builder<Wry>) -> Builder<Wry> {
    if cfg!(debug_assertions) {
        return builder;
    }

    builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        super::single_instance::focus_main_window(app);
    }))
}

fn configure_system_plugins(builder: Builder<Wry>) -> Builder<Wry> {
    builder
        .plugin(tauri_plugin_updater::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(default_log_builder().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_os::init())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(get_main_window_state_flags())
                .build(),
        )
}

fn configure_feature_plugins(builder: Builder<Wry>) -> Builder<Wry> {
    builder
        .plugin(api::init())
        .plugin(auth::init())
        .plugin(events::init())
        .plugin(game_log::init())
        .plugin(instance::init())
        .plugin(java::init())
        .plugin(minecraft::init())
        .plugin(process::init())
        .plugin(plugins::init())
        .plugin(settings::init())
        .plugin(update::init())
}
