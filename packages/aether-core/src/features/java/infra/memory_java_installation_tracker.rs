use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use tokio::sync::{OwnedMutexGuard, watch};

use crate::features::java::{JavaInstallationGuard, JavaInstallationTracker};

#[derive(Default)]
pub struct MemoryJavaInstallationTracker {
    locks: Mutex<HashMap<u32, Arc<tokio::sync::Mutex<()>>>>,
    changes: watch::Sender<()>,
}

/// Signals a change when dropped.
struct SignalOnDrop(watch::Sender<()>);

impl Drop for SignalOnDrop {
    fn drop(&mut self) {
        self.0.send_replace(());
    }
}

fn guard(raw_guard: OwnedMutexGuard<()>, released: SignalOnDrop) -> JavaInstallationGuard {
    released.0.send_replace(());

    JavaInstallationGuard::new(move || {
        // In this order: whoever hears of the change sees the version free.
        drop(raw_guard);
        drop(released);
    })
}

impl MemoryJavaInstallationTracker {
    fn get_or_create_lock(&self, version: u32) -> Arc<tokio::sync::Mutex<()>> {
        let mut locks = self.locks.lock().unwrap();
        locks
            .entry(version)
            .or_insert_with(|| Arc::new(tokio::sync::Mutex::new(())))
            .clone()
    }
}

#[async_trait]
impl JavaInstallationTracker for MemoryJavaInstallationTracker {
    async fn lock(&self, version: u32) -> JavaInstallationGuard {
        let version_lock = self.get_or_create_lock(version);

        // Made before the wait: a waiter can be handed the lock and dropped before it runs, which
        // frees the version with no guard to say so.
        let released = SignalOnDrop(self.changes.clone());
        let raw_guard = version_lock.lock_owned().await;

        guard(raw_guard, released)
    }

    fn try_lock(&self, version: u32) -> Option<JavaInstallationGuard> {
        let version_lock = self.get_or_create_lock(version);

        version_lock
            .try_lock_owned()
            .ok()
            .map(|raw_guard| guard(raw_guard, SignalOnDrop(self.changes.clone())))
    }

    fn get_active_installations(&self) -> HashSet<u32> {
        let locks = self.locks.lock().unwrap();
        locks
            .iter()
            .filter(|(_, async_lock)| async_lock.try_lock().is_err())
            .map(|(&version, _)| version)
            .collect()
    }

    fn watch_changes(&self) -> watch::Receiver<()> {
        self.changes.subscribe()
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use futures::poll;

    use super::*;

    fn take_change(changes: &mut watch::Receiver<()>) -> bool {
        let seen = changes.has_changed().unwrap();
        changes.mark_unchanged();
        seen
    }

    #[tokio::test]
    async fn should_signal_when_a_version_is_locked_and_let_go() {
        let tracker = MemoryJavaInstallationTracker::default();
        let mut changes = tracker.watch_changes();

        let guard = tracker.lock(21).await;
        assert!(take_change(&mut changes));
        assert_eq!(tracker.get_active_installations(), HashSet::from([21]));

        drop(guard);
        assert!(take_change(&mut changes));
        assert_eq!(tracker.get_active_installations(), HashSet::new());

        drop(tracker.try_lock(17).unwrap());
        assert!(take_change(&mut changes));
    }

    #[tokio::test]
    async fn should_signal_when_a_waiter_is_dropped_after_being_handed_the_lock() {
        let tracker = MemoryJavaInstallationTracker::default();
        let mut changes = tracker.watch_changes();
        let guard = tracker.lock(21).await;

        let mut waiter = Box::pin(tracker.lock(21));
        assert!(poll!(&mut waiter).is_pending());
        drop(guard);
        assert_eq!(tracker.get_active_installations(), HashSet::from([21]));
        take_change(&mut changes);

        drop(waiter);
        assert!(take_change(&mut changes));
        tokio::time::timeout(Duration::from_secs(5), tracker.lock(21))
            .await
            .unwrap();
    }
}
