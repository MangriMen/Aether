//! The import of the data of 0.8 and later builds into SQLite, for the bridge release. The
//! desktop app runs the steps in order; the whole module goes in the release after it.

mod backup;
mod credentials;
mod fs_credentials_storage;
mod fs_default_instance_settings_storage;
mod fs_instance_storage;
mod fs_pack_storage;
mod fs_settings_storage;
mod migrate_credentials_to_sqlite;
mod migrate_default_instance_settings_to_sqlite;
mod migrate_instances_to_sqlite;
mod migrate_java_to_sqlite;
mod migrate_packs_to_sqlite;
mod migrate_settings_to_sqlite;
mod pack_file;
mod relocate;
mod remove_minecraft_metadata_cache;
mod run;
mod settings;
pub mod steps;
mod username;

pub use fs_instance_storage::FsInstanceStorage;
pub use run::{
    FailedStep, LegacyArea, LegacyImport, LegacyImportReport, LegacyStep, SkippedItem, StepOutcome,
};
