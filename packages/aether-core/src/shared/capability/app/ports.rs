use async_trait::async_trait;

use crate::shared::capability::domain::{CapabilityEntry, CapabilityId, PluginId, RegistryError};

#[async_trait]
pub trait CapabilityRegistry<C: Send + Sync + Clone>: Send + Sync {
    fn get_type(&self) -> &'static str;

    async fn add(
        &self,
        plugin_id: PluginId,
        capability_id: CapabilityId,
        capability: C,
    ) -> Result<(), RegistryError>;

    async fn list(&self) -> Result<Vec<CapabilityEntry<C>>, RegistryError>;

    async fn find_by_capability_id(
        &self,
        capability_id: &CapabilityId,
    ) -> Result<Vec<CapabilityEntry<C>>, RegistryError>;

    async fn find_by_plugin_and_capability_id(
        &self,
        plugin_id: &PluginId,
        capability_id: &CapabilityId,
    ) -> Result<CapabilityEntry<C>, RegistryError>;

    async fn remove(
        &self,
        plugin_id: PluginId,
        capability_id: CapabilityId,
    ) -> Result<(), RegistryError>;

    /// Removes every capability of `plugin_id` whose id is not in `keep`.
    async fn retain(
        &self,
        plugin_id: &PluginId,
        keep: &[CapabilityId],
    ) -> Result<(), RegistryError>;
}
