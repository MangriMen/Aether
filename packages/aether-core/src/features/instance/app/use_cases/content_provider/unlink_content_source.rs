//! Takes the source away from a file of an instance: from then on it is shown and treated as a
//! file added by hand. Only its records change, the file on disk is neither read nor written.

use std::{sync::Arc, time::Duration};

use async_trait::async_trait;

use super::install_plan_executor::{is_pack_of, override_key};
use crate::features::{
    events::{EventEmitterExt, InstanceEvent, InstanceEventType, SharedEventEmitter},
    instance::{
        ContentPath, InstallReason, InstanceError, InstanceId, InstanceLocks, InstanceStorage,
        PackFile, PackStorage, app::ports::UnlinkContentSourceUseCasePort,
    },
};

/// How long an unlink waits for the instance's lock before the instance counts as busy.
const LOCK_WAIT: Duration = Duration::from_secs(5);

pub struct UnlinkContentSource {
    pub instance_id: InstanceId,
    /// The file, enabled or disabled.
    pub content_path: ContentPath,
}

/// Unlinks under the instance's lock. It waits for it only for a while: behind a plan it would
/// otherwise unlink whatever the plan has put there since the user asked.
///
/// Every record of the file is unlinked, that of the enabled path and that of the disabled one:
/// a source left on either would let an install of that content remove the file.
pub struct UnlinkContentSourceUseCase {
    event_emitter: SharedEventEmitter,
    instance_storage: Arc<dyn InstanceStorage>,
    pack_storage: Arc<dyn PackStorage>,
    instance_locks: Arc<InstanceLocks>,
    lock_wait: Duration,
}

impl UnlinkContentSourceUseCase {
    pub fn new(
        event_emitter: SharedEventEmitter,
        instance_storage: Arc<dyn InstanceStorage>,
        pack_storage: Arc<dyn PackStorage>,
        instance_locks: Arc<InstanceLocks>,
    ) -> Self {
        Self {
            event_emitter,
            instance_storage,
            pack_storage,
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

    pub async fn execute(&self, input: UnlinkContentSource) -> Result<(), InstanceError> {
        let UnlinkContentSource {
            instance_id,
            content_path,
        } = input;

        let Some(_lock) = self
            .instance_locks
            .lock_within(&instance_id, self.lock_wait)
            .await
        else {
            return Err(InstanceError::InstanceStillInstalling {
                instance_id: instance_id.into(),
            });
        };

        let instance = self.instance_storage.get(&instance_id).await?;
        let key = override_key(&content_path);
        let records: Vec<(ContentPath, PackFile)> = self
            .pack_storage
            .get_pack_files(&instance_id)
            .await?
            .into_iter()
            .filter(|(path, _)| override_key(path) == key)
            .collect();
        // Wider than what the search for sources passes over: either field names one.
        if !records
            .iter()
            .any(|(_, record)| record.update_provider_id.is_some() || record.update.is_some())
        {
            return Ok(());
        }

        let (paths, records): (Vec<_>, Vec<_>) = records
            .into_iter()
            .map(|(path, record)| {
                let is_packs = record
                    .installed_by
                    .as_ref()
                    .is_some_and(|origin| is_pack_of(&instance, origin));
                (path, unlinked(record, is_packs))
            })
            .unzip();
        self.pack_storage
            .update_pack_file_many(&instance_id, &paths, &records)
            .await?;

        self.event_emitter
            .emit_safe(InstanceEvent {
                event: InstanceEventType::Edited,
                instance_id,
            })
            .await;

        Ok(())
    }
}

/// `record` without its source. `is_packs`: the pack of the instance installed the file.
///
/// The pack's file stays the pack's, for an update of it to go on replacing it. Any other loses
/// its owner, whose content an install would otherwise take it for, and is the user's choice if it
/// was anybody's: an update of a pack then leaves it. One nothing tells about may be the pack's,
/// recorded before owners were, and marking it would keep the pack from ever updating it.
fn unlinked(record: PackFile, is_packs: bool) -> PackFile {
    let (installed_by, install_reason) = if is_packs {
        (record.installed_by, record.install_reason)
    } else {
        let was_anybodys = record.installed_by.is_some() || record.install_reason.is_some();
        (None, was_anybodys.then_some(InstallReason::Requested))
    };

    PackFile {
        name: None,
        update_provider_id: None,
        update: None,
        installed_by,
        install_reason,
        ..record
    }
}

#[async_trait]
impl UnlinkContentSourceUseCasePort for UnlinkContentSourceUseCase {
    async fn execute(&self, input: UnlinkContentSource) -> Result<(), InstanceError> {
        self.execute(input).await
    }
}
