use std::sync::Arc;

use async_trait::async_trait;

use crate::features::instance::app::ports::{
    CreateInstanceGroupUseCasePort, EditInstanceGroupUseCasePort, InstanceGroupStorage,
    ListInstanceGroupsUseCasePort, MoveInstanceGroupUseCasePort, RemoveInstanceGroupUseCasePort,
};
use crate::features::instance::{
    InstanceError, InstanceGroup, InstanceGroupEdit, InstanceGroupId, InstanceGroupName, InstanceId,
};

pub struct ListInstanceGroupsUseCase {
    storage: Arc<dyn InstanceGroupStorage>,
}

impl ListInstanceGroupsUseCase {
    pub fn new(storage: Arc<dyn InstanceGroupStorage>) -> Self {
        Self { storage }
    }
}

#[async_trait]
impl ListInstanceGroupsUseCasePort for ListInstanceGroupsUseCase {
    async fn execute(&self) -> Result<Vec<InstanceGroup>, InstanceError> {
        self.storage.list().await
    }
}

pub struct CreateInstanceGroupUseCase {
    storage: Arc<dyn InstanceGroupStorage>,
}

impl CreateInstanceGroupUseCase {
    pub fn new(storage: Arc<dyn InstanceGroupStorage>) -> Self {
        Self { storage }
    }
}

#[async_trait]
impl CreateInstanceGroupUseCasePort for CreateInstanceGroupUseCase {
    async fn execute(
        &self,
        name: InstanceGroupName,
        instance_ids: Vec<InstanceId>,
    ) -> Result<InstanceGroupId, InstanceError> {
        let group = InstanceGroup {
            id: InstanceGroupId::generate(),
            name,
            instance_ids,
        };
        self.storage.create(&group).await?;
        Ok(group.id)
    }
}

pub struct EditInstanceGroupUseCase {
    storage: Arc<dyn InstanceGroupStorage>,
}

impl EditInstanceGroupUseCase {
    pub fn new(storage: Arc<dyn InstanceGroupStorage>) -> Self {
        Self { storage }
    }
}

#[async_trait]
impl EditInstanceGroupUseCasePort for EditInstanceGroupUseCase {
    async fn execute(
        &self,
        id: InstanceGroupId,
        edit: InstanceGroupEdit,
    ) -> Result<(), InstanceError> {
        self.storage.edit(id, &edit).await
    }
}

pub struct MoveInstanceGroupUseCase {
    storage: Arc<dyn InstanceGroupStorage>,
}

impl MoveInstanceGroupUseCase {
    pub fn new(storage: Arc<dyn InstanceGroupStorage>) -> Self {
        Self { storage }
    }
}

#[async_trait]
impl MoveInstanceGroupUseCasePort for MoveInstanceGroupUseCase {
    async fn execute(
        &self,
        id: InstanceGroupId,
        before: Option<InstanceGroupId>,
    ) -> Result<(), InstanceError> {
        self.storage.move_before(id, before).await
    }
}

pub struct RemoveInstanceGroupUseCase {
    storage: Arc<dyn InstanceGroupStorage>,
}

impl RemoveInstanceGroupUseCase {
    pub fn new(storage: Arc<dyn InstanceGroupStorage>) -> Self {
        Self { storage }
    }
}

#[async_trait]
impl RemoveInstanceGroupUseCasePort for RemoveInstanceGroupUseCase {
    async fn execute(&self, id: InstanceGroupId) -> Result<(), InstanceError> {
        self.storage.remove(id).await
    }
}
