use async_trait::async_trait;
use tokio_util::sync::CancellationToken;
use tracing::debug;
use uuid::Uuid;

use crate::features::events::{
    ProgressBarId, ProgressEventType, ProgressService, ProgressStage, SharedDownload,
};

#[async_trait]
pub trait ProgressServiceExt: ProgressService {
    async fn init_progress_safe(
        &self,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> Option<ProgressBarId> {
        self.init_progress(event_type, total, stage)
            .await
            .map_err(|error| debug!("Failed to send progress: {error}"))
            .ok()
    }

    /// Without a bar (it could not be started) the token never fires.
    async fn init_cancellable_progress_safe(
        &self,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> (Option<ProgressBarId>, CancellationToken) {
        match self
            .init_cancellable_progress(event_type, total, stage)
            .await
        {
            Ok((bar, token)) => (Some(bar), token),
            Err(error) => {
                debug!("Failed to send progress: {error}");
                (None, CancellationToken::new())
            }
        }
    }

    async fn close_cancellation_safe(&self, id: &ProgressBarId) {
        if let Err(e) = self.close_cancellation(id).await {
            debug!("Failed to send progress: {e}");
        }
    }

    async fn init_child_progress_safe(
        &self,
        parent_id: Uuid,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> Option<ProgressBarId> {
        self.init_child_progress(parent_id, event_type, total, stage)
            .await
            .map_err(|error| debug!("Failed to send progress: {error}"))
            .ok()
    }

    /// Starts a bar under `parent`, or on its own without one.
    async fn init_progress_under_safe(
        &self,
        parent: Option<&ProgressBarId>,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> Option<ProgressBarId> {
        match parent {
            Some(parent) => {
                self.init_child_progress_safe(parent.id, event_type, total, stage)
                    .await
            }
            None => self.init_progress_safe(event_type, total, stage).await,
        }
    }

    async fn init_shared_progress_safe(
        &self,
        download: SharedDownload,
        total: f64,
        stage: ProgressStage,
    ) -> Option<ProgressBarId> {
        self.init_shared_progress(download, total, stage)
            .await
            .map_err(|error| debug!("Failed to send progress: {error}"))
            .ok()
    }

    /// Without a bar (it could not be started) the token never fires.
    async fn init_cancellable_shared_progress_safe(
        &self,
        download: SharedDownload,
        total: f64,
        stage: ProgressStage,
    ) -> (Option<ProgressBarId>, CancellationToken) {
        match self
            .init_cancellable_shared_progress(download, total, stage)
            .await
        {
            Ok((bar, token)) => (Some(bar), token),
            Err(error) => {
                debug!("Failed to send progress: {error}");
                (None, CancellationToken::new())
            }
        }
    }

    async fn emit_progress_safe(
        &self,
        id: &ProgressBarId,
        progress: f64,
        stage: Option<ProgressStage>,
    ) {
        if let Err(e) = self.emit_progress(id, progress, stage).await {
            debug!("Failed to send progress: {e}");
        }
    }

    async fn set_progress_stage_safe(&self, id: &ProgressBarId, stage: ProgressStage) {
        if let Err(e) = self.set_progress_stage(id, stage).await {
            debug!("Failed to send progress: {e}");
        }
    }

    async fn add_progress_bytes_safe(&self, id: &ProgressBarId, bytes: u64) {
        if let Err(e) = self.add_progress_bytes(id, bytes).await {
            debug!("Failed to send progress: {e}");
        }
    }

    async fn add_progress_bytes_total_safe(&self, id: &ProgressBarId, bytes: u64) {
        if let Err(e) = self.add_progress_bytes_total(id, bytes).await {
            debug!("Failed to send progress: {e}");
        }
    }
}

impl<T: ?Sized + ProgressService> ProgressServiceExt for T {}
