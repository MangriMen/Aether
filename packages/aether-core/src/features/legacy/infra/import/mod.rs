//! The import of the data of 0.8 and later builds into SQLite, for the bridge release. The
//! desktop app runs the steps in order; the whole module goes in the release after it.

mod archive;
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
mod migrate_minecraft_metadata_to_sqlite;
mod migrate_packs_to_sqlite;
mod migrate_settings_to_sqlite;
mod pack_file;
mod relocate;
mod run;
mod settings;
pub mod steps;
mod username;

pub use fs_credentials_storage::*;
pub use fs_default_instance_settings_storage::FsDefaultInstanceSettingsStorage;
pub use fs_instance_storage::*;
pub use fs_pack_storage::*;
pub use fs_settings_storage::FsSettingsStorage;
pub use migrate_credentials_to_sqlite::LegacyCredentialsOutcome;
pub use migrate_packs_to_sqlite::{LegacyPacksOutcome, PackSkipReason, SkippedPackEntry};
pub use run::{
    FailedStep, IMPORT_DONE_KEY, LegacyArea, LegacyImport, LegacyImportReport, LegacyStep,
    MAX_FAILED_RUNS, SkippedItem, StepOutcome,
};
