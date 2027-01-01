use std::{sync::Arc, time::Duration};

use async_trait::async_trait;

use crate::features::instance::app::ports::ChangeContentStateUseCasePort;
use crate::features::{
    events::{EventEmitterExt, InstanceEvent, InstanceEventType, SharedEventEmitter},
    instance::{
        ContentPath, InstanceError, InstanceId, InstanceLockGuard, InstanceLocks,
        app::ContentFileService,
    },
};

/// How long a toggle waits for the instance's lock before the instance counts as busy.
const LOCK_WAIT: Duration = Duration::from_secs(5);

pub enum ContentStateAction {
    Enable,
    Disable,
}

pub struct ChangeContentState {
    pub instance_id: InstanceId,
    pub content_paths: Vec<ContentPath>,
    pub action: ContentStateAction,
    /// The instance's lock, when the caller runs under it already.
    lent_lock: Option<InstanceLockGuard>,
}

impl ChangeContentState {
    pub fn single(
        instance_id: InstanceId,
        content_path: ContentPath,
        action: ContentStateAction,
    ) -> Self {
        Self {
            instance_id,
            content_paths: vec![content_path],
            action,
            lent_lock: None,
        }
    }

    pub fn multiple(
        instance_id: InstanceId,
        content_paths: Vec<ContentPath>,
        action: ContentStateAction,
    ) -> Self {
        Self {
            instance_id,
            content_paths,
            action,
            lent_lock: None,
        }
    }

    /// Make the change under `lock`, if there is one and it is of this instance, rather than wait
    /// for it: the core lends it to a plugin it calls under it.
    #[must_use]
    pub(crate) fn under(mut self, lock: Option<InstanceLockGuard>) -> Self {
        self.lent_lock = lock;
        self
    }
}

/// Enables or disables content under the instance's lock ([`InstanceLocks`]): not while a plan
/// is changing the same files, which would leave both the enabled and the disabled copy.
///
/// It waits for the lock only for [`LOCK_WAIT`]: a toggle behind another toggle is let through,
/// one behind a plan is refused as the instance still installing. A plugin reaches this use case
/// through a host function. One the core calls as the updater of the instance, or tells of its
/// launch, was [lent](ChangeContentState::under) the lock and does not wait; one called for
/// something else may be what the holder of the lock waits for, and waiting for good would hang
/// both.
pub struct ChangeContentStateUseCase {
    event_emitter: SharedEventEmitter,
    content_file_service: Arc<dyn ContentFileService>,
    instance_locks: Arc<InstanceLocks>,
    lock_wait: Duration,
}

impl ChangeContentStateUseCase {
    pub fn new(
        event_emitter: SharedEventEmitter,
        content_file_service: Arc<dyn ContentFileService>,
        instance_locks: Arc<InstanceLocks>,
    ) -> Self {
        Self {
            event_emitter,
            content_file_service,
            instance_locks,
            lock_wait: LOCK_WAIT,
        }
    }

    /// Wait for the lock for `lock_wait` instead of the default.
    #[must_use]
    pub fn with_lock_wait(mut self, lock_wait: Duration) -> Self {
        self.lock_wait = lock_wait;
        self
    }

    pub async fn execute(&self, input: ChangeContentState) -> Result<(), InstanceError> {
        let ChangeContentState {
            instance_id,
            content_paths,
            action,
            lent_lock,
        } = input;

        let Some(_lock) = self
            .instance_locks
            .lent_or_within(lent_lock, &instance_id, self.lock_wait)
            .await
        else {
            return Err(InstanceError::InstanceStillInstalling {
                instance_id: instance_id.into(),
            });
        };

        let result = match action {
            ContentStateAction::Enable => {
                self.content_file_service
                    .enable_content_files(&instance_id, content_paths.as_slice())
                    .await
            }
            ContentStateAction::Disable => {
                self.content_file_service
                    .disable_content_files(&instance_id, content_paths.as_slice())
                    .await
            }
        };

        // Files that did change are announced even when others did not.
        if let Err(err) = &result
            && !matches!(err, InstanceError::ContentStateChangeFailed { changed, .. } if *changed > 0)
        {
            return result;
        }

        self.event_emitter
            .emit_safe(InstanceEvent {
                event: InstanceEventType::Edited,
                instance_id,
            })
            .await;

        result
    }
}

#[async_trait]
impl ChangeContentStateUseCasePort for ChangeContentStateUseCase {
    async fn execute(&self, input: ChangeContentState) -> Result<(), InstanceError> {
        self.execute(input).await
    }
}
