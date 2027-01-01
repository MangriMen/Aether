//! An action the user started with a button, while the core works on it.
//!
//! A command the user denied is refused without a question, or a plugin could ask until they give
//! in. Once the user starts an import or an update, though, they expect it to work, so a denial
//! older than the action is put to them again.
//!
//! Only the use case behind the button begins an action, and it lasts as long as that use case
//! works: it is a task-local, which [`PluginHandle::run`](super::PluginHandle::run) carries into
//! the calls of the plugin the action is for. Work left in another task, and a call of another
//! plugin, is no part of it. A call the use case no longer waits for, as when the user cancels,
//! goes on to its end and stays a part. Nothing of it is handed to the plugin.
//!
//! The launch of a game is not one: the user asked to play, not for what a plugin decides to run
//! before that, and it could ask at every launch.

use std::{
    sync::{Arc, Mutex, PoisonError},
    time::Instant,
};

use crate::features::instance::{InstanceId, PluginId};

tokio::task_local! {
    static CURRENT: UserAction;
}

#[derive(Debug, Clone)]
pub(crate) struct UserAction {
    plugin_id: PluginId,
    began_at: Instant,
    /// What the user acts on: the instance they update, or those an import has created so far.
    instances: Arc<Mutex<Vec<InstanceId>>>,
}

impl UserAction {
    /// `began_at` is when the user asked, before any wait for a lock: an answer given since is an
    /// answer to this action too.
    pub(crate) fn new(
        plugin_id: PluginId,
        began_at: Instant,
        instance_id: Option<InstanceId>,
    ) -> Self {
        Self {
            plugin_id,
            began_at,
            instances: Arc::new(Mutex::new(instance_id.into_iter().collect())),
        }
    }

    /// Runs `work` as a part of this action.
    pub(crate) async fn run<F: Future>(self, work: F) -> F::Output {
        CURRENT.scope(self, work).await
    }

    /// [`UserAction::run`] for a call into a plugin, on the thread of the call.
    pub(super) fn run_call<R>(action: Option<Self>, call: impl FnOnce() -> R) -> R {
        match action {
            Some(action) => CURRENT.sync_scope(action, call),
            None => call(),
        }
    }

    /// The action this task, or this call of a plugin, is a part of.
    pub(crate) fn current() -> Option<Self> {
        CURRENT.try_with(Clone::clone).ok()
    }

    pub(crate) fn is_for(&self, plugin_id: &PluginId) -> bool {
        self.plugin_id == *plugin_id
    }

    pub(crate) fn began_at(&self) -> Instant {
        self.began_at
    }

    pub(crate) fn add_instance(&self, instance_id: InstanceId) {
        self.instances
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(instance_id);
    }

    pub(crate) fn instances(&self) -> Vec<InstanceId> {
        self.instances
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}
