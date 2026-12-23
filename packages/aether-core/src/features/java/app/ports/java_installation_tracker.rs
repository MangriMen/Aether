use std::collections::HashSet;

use async_trait::async_trait;
use tokio::sync::watch;

use crate::features::java::domain::JavaInstallationGuard;

#[async_trait]
pub trait JavaInstallationTracker: Send + Sync {
    async fn lock(&self, version: u32) -> JavaInstallationGuard;

    fn try_lock(&self, version: u32) -> Option<JavaInstallationGuard>;

    fn get_active_installations(&self) -> HashSet<u32>;

    /// Changes each time a version is locked or let go. It says only to read
    /// [`Self::get_active_installations`] again, so changes that come close together are one.
    fn watch_changes(&self) -> watch::Receiver<()>;
}
