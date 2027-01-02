use std::{
    collections::HashMap,
    sync::{Arc, Mutex, Weak},
};

use tokio::sync::OwnedMutexGuard;

use crate::{
    features::instance::InstanceId,
    shared::housekeeping::{ActivityGate, ActivityLease},
};

/// One change to an instance's content at a time.
///
/// Installing or updating content takes the instance's lock for the whole run, so two plans
/// never diff, write and roll back over each other's files; a second one waits for the first.
/// Removing, importing, and removing the instance itself take it for the whole operation and
/// wait as well, so none of them interleaves with a plan or rolls one back onto its result.
/// Enabling or disabling content waits only for a while (it is quick, and reachable from a
/// plugin), and so does unlinking a file from its source; launching takes the lock only to start
/// the game, and refuses to wait: an instance whose content is being changed is still installing.
///
/// Every lock also holds a lease of the shared [`ActivityGate`]. Pausing all of them at once
/// belongs to that gate, which the composition root hands in ([`Self::with_gate`]): while the
/// pause is held no instance can be locked, and it is only given when none is.
///
/// The lock is not reentrant: nothing that runs under it may take it again. A plugin called to
/// change the instance under the lock is lent it instead (`plugins::lending_instance_lock`).
/// Whatever else a plugin can reach must not wait for the lock for good
/// ([`Self::lent_or_within`]): the holder may itself be waiting for that plugin.
pub struct InstanceLocks {
    /// Leased by every instance lock, paused by whoever empties the caches.
    gate: Arc<ActivityGate>,
    /// Dropped once nobody holds or waits for the lock, so the map does not keep every instance
    /// ever touched.
    locks: Mutex<HashMap<InstanceId, Weak<tokio::sync::Mutex<()>>>>,
}

/// The lock of one instance, held until dropped, along with every [share](Self::share) of it.
#[must_use = "the instance is unlocked as soon as the guard is dropped"]
pub struct InstanceLockGuard(Arc<HeldLock>);

struct HeldLock {
    instance_id: InstanceId,
    _guard: OwnedMutexGuard<()>,
    _gate: ActivityLease,
}

impl InstanceLockGuard {
    fn new(instance_id: &InstanceId, guard: OwnedMutexGuard<()>, gate: ActivityLease) -> Self {
        Self(Arc::new(HeldLock {
            instance_id: instance_id.clone(),
            _guard: guard,
            _gate: gate,
        }))
    }

    /// The instance that is locked.
    pub fn instance_id(&self) -> &InstanceId {
        &self.0.instance_id
    }

    /// The same lock for work that may outlive this guard: a call into a plugin runs to its end
    /// even when the caller is dropped, and the instance stays locked until then.
    pub(crate) fn share(&self) -> Self {
        Self(Arc::clone(&self.0))
    }
}

/// Why [`InstanceLocks::try_lock`] did not hand out the lock.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LockRefused {
    /// The shared [`ActivityGate`] is paused (the caches are being cleared).
    Paused,
    /// Another holder has the instance's lock.
    Held,
}

impl Default for InstanceLocks {
    fn default() -> Self {
        Self::new()
    }
}

impl InstanceLocks {
    /// With a gate of its own, shared with nobody.
    pub fn new() -> Self {
        Self::with_gate(Arc::new(ActivityGate::new()))
    }

    pub fn with_gate(gate: Arc<ActivityGate>) -> Self {
        Self {
            gate,
            locks: Mutex::default(),
        }
    }

    /// Wait for the instance's lock.
    pub async fn lock(&self, instance_id: &InstanceId) -> InstanceLockGuard {
        let gate = self.gate.lease().await;
        let guard = self.lock_of(instance_id).lock_owned().await;
        InstanceLockGuard::new(instance_id, guard, gate)
    }

    /// Wait for the instance's lock for at most `wait`: `None` if another still holds it then.
    pub async fn lock_within(
        &self,
        instance_id: &InstanceId,
        wait: std::time::Duration,
    ) -> Option<InstanceLockGuard> {
        tokio::time::timeout(wait, self.lock(instance_id))
            .await
            .ok()
    }

