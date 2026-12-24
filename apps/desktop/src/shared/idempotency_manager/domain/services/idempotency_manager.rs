use std::{
    collections::{HashSet, VecDeque},
    sync::Mutex,
};

use crate::shared::{IdempotencyManagerError, RequestId, idempotency_manager::ActiveRequest};

/// How many finished ids are kept. A resend follows its original at once, so
/// this only has to outlast the commands that finish in between.
const FINISHED_LIMIT: usize = 512;

#[derive(Default)]
struct Requests {
    /// Every id that is running or recently finished.
    known: HashSet<RequestId>,
    /// The finished ones, oldest first.
    finished: VecDeque<RequestId>,
}

#[derive(Default)]
pub struct IdempotencyManager(Mutex<Requests>);

impl IdempotencyManager {
    pub fn lock_request(
        &self,
        id: RequestId,
    ) -> Result<ActiveRequest<'_>, IdempotencyManagerError> {
        if self.0.lock().unwrap().known.insert(id.clone()) {
            Ok(ActiveRequest { manager: self, id })
        } else {
            Err(IdempotencyManagerError::DuplicateRequest { id })
        }
    }

    pub(crate) fn finish(&self, id: &RequestId) {
        let Ok(mut requests) = self.0.lock() else {
            return;
        };

        requests.finished.push_back(id.clone());

        if requests.finished.len() > FINISHED_LIMIT
            && let Some(oldest) = requests.finished.pop_front()
        {
            requests.known.remove(&oldest);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_id(s: &str) -> RequestId {
        RequestId::new(s.to_string())
    }

    #[test]
    fn lock_request_duplicate_returns_error() {
        let manager = IdempotencyManager::default();
        let id = make_id("locked");
        let _first = manager.lock_request(id.clone()).unwrap();
        let result = manager.lock_request(id.clone());
        assert!(matches!(
            result,
            Err(IdempotencyManagerError::DuplicateRequest { id: ref dup }) if *dup == id
        ));
    }

    fn run(manager: &IdempotencyManager, id: &str) {
        drop(manager.lock_request(make_id(id)).unwrap());
    }

    #[test]
    fn finished_request_is_still_rejected() {
        let manager = IdempotencyManager::default();

        run(&manager, "done");

        assert!(manager.lock_request(make_id("done")).is_err());
    }

    #[test]
    fn oldest_finished_id_is_forgotten_past_the_limit() {
        let manager = IdempotencyManager::default();

        for i in 0..=FINISHED_LIMIT {
            run(&manager, &i.to_string());
        }

        assert!(manager.lock_request(make_id("1")).is_err());
        assert!(manager.lock_request(make_id("0")).is_ok());
    }

    #[test]
    fn running_request_is_never_forgotten() {
        let manager = IdempotencyManager::default();
        let _running = manager.lock_request(make_id("long")).unwrap();

        for i in 0..=FINISHED_LIMIT {
            run(&manager, &i.to_string());
        }

        assert!(manager.lock_request(make_id("long")).is_err());
    }

    #[test]
    fn multiple_independent_ids_work() {
        let manager = IdempotencyManager::default();
        let id1 = make_id("alpha");
        let id2 = make_id("beta");

        let _guard1 = manager.lock_request(id1.clone()).unwrap();
        let _guard2 = manager.lock_request(id2.clone()).unwrap();
        // Each should be locked: duplicates fail
        assert!(manager.lock_request(id1.clone()).is_err());
        assert!(manager.lock_request(id2.clone()).is_err());
    }
}
