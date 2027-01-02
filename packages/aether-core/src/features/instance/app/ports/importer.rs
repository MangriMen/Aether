use async_trait::async_trait;

use crate::features::instance::domain::{
    ImporterCapabilityMetadata, InstanceError, InstanceId, OptionalFilesChoice, OptionalPackFiles,
};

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

    /// What of the pack at `path` the user may leave out. Empty when the importer does not tell.
    async fn list_optional_files(&self, path: &str) -> Result<OptionalPackFiles, InstanceError>;

    /// Import the instance at `path`. `optional_files` is `None` when the user was not asked.
    async fn import(
        &self,
        path: &str,
        optional_files: Option<OptionalFilesChoice>,
    ) -> ImportOutcome;
}
