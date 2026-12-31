use tempfile::TempDir;

use crate::features::{
    instance::PluginId,
    plugins::{Plugin, PluginCapabilities, PluginManifest},
};

pub struct ExtractedPlugin {
    pub plugin_id: PluginId,
    pub manifest: PluginManifest,
    pub content: PluginContent,
}

/// An extracted plugin as it was before it went to the plugins folder, where anyone may change
/// it. What the core remembers of an install is this, never what it finds there afterwards.
pub struct DeliveredPlugin {
    pub plugin: Plugin,
    /// Lowercase hex sha256 of the plugin's wasm blob.
    pub wasm_sha256: String,
    /// As [`PluginStorage::read_readme`] gives it.
    ///
    /// [`PluginStorage::read_readme`]: crate::features::plugins::PluginStorage::read_readme
    pub readme: Option<String>,
}

pub enum PluginContent {
    Filesystem { temp_dir: TempDir },
}

pub struct ArchiveMetadata {
    pub manifest: PluginManifest,
    /// `capabilities.json`, already validated; `None` when absent.
    pub capabilities: Option<PluginCapabilities>,
}
