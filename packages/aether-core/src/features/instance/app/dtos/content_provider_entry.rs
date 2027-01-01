use crate::{features::instance::ContentProviderCapabilityMetadata, shared::capability::PluginId};

/// A registered content provider, as the UI lists it.
#[derive(Debug, Clone)]
pub struct ContentProviderEntry {
    pub plugin_id: PluginId,
    pub capability: ContentProviderCapabilityMetadata,
    /// Whether it tells what a file is by its hash. Apart from the capability, which a plugin
    /// declares in its manifest: the manifest does not say this.
    pub identifies_files: bool,
}
