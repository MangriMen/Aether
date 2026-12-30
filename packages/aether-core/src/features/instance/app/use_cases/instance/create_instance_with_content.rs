use std::sync::Arc;

use async_trait::async_trait;

use crate::features::{
    events::{ContentInstallEvent, EventEmitterExt, SharedEventEmitter},
    instance::{
        AtomicInstallParams, ContentInstallParams, ContentType, CreateInstanceUseCasePort,
        CreateInstanceWithContentUseCasePort, CreatedInstance, InstallContentUseCasePort,
        InstanceError, NewInstance, NewInstanceContent,
    },
};

/// Creates an instance and installs content, with what it needs, into it.
///
/// A failed creation leaves nothing, and the content is not touched. Once the instance is there
/// it stays: a failed install is told by an event and not by the answer, so that it reaches the
/// interface even when the page that asked is gone.
pub struct CreateInstanceWithContentUseCase {
    create_instance: Arc<dyn CreateInstanceUseCasePort>,
    install_content: Arc<dyn InstallContentUseCasePort>,
    event_emitter: SharedEventEmitter,
}

impl CreateInstanceWithContentUseCase {
    pub fn new(
        create_instance: Arc<dyn CreateInstanceUseCasePort>,
        install_content: Arc<dyn InstallContentUseCasePort>,
        event_emitter: SharedEventEmitter,
    ) -> Self {
        Self {
            create_instance,
            install_content,
            event_emitter,
        }
    }
}

#[async_trait]
impl CreateInstanceWithContentUseCasePort for CreateInstanceWithContentUseCase {
    async fn execute(
        &self,
        new_instance: NewInstance,
        content: NewInstanceContent,
    ) -> Result<CreatedInstance, InstanceError> {
        let content_type = content.content_type;
        // A modpack makes its own instance. Refused before the game is downloaded for nothing.
        if content_type == ContentType::Modpack {
            return Err(InstanceError::UnsupportedContentType { content_type });
        }

        let game_version = new_instance.game_version.clone();
        // Only mods depend on a loader.
        let loader = (content_type == ContentType::Mod).then_some(new_instance.mod_loader);
        let instance_id = self.create_instance.execute(new_instance, None).await?;

        let params = AtomicInstallParams {
            base: content.base,
            instance_id: instance_id.clone(),
            game_version,
            loader,
            content_type,
            content_name: content.content_name,
            skip_dependencies: false,
        };
        let installed = self
            .install_content
            .execute(ContentInstallParams::Atomic(params.clone()))
            .await;

        let content = match installed {
            Ok(outcome) => Some(outcome),
            // Called off by the user, or the instance is being removed: nothing went wrong.
            Err(InstanceError::Cancelled) => None,
            Err(error) => {
                tracing::warn!(
                    "Instance \"{instance_id}\" is created without {}: {error}",
                    params.content_id
                );
                self.event_emitter
                    .emit_safe(ContentInstallEvent::NewInstanceWithoutContent { params, error })
                    .await;
                None
            }
        };

        Ok(CreatedInstance {
            instance_id,
            content,
        })
    }
}
