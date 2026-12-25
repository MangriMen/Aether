use std::sync::Arc;

use async_trait::async_trait;

use crate::{
    features::instance::{
        ContentProvider, ContentVersionId, InstanceError, InstanceId, InstanceStorage, PackInfo,
        PackMetadata, PackSource, PackUpdate, app::ports::CheckPackUpdateUseCasePort,
    },
    shared::capability::CapabilityRegistry,
};

/// Tells what an update of an instance's pack would install, without changing anything.
///
/// It takes no lock: the answer is a hint, and the update is asked for the version it named.
pub struct CheckPackUpdateUseCase {
    instance_storage: Arc<dyn InstanceStorage>,
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
}

impl CheckPackUpdateUseCase {
    pub fn new(
        instance_storage: Arc<dyn InstanceStorage>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    ) -> Self {
        Self {
            instance_storage,
            provider_registry,
        }
    }
}

#[async_trait]
impl CheckPackUpdateUseCasePort for CheckPackUpdateUseCase {
    async fn execute(&self, instance_id: InstanceId) -> Result<PackUpdate, InstanceError> {
        let instance = self.instance_storage.get(&instance_id).await?;
        let pack_info = instance.pack_info.ok_or(InstanceError::PackInfoNotFound)?;

        let provider = self
            .provider_registry
            .find_by_plugin_and_capability_id(
                &pack_info.provider_id.plugin_id,
                &pack_info.provider_id.capability_id,
            )
            .await;
        let Ok(provider) = provider else {
            return Ok(PackUpdate::Unknown);
        };
        // The updater takes no version, so none can be promised.
        if !provider.capability.plans_installs() {
            return Ok(PackUpdate::Unknown);
        }

        let Some(metadata) = next_pack_version(provider.capability.as_ref(), &pack_info).await?
        else {
            return Ok(PackUpdate::Unknown);
        };
        let Some(version_id) = metadata.version_id else {
            return Ok(PackUpdate::Unknown);
        };

        Ok(if version_id.as_str() == pack_info.version_id {
            PackUpdate::UpToDate { version_id }
        } else {
            PackUpdate::Available {
                version_id,
                version_name: metadata.version_name,
                game_version: metadata.game_version,
                mod_loader: metadata.mod_loader,
            }
        })
    }
}

/// The pack as an update would take it: by the release channel of the installed version, never
/// older. `None` — the provider cannot tell without the plan, which then picks it the same way.
pub(super) async fn next_pack_version(
    provider: &dyn ContentProvider,
    pack_info: &PackInfo,
) -> Result<Option<PackMetadata>, InstanceError> {
    match provider
        .resolve_pack_metadata(PackSource::Content {
            content_id: pack_info.modpack_id.clone(),
            version: None,
            installed_version: installed_version_of(pack_info),
        })
        .await
    {
        Ok(metadata) => Ok(Some(metadata)),
        Err(InstanceError::UnsupportedOperation {
            operation: "resolve_pack_metadata",
            ..
        }) => Ok(None),
        Err(err) => Err(err),
    }
}

/// The pack's version label as a provider's version id, when it is one.
pub(super) fn installed_version_of(pack_info: &PackInfo) -> Option<ContentVersionId> {
    ContentVersionId::try_from(pack_info.version_id.as_str()).ok()
}
