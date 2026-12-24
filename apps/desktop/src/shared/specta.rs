use std::{
    env,
    path::{Path, PathBuf},
};

/// What the feature bindings contain in place of the real `FrontendError`: an alias of the
/// one in `errors.ts`.
///
/// Every command returns `FrontendError`, so each feature file would otherwise repeat it with
/// all of its DTOs. Both types share one specta identity and the higher version provides the
/// declaration, so the real type, and what only it refers to, is never collected.
mod imported {
    use specta::{Type, Types, datatype::DataType};

    #[derive(Type)]
    #[specta(
        identity(key = "aether::FrontendError", version = 1),
        type = ErrorsFileImport
    )]
    pub enum FrontendError {}

    enum ErrorsFileImport {}

    impl Type for ErrorsFileImport {
        fn definition(_: &mut Types) -> DataType {
            specta_typescript::define("import(\"./errors\").FrontendError").into()
        }
    }
}

fn get_default_builder(plugin_name: &'static str) -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new()
        .error_handling(tauri_specta::ErrorHandlingMode::Throw)
        .plugin_name(plugin_name)
        .disable_serde_phases()
        // Has to come before the commands: DTOs collected earlier would stay in the bindings.
        .typ::<imported::FrontendError>()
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

    /// Exports the error type the feature bindings import.
    fn export_errors(&self) {
        let types = specta::Types::default().register::<crate::core::FrontendError>();
        let bindings = specta_typescript::Typescript::default()
            .export(&types, specta_serde::Format)
            .unwrap_or_else(|err| panic!("Failed to export error bindings.{err}"));

        let path = self.out_dir.join("errors.ts");

        // Like the feature files, left alone when unchanged, so that a debug start of the app
        // does not reload the frontend.
        if std::fs::read_to_string(&path).is_ok_and(|current| current == bindings) {
            return;
        }

        std::fs::write(&path, bindings)
            .unwrap_or_else(|err| panic!("Failed to write error bindings.{err}"));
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

    exporter.export_errors();

    for (name, builder) in builders_with_names {
        exporter.export(name, builder);
    }
}
