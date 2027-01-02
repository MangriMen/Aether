mod content_providers;
mod event_emitting_instance_storage;
pub(crate) mod fs;
mod fs_content_icon_cache;
mod instance_event_handler;
pub(crate) mod legacy_provider_id;
mod services;
mod sqlite;
pub(crate) mod stored_content_id;
pub(crate) mod stored_content_path;
pub(crate) mod stored_hash;
pub(crate) mod stored_side;
mod universal_content_metadata_cache;

pub use content_providers::{
    MODRINTH_CATEGORIES_NAMESPACE, ModrinthContentProvider, MrpackCacheCleaner, mrpack_dir,
};
pub use event_emitting_instance_storage::EventEmittingInstanceStorage;
pub use fs::LegacyInstanceScanner;
pub use fs_content_icon_cache::{CONTENT_ICONS_FOLDER, FsContentIconCache, icon_redirect_policy};
pub use instance_event_handler::InstanceEventHandler;
pub use services::{
    FsContentFileService, FsInstanceFileService, FsPackCopyService, InstanceWatcherServiceImpl,
    NoPlatformProviderSelection, SettingsPlatformProviderSelection, check_plugin_read_allowed,
    check_plugin_write_allowed, check_size, resolve_instance_file_path,
};
pub use sqlite::{
    SqliteDeliveredFileStorage, SqliteInstanceGroupStorage, SqliteInstanceStorage,
    SqlitePackStorage, SqlitePinnedInstanceStorage,
};
pub use universal_content_metadata_cache::NAMESPACES as CONTENT_METADATA_NAMESPACES;
pub use universal_content_metadata_cache::UniversalContentMetadataCache;
