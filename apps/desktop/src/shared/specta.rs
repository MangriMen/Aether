use std::{
    env,
    path::{Path, PathBuf},
};

fn get_default_builder(plugin_name: &'static str) -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new()
        .error_handling(tauri_specta::ErrorHandlingMode::Throw)
        .plugin_name(plugin_name)
        .disable_serde_phases()
}

pub fn get_all_features_builders() -> Vec<(&'static str, tauri_specta::Builder<tauri::Wry>)> {
    use crate::shared::commands::{
        APPLICATION_PLUGIN_NAME, AUTH_PLUGIN_NAME, EVENTS_PLUGIN_NAME, GAME_LOG_PLUGIN_NAME,
        INSTANCE_PLUGIN_NAME, JAVA_PLUGIN_NAME, MINECRAFT_PLUGIN_NAME, PLUGIN_PLUGIN_NAME,
        PROCESS_PLUGIN_NAME, SETTINGS_PLUGIN_NAME, UPDATE_PLUGIN_NAME,
    };

    use crate::features::{
        auth, events, game_log, instance, java, minecraft, plugins, process, settings, update,
    };

    let features_data: Vec<(
        &'static str,
        tauri_specta::Commands<tauri::Wry>,
        Option<tauri_specta::Events>,
    )> = vec![
        (
            APPLICATION_PLUGIN_NAME,
            crate::core::get_specta_commands(),
            None,
        ),
        (AUTH_PLUGIN_NAME, auth::get_specta_commands(), None),
        (
            EVENTS_PLUGIN_NAME,
            events::get_specta_commands(),
            Some(events::get_specta_events()),
        ),
        (
            GAME_LOG_PLUGIN_NAME,
            game_log::get_specta_commands(),
            Some(game_log::get_specta_events()),
        ),
        (
            INSTANCE_PLUGIN_NAME,
            instance::get_specta_commands(),
            Some(instance::get_specta_events()),
        ),
        (
            JAVA_PLUGIN_NAME,
            java::get_specta_commands(),
            Some(java::get_specta_events()),
        ),
        (
            MINECRAFT_PLUGIN_NAME,
            minecraft::get_specta_commands(),
            None,
        ),
        (
            PLUGIN_PLUGIN_NAME,
            plugins::get_specta_commands(),
            Some(plugins::get_specta_events()),
        ),
        (
            PROCESS_PLUGIN_NAME,
            process::get_specta_commands(),
            Some(process::get_specta_events()),
        ),
        (SETTINGS_PLUGIN_NAME, settings::get_specta_commands(), None),
        (UPDATE_PLUGIN_NAME, update::get_specta_commands(), None),
    ];

    features_data
        .into_iter()
        .map(|(name, commands, events)| {
            let builder = get_default_builder(name).commands(commands);

            let builder = if let Some(events) = events {
                builder.events(events)
            } else {
                builder
            };

            (name, builder)
        })
        .collect()
}

pub struct Exporter {
    out_dir: PathBuf,
}

impl Exporter {
    fn new<T: AsRef<Path>>(out_dir: T) -> Self {
        let _ = std::fs::create_dir_all(&out_dir);
        Self {
            out_dir: out_dir.as_ref().to_path_buf(),
        }
    }

    pub fn export(&self, plugin_name: &'static str, builder: &tauri_specta::Builder<tauri::Wry>) {
        builder
            .export(
                specta_typescript::Typescript::default(),
                self.out_dir.join(format!("{plugin_name}.ts")),
            )
            .unwrap_or_else(|err| panic!("Failed to export {plugin_name} bindings.{err}"));
    }
}

pub fn get_export_path() -> std::path::PathBuf {
    if let Ok(env_path) = env::var("BINDINGS_EXPORT_PATH") {
        return PathBuf::from(env_path);
    }

    let mut path = PathBuf::from(env!("CARGO_MANIFEST_DIR"));

    path.pop();

    path.push("frontend/src/platform/bindings");

    path
}

pub fn export_specta_builders(
    builders_with_names: &[(&'static str, tauri_specta::Builder<tauri::Wry>)],
) {
    let exporter = Exporter::new(get_export_path());

    for (name, builder) in builders_with_names {
        exporter.export(name, builder);
    }
}
