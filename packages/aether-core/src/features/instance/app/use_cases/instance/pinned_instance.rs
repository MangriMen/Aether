use std::sync::Arc;

use async_trait::async_trait;

use crate::features::instance::app::ports::{
    GetPinnedInstanceUseCasePort, PinInstanceUseCasePort, PinnedInstanceStorage,
    UnpinInstanceUseCasePort,
};
use crate::features::instance::{InstanceError, InstanceId};

pub struct GetPinnedInstanceUseCase {
    storage: Arc<dyn PinnedInstanceStorage>,
}

impl GetPinnedInstanceUseCase {
    pub fn new(storage: Arc<dyn PinnedInstanceStorage>) -> Self {
        Self { storage }
    }
}

#[async_trait]
impl GetPinnedInstanceUseCasePort for GetPinnedInstanceUseCase {
    async fn execute(&self) -> Result<Option<InstanceId>, InstanceError> {
        self.storage.get().await
    }
}

pub struct PinInstanceUseCase {
    storage: Arc<dyn PinnedInstanceStorage>,
}

impl PinInstanceUseCase {
    pub fn new(storage: Arc<dyn PinnedInstanceStorage>) -> Self {
        Self { storage }
    }
}

#[async_trait]
impl PinInstanceUseCasePort for PinInstanceUseCase {
    async fn execute(&self, instance_id: InstanceId) -> Result<(), InstanceError> {
        self.storage.pin(&instance_id).await
    }
}

pub struct UnpinInstanceUseCase {
    storage: Arc<dyn PinnedInstanceStorage>,
}

impl UnpinInstanceUseCase {
    pub fn new(storage: Arc<dyn PinnedInstanceStorage>) -> Self {
        Self { storage }
    }
}

#[async_trait]
impl UnpinInstanceUseCasePort for UnpinInstanceUseCase {
    async fn execute(&self, instance_id: InstanceId) -> Result<(), InstanceError> {
        self.storage.unpin(&instance_id).await
    }
}
