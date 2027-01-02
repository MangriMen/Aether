use std::{sync::Arc, time::Instant};

use async_trait::async_trait;

use crate::{
    features::{
        instance::{
            CapabilityId, ContentProvider, Importer, InstanceError, InstanceId, InstanceStorage,
            OptionalPackFiles, PluginId, Updater, app::ports::ListOptionalPackFilesUseCasePort,
        },
        plugins::UserAction,
    },
    shared::capability::CapabilityRegistry,
};

/// Only for the user to ask for, as the first step of an import or an update: it is a
/// `UserAction`.
pub struct ListOptionalPackFilesUseCase {
    instance_storage: Arc<dyn InstanceStorage>,
    importers_registry: Arc<dyn CapabilityRegistry<Arc<dyn Importer>>>,
    updaters_registry: Arc<dyn CapabilityRegistry<Arc<dyn Updater>>>,
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
}

impl ListOptionalPackFilesUseCase {
    pub fn new(
        instance_storage: Arc<dyn InstanceStorage>,
        importers_registry: Arc<dyn CapabilityRegistry<Arc<dyn Importer>>>,
        updaters_registry: Arc<dyn CapabilityRegistry<Arc<dyn Updater>>>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    ) -> Self {
        Self {
            instance_storage,
            importers_registry,
            updaters_registry,
            provider_registry,
        }
    }
}

#[async_trait]
impl ListOptionalPackFilesUseCasePort for ListOptionalPackFilesUseCase {
    async fn of_source(
        &self,
        plugin_id: PluginId,
        importer_id: CapabilityId,
        path: String,
    ) -> Result<OptionalPackFiles, InstanceError> {
        let action = UserAction::new(plugin_id.clone(), Instant::now(), None);
        let importer = self
            .importers_registry
            .find_by_plugin_and_capability_id(&plugin_id, &importer_id)
            .await
            .map_err(|_| InstanceError::ImporterNotFound {
                importer_id: importer_id.to_string(),
            })?;

        action
            .run(importer.capability.list_optional_files(&path))
            .await
    }

    async fn of_instance(
        &self,
        instance_id: InstanceId,
    ) -> Result<OptionalPackFiles, InstanceError> {
        let asked_at = Instant::now();
        let pack_info = self
            .instance_storage
            .get(&instance_id)
            .await?
            .pack_info
            .ok_or(InstanceError::PackInfoNotFound)?;
        let (plugin_id, capability_id) = (
            &pack_info.provider_id.plugin_id,
            &pack_info.provider_id.capability_id,
        );

        if let Ok(updater) = self
            .updaters_registry
            .find_by_plugin_and_capability_id(plugin_id, capability_id)
            .await
        {
            return UserAction::new(plugin_id.clone(), asked_at, Some(instance_id.clone()))
                .run(updater.capability.list_optional_files(&instance_id))
                .await;
        }

        // A pack updated by a plan: the launcher installs all of it.
        self.provider_registry
            .find_by_plugin_and_capability_id(plugin_id, capability_id)
            .await
            .map(|_| OptionalPackFiles::default())
            .map_err(|_| InstanceError::UpdaterNotFound {
                modpack_id: pack_info.modpack_id.to_string(),
            })
    }
}
