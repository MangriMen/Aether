use std::sync::Arc;

use async_trait::async_trait;

use crate::features::instance::app::ports::ListProvidersUseCasePort;
use crate::{
    features::instance::{ContentProvider, ContentProviderEntry, InstanceError},
    shared::capability::CapabilityRegistry,
};

pub struct ListProvidersUseCase {
    content_provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
}

impl ListProvidersUseCase {
    pub fn new(
        content_provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    ) -> Self {
        Self {
            content_provider_registry,
        }
    }

    pub async fn execute(&self) -> Result<Vec<ContentProviderEntry>, InstanceError> {
        Ok(self
            .content_provider_registry
            .list()
            .await
            .map_err(|_| InstanceError::CapabilityOperationError)?
            .into_iter()
            .map(|entry| ContentProviderEntry {
                plugin_id: entry.plugin_id,
                capability: entry.capability.metadata().clone(),
                identifies_files: entry.capability.identifies_files(),
            })
            .collect())
    }
}

#[async_trait]
impl ListProvidersUseCasePort for ListProvidersUseCase {
    async fn execute(&self) -> Result<Vec<ContentProviderEntry>, InstanceError> {
        self.execute().await
    }
}
