//! The instance lock the core lends a plugin for one call.
//!
//! The core updates an instance and tells of its launch under the instance's lock, and the plugin
//! it calls meanwhile may change the instance's content through a host function, which takes the
//! same lock. Waiting for it would be waiting for the plugin's own caller, so the call is lent
//! the lock.
//!
//! A host function runs on the thread of the call it serves (`PluginHandle::run`), so what is lent
//! is a thread-local: another call, of the same plugin too, runs on another thread or after this
//! one. It names the plugin it is lent to, and nothing of it is handed to the plugin.
//!
//! Lent only to calls that may change the instance's files: an update and the events of a launch.
//! A call that asks a content provider for an install plan is not one: the plan is made of the
//! files as they are.

use std::cell::RefCell;

use crate::features::instance::{InstanceId, InstanceLockGuard, PluginId};

thread_local! {
    static LENT: RefCell<Option<Lent>> = const { RefCell::new(None) };
}

struct Lent {
    plugin_id: PluginId,
    lock: InstanceLockGuard,
}

/// Run `f`, a call into `plugin_id`, with `lock` lent to it. To be called inside
/// `PluginHandle::run`, with a [share](InstanceLockGuard::share): the instance then stays locked
/// until the call is over, whatever becomes of the caller.
pub(crate) fn lending_instance_lock<R>(
    plugin_id: &PluginId,
    lock: InstanceLockGuard,
    f: impl FnOnce() -> R,
) -> R {
    let _scope = LendingScope(LENT.replace(Some(Lent {
        plugin_id: plugin_id.clone(),
        lock,
    })));
    f()
}

/// The lock of `instance_id`, when the call of `plugin_id` this thread is inside of was lent it.
pub(crate) fn lent_instance_lock(
    plugin_id: &PluginId,
    instance_id: &InstanceId,
) -> Option<InstanceLockGuard> {
    LENT.with_borrow(|lent| {
        lent.as_ref()
            .filter(|lent| &lent.plugin_id == plugin_id && lent.lock.instance_id() == instance_id)
            .map(|lent| lent.lock.share())
    })
}

/// Takes the lock back, even when the call panics: the blocking-pool thread goes on to run other
/// calls.
struct LendingScope(Option<Lent>);

impl Drop for LendingScope {
    fn drop(&mut self) {
        LENT.set(self.0.take());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::instance::InstanceLocks;

    fn packwiz() -> PluginId {
        PluginId::from_static("packwiz")
    }

    fn id(id: &str) -> InstanceId {
        InstanceId::try_from(id).unwrap()
    }

    #[test]
    fn should_lend_the_lock_only_to_the_called_plugin_for_the_locked_instance() {
        let locks = InstanceLocks::new();
        let lock = locks.try_lock(&id("a")).unwrap();

        lending_instance_lock(&packwiz(), lock, || {
            assert!(lent_instance_lock(&packwiz(), &id("a")).is_some());
            assert!(lent_instance_lock(&packwiz(), &id("b")).is_none());
            assert!(lent_instance_lock(&PluginId::from_static("other"), &id("a")).is_none());
            // Another call, also of this very plugin.
            let elsewhere =
                std::thread::spawn(|| lent_instance_lock(&packwiz(), &id("a")).is_some());
            assert!(!elsewhere.join().unwrap());
        });

        assert!(lent_instance_lock(&packwiz(), &id("a")).is_none());
        assert!(locks.try_lock(&id("a")).is_ok());
    }

    #[test]
    fn should_take_the_lock_back_when_the_call_panics() {
        let locks = InstanceLocks::new();
        let lock = locks.try_lock(&id("a")).unwrap();

        let panicked = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            lending_instance_lock(&packwiz(), lock, || panic!("plugin call"));
        }));

        assert!(panicked.is_err());
        assert!(lent_instance_lock(&packwiz(), &id("a")).is_none());
        assert!(locks.try_lock(&id("a")).is_ok());
    }
}
