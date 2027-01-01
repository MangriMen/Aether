use std::sync::Arc;

use crate::features::{
    events::{
        CancellableBar, ProgressEventType, ProgressService, ProgressServiceExt, ProgressStage,
    },
    instance::{Instance, InstanceError, app::CallOff, app::RegisteredInstall},
};

/// The bar of one search: a step per file, and one for asking the provider and recording what it
/// told. The user calls the search off from it, until [`commit`](Self::commit).
pub(super) struct SearchProgress {
    service: Arc<dyn ProgressService>,
    bar: CancellableBar,
    pub(super) call_off: CallOff,
}

impl SearchProgress {
    /// Start the bar and show it: a new bar is not shown until its first event, and could not be
    /// called off.
    pub(super) async fn start(
        service: Arc<dyn ProgressService>,
        instance: &Instance,
        file_count: usize,
        registered: &RegisteredInstall,
    ) -> Self {
        let file_count = u32::try_from(file_count).unwrap_or(u32::MAX);
        // Not `Preparing`, which counts nothing: the files are checked one by one.
        let stage = ProgressStage::Verifying;
        let (bar, cancel) = service
            .init_cancellable_progress_safe(
                ProgressEventType::ContentIdentification {
                    instance_id: instance.id().clone(),
                    instance_name: instance.name().to_string(),
                    file_count,
                },
                f64::from(file_count) + 1.0,
                stage,
            )
            .await;

        let progress = Self {
            service,
            bar: CancellableBar::new(bar),
            call_off: CallOff::new(cancel, Some(registered)),
        };
        progress.set_stage(stage).await;
        progress
    }

    pub(super) async fn set_stage(&self, stage: ProgressStage) {
        if let Some(bar) = self.bar.bar() {
            self.service.set_progress_stage_safe(bar, stage).await;
        }
    }

    pub(super) async fn step(&self) {
        if let Some(bar) = self.bar.bar() {
            self.service.emit_progress_safe(bar, 1.0, None).await;
        }
    }

    /// Pass the point of no return, before anything is recorded. A call that came first ends the
    /// search as cancelled.
    pub(super) async fn commit(&self) -> Result<(), InstanceError> {
        if let Some(bar) = self.bar.bar() {
            self.service.close_cancellation_safe(bar).await;
        }
        if self.call_off.is_called_off() {
            return Err(InstanceError::Cancelled);
        }
        Ok(())
    }

    pub(super) async fn end<T>(self, result: &Result<T, InstanceError>) {
        match result {
            Ok(_) => {
                self.step().await;
                self.bar.done();
            }
            Err(InstanceError::Cancelled) => self.bar.cancel().await,
            Err(err) => self.bar.fail(err.clone()).await,
        }
    }
}
