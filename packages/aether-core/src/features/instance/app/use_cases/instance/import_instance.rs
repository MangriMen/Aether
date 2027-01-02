use std::{sync::Arc, time::Instant};

use async_trait::async_trait;
use serde::{Deserialize, Serialize};

use crate::features::instance::app::ports::ImportInstanceUseCasePort;
use crate::{
    features::{
        instance::{
            CapabilityId, ImportOutcome, Importer, InstanceError, InstanceId, InstanceInstallStage,
            InstanceStorage, OptionalFilesChoice, PluginId,
        },
        plugins::UserAction,
    },
    shared::capability::CapabilityRegistry,
};

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImportInstance {
    pub plugin_id: PluginId,
    pub importer_id: CapabilityId,
    pub path: String,
    /// What the user chose of the optional files; `None` when they were not asked.
    #[serde(default)]
    pub optional_files: Option<OptionalFilesChoice>,
}

/// Imports an instance through a plugin. Only for the user to ask for: it is a `UserAction`.
///
/// A failed import leaves the instances it created for a pack `NotInstalled`, with the pack
/// [pending](crate::features::instance::PendingPack): how much of it went in is not known, and an
/// update goes on with it. A launcher that died during the import leaves them the same way once it
/// is started again
/// ([`reset_stuck_install_stages`](crate::features::instance::reset_stuck_install_stages)).
pub struct ImportInstanceUseCase {
    importers_registry: Arc<dyn CapabilityRegistry<Arc<dyn Importer>>>,
    instance_storage: Arc<dyn InstanceStorage>,
}

impl ImportInstanceUseCase {
    pub fn new(
        importers_registry: Arc<dyn CapabilityRegistry<Arc<dyn Importer>>>,
        instance_storage: Arc<dyn InstanceStorage>,
    ) -> Self {
        Self {
            importers_registry,
            instance_storage,
        }
    }

    pub async fn execute(&self, import_instance: ImportInstance) -> Result<(), InstanceError> {
        let ImportInstance {
            plugin_id,
            importer_id,
            path,
            optional_files,
        } = import_instance;
        let action = UserAction::new(plugin_id.clone(), Instant::now(), None);

        let importer = self
            .importers_registry
            .find_by_plugin_and_capability_id(&plugin_id, &importer_id)
            .await
            .map_err(|_| InstanceError::ImporterNotFound {
                importer_id: importer_id.to_string(),
            })?;

        let ImportOutcome {
            pack_instances,
            mut result,
        } = action
            .run(importer.capability.import(&path, optional_files))
            .await;

        let is_delivered = result.is_ok();
        for instance_id in pack_instances {
            if let Err(err) = self.settle(&instance_id, &plugin_id, is_delivered).await {
                tracing::warn!(error = %err, "Could not settle the install stage of \"{instance_id}\"");
                // What the import itself ended in comes first.
                result = result.and(Err(err));
            }
        }
        result
    }

    /// Takes an instance the import created for a pack out of `PackInstalling`. One the user
    /// removed meanwhile is nothing to settle, nor is another plugin's that took its id since.
    async fn settle(
        &self,
        instance_id: &InstanceId,
        plugin_id: &PluginId,
        is_delivered: bool,
    ) -> Result<(), InstanceError> {
        let settled = self
            .instance_storage
            .update(
                instance_id,
                Box::new(|instance| {
                    let is_own = instance
                        .pack_info
                        .as_ref()
                        .is_some_and(|pack_info| pack_info.provider_id.plugin_id == *plugin_id);
                    if !is_own || instance.install_stage != InstanceInstallStage::PackInstalling {
                        return Ok(false);
                    }
                    if is_delivered {
                        instance.mark_installed();
                    } else {
                        instance.install_stage = InstanceInstallStage::NotInstalled;
                    }
                    Ok(true)
                }),
            )
            .await;
        match settled {
            Ok(_) | Err(InstanceError::NotFound { .. }) => Ok(()),
            Err(err) => Err(err),
        }
    }
}

#[async_trait]
impl ImportInstanceUseCasePort for ImportInstanceUseCase {
    async fn execute(&self, import_instance: ImportInstance) -> Result<(), InstanceError> {
        self.execute(import_instance).await
    }
}
