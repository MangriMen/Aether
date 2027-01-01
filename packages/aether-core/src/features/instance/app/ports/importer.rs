use async_trait::async_trait;

use crate::features::instance::domain::{ImporterCapabilityMetadata, InstanceError, InstanceId};

/// How an import went.
#[derive(Debug)]
pub struct ImportOutcome {
    /// The instances created for a pack along the way, also by an import that failed. They are
    /// still `PackInstalling`: the caller settles them.
    pub pack_instances: Vec<InstanceId>,
    pub result: Result<(), InstanceError>,
}

#[async_trait]
pub trait Importer: Send + Sync {
    fn metadata(&self) -> &ImporterCapabilityMetadata;

    /// Import the instance at `path`.
    async fn import(&self, path: &str) -> ImportOutcome;
}
