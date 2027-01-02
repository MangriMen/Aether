use std::path::PathBuf;

use async_trait::async_trait;

use crate::features::instance::domain::{InstanceError, InstanceId, InstanceRelativePath};

#[async_trait]
pub trait InstanceFileService: Send + Sync {
    /// Create the instance directory for the given instance id.
    /// The directory path is derived from `LocationInfo`.
    async fn create_instance_dir(&self, instance_id: &InstanceId) -> Result<(), InstanceError>;

    /// Atomically create a unique instance directory inside the instances root.
    ///
    /// `base_id` is the id the instance is named after; when its directory is taken, the
    /// service appends `-N` and returns the id it actually created. The id is parsed before
    /// the directory exists, so a name that cannot be one leaves nothing behind.
    async fn create_unique_instance_dir(
        &self,
        base_id: &InstanceId,
    ) -> Result<(InstanceId, PathBuf), InstanceError>;

    /// Remove the instance directory for the given instance id.
    async fn remove_instance_dir(&self, instance_id: &InstanceId) -> Result<(), InstanceError>;

    /// Write `bytes` to `relative_path` inside the instance directory, replacing whatever was
    /// there and creating the parent directories as needed.
    ///
    /// The single write path for plugins into an instance, so every write is resolved and
    /// bounded in one place. `relative_path` is already checked by [`InstanceRelativePath::parse`]
    /// (no absolute path, no `..` segment); what could still leave the instance root (a
    /// symlink pointing outside) is refused, as is a payload over the size limit.
    async fn write_instance_file(
        &self,
        instance_id: &InstanceId,
        relative_path: &InstanceRelativePath,
        bytes: &[u8],
    ) -> Result<(), InstanceError>;

    /// Read `relative_path` from inside the instance directory.
    ///
    /// Path rules of [`InstanceFileService::write_instance_file`], and stricter on links: one
    /// anywhere on the path below the instance directory is refused, wherever it leads, so the
    /// bytes are those of the file the path names. Which files a plugin may name is for the
    /// caller to check. A file over `max_bytes`, or over the limit for writing, is refused
    /// without being read whole.
    async fn read_instance_file(
        &self,
        instance_id: &InstanceId,
        relative_path: &InstanceRelativePath,
        max_bytes: u64,
    ) -> Result<Vec<u8>, InstanceError>;
}
