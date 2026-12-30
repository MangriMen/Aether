use std::sync::Arc;

use async_trait::async_trait;

use crate::features::instance::app::ports::GetSearchCapabilitiesUseCasePort;
use crate::{
    features::instance::{
        ContentProvider, ContentSearchCapabilities, InstanceError,
        app::ContentSearchCapabilitiesParams,
    },
    shared::capability::CapabilityRegistry,
};

pub struct GetSearchCapabilitiesUseCase {
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
}

impl GetSearchCapabilitiesUseCase {
    pub fn new(provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>) -> Self {
        Self { provider_registry }
    }

    pub async fn execute(
        &self,
        params: ContentSearchCapabilitiesParams,
    ) -> Result<ContentSearchCapabilities, InstanceError> {
        let provider_id = &params.provider_id;

        let provider = self
            .provider_registry
            .find_by_plugin_and_capability_id(&provider_id.plugin_id, &provider_id.capability_id)
            .await
            .map_err(|_| InstanceError::ContentProviderNotFound {
                plugin_id: provider_id.plugin_id.to_string(),
                capability_id: provider_id.capability_id.to_string(),
            })?;

        Ok(provider
            .capability
            .search_capabilities(params.content_type)
            .await)
    }
}

#[async_trait]
impl GetSearchCapabilitiesUseCasePort for GetSearchCapabilitiesUseCase {
    async fn execute(
        &self,
        params: ContentSearchCapabilitiesParams,
    ) -> Result<ContentSearchCapabilities, InstanceError> {
        self.execute(params).await
    }
}
