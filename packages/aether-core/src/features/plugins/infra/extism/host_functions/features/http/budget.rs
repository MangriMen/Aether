//! How many bytes of responses one host function call may hand to the plugin.

use std::sync::atomic::{AtomicUsize, Ordering};

use super::PluginHttpError;

/// The bytes the responses of one call may take together.
pub(super) struct ByteBudget {
    limit: usize,
    left: AtomicUsize,
}

impl ByteBudget {
    pub(super) fn new(limit: usize) -> Self {
        Self {
            limit,
            left: AtomicUsize::new(limit),
        }
    }

    /// The part of one response, empty so far.
    pub(super) fn share(&self) -> ByteShare<'_> {
        ByteShare {
            budget: self,
            taken: 0,
        }
    }
}

/// What one response has taken of a [`ByteBudget`]. Given back when dropped, unless the response
/// is kept: one that failed leaves its room to the others.
pub(super) struct ByteShare<'a> {
    budget: &'a ByteBudget,
    taken: usize,
}

impl ByteShare<'_> {
    pub(super) fn take(&mut self, bytes: usize) -> Result<(), PluginHttpError> {
        self.budget
            .left
            .try_update(Ordering::Relaxed, Ordering::Relaxed, |left| {
                left.checked_sub(bytes)
            })
            .map_err(|_| self.exceeded())?;
        self.taken += bytes;

        Ok(())
    }

    /// Fails when `bytes` more would not fit, taking nothing.
    pub(super) fn expect(&self, bytes: u64) -> Result<(), PluginHttpError> {
        if bytes > self.budget.left.load(Ordering::Relaxed) as u64 {
            return Err(self.exceeded());
        }

        Ok(())
    }

    pub(super) fn keep(mut self) {
        self.taken = 0;
    }

    fn exceeded(&self) -> PluginHttpError {
        PluginHttpError::ResponseTooLarge {
            limit: self.budget.limit,
        }
    }
}

impl Drop for ByteShare<'_> {
    fn drop(&mut self) {
        self.budget.left.fetch_add(self.taken, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn should_leave_its_room_to_the_others_when_a_response_is_not_kept() {
        let budget = ByteBudget::new(10);

        let mut kept = budget.share();
        kept.take(4).unwrap();
        kept.keep();
        let mut failed = budget.share();
        failed.take(6).unwrap();
        assert!(matches!(
            failed.take(1),
            Err(PluginHttpError::ResponseTooLarge { limit: 10 })
        ));
        drop(failed);

        let mut next = budget.share();
        assert!(next.expect(7).is_err(), "what was kept stays taken");
        next.take(6).unwrap();
    }
}