    /// `lent`, when it is this instance's lock; otherwise as [`Self::lock_within`]. For what a
    /// plugin can reach.
    pub(crate) async fn lent_or_within(
        &self,
        lent: Option<InstanceLockGuard>,
        instance_id: &InstanceId,
        wait: std::time::Duration,
    ) -> Option<InstanceLockGuard> {
        match lent.filter(|lock| lock.instance_id() == instance_id) {
            Some(lock) => Some(lock),
            None => self.lock_within(instance_id, wait).await,
        }
    }

    /// The instance's lock, or why it is not available right now.
    pub fn try_lock(&self, instance_id: &InstanceId) -> Result<InstanceLockGuard, LockRefused> {
        let gate = self.gate.try_lease().ok_or(LockRefused::Paused)?;
        let guard = self
            .lock_of(instance_id)
            .try_lock_owned()
            .map_err(|_| LockRefused::Held)?;
        Ok(InstanceLockGuard::new(instance_id, guard, gate))
    }

    fn lock_of(&self, instance_id: &InstanceId) -> Arc<tokio::sync::Mutex<()>> {
        // Poisoning cannot leave the map inconsistent: every change to it is one call.
        let mut locks = self
            .locks
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        locks.retain(|_, lock| lock.strong_count() > 0);

        if let Some(lock) = locks.get(instance_id).and_then(Weak::upgrade) {
            return lock;
        }
        let lock = Arc::new(tokio::sync::Mutex::new(()));
        locks.insert(instance_id.clone(), Arc::downgrade(&lock));
        lock
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn id(id: &str) -> InstanceId {
        InstanceId::try_from(id).unwrap()
    }

    #[tokio::test]
    async fn should_refuse_a_pause_when_an_instance_is_locked() {
        let gate = Arc::new(ActivityGate::new());
        let locks = InstanceLocks::with_gate(gate.clone());
        let guard = locks.lock(&id("a")).await;

        assert!(gate.try_pause().is_none());

        drop(guard);
        assert!(gate.try_pause().is_some());
    }

    #[tokio::test]
    async fn should_tell_a_held_instance_from_a_pause() {
        let locks = InstanceLocks::new();
        let _held = locks.lock(&id("a")).await;

        assert_eq!(locks.try_lock(&id("a")).err(), Some(LockRefused::Held));
    }

    #[tokio::test]
    async fn should_stay_locked_when_a_share_outlives_the_guard() {
        let locks = InstanceLocks::new();
        let guard = locks.lock(&id("a")).await;
        let share = guard.share();

        drop(guard);
        assert_eq!(locks.try_lock(&id("a")).err(), Some(LockRefused::Held));

        drop(share);
        assert!(locks.try_lock(&id("a")).is_ok());
    }

    #[tokio::test]
    async fn should_wait_for_the_lock_when_the_lent_one_is_of_another_instance() {
        let wait = std::time::Duration::from_millis(20);
        let locks = InstanceLocks::new();
        let a = locks.lock(&id("a")).await;
        let b = locks.lock(&id("b")).await;

        assert!(
            locks
                .lent_or_within(Some(a.share()), &id("a"), wait)
                .await
                .is_some()
        );
        assert!(
            locks
                .lent_or_within(Some(b.share()), &id("a"), wait)
                .await
                .is_none()
        );
    }

    #[tokio::test]
    async fn should_refuse_to_lock_when_paused() {
        let gate = Arc::new(ActivityGate::new());
        let locks = InstanceLocks::with_gate(gate.clone());
        let pause = gate.try_pause().unwrap();

        assert_eq!(locks.try_lock(&id("a")).err(), Some(LockRefused::Paused));
        assert!(
            locks
                .lock_within(&id("a"), std::time::Duration::from_millis(20))
                .await
                .is_none()
        );

        drop(pause);
        assert!(locks.try_lock(&id("a")).is_ok());
    }
}
