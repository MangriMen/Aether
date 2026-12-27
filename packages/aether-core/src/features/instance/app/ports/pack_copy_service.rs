use std::path::{Path, PathBuf};

use async_trait::async_trait;

use crate::features::instance::domain::{ContentPath, InstanceError, InstanceId};

/// Whose version of a file a [`PackCopy`] is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum PackCopySide {
    /// The user's file, which the pack's took the place of.
    Mine,
    /// The pack's file, not put in because the user's was kept.
    Pack,
}

/// The version of a file that is not in the instance, kept so that the user can still choose it.
/// There is at most one of each side for a path.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct PackCopy {
    pub side: PackCopySide,
    /// Where the file belongs in the instance, without the `.disabled` suffix.
    pub path: ContentPath,
}

/// A [`PackCopy`] as it is kept.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KeptCopy {
    pub location: PathBuf,
    /// The state it goes into the instance in: that of the file it was kept from, or, for the
    /// pack's, of the one that was kept instead of it.
    pub disabled: bool,
}

/// The [`PackCopy`]s of an instance, kept in its metadata folder.
#[async_trait]
pub trait PackCopyService: Send + Sync {
    /// Every copy of the instance, in no particular order.
    async fn list_copies(&self, instance_id: &InstanceId) -> Result<Vec<PackCopy>, InstanceError>;

    /// The copy as it is kept. `None` — there is none.
    async fn locate_copy(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
    ) -> Result<Option<KeptCopy>, InstanceError>;

    /// Delete every copy of `side`.
    async fn remove_copies(
        &self,
        instance_id: &InstanceId,
        side: PackCopySide,
    ) -> Result<(), InstanceError>;

    /// Where the copy is to be kept, its directory created: for a file to be moved there.
    async fn prepare_place(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        disabled: bool,
    ) -> Result<PathBuf, InstanceError>;

    /// Move the file at `from` in as the copy. There is to be no copy.
    async fn store_copy(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        from: &Path,
        disabled: bool,
    ) -> Result<(), InstanceError>;

    /// Move the file at `from` back in as the copy, unless there is one: it fails then, and
    /// leaves both as they are.
    async fn restore_copy(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        from: &Path,
        disabled: bool,
    ) -> Result<(), InstanceError>;

    /// Move the copy out to `destination`, and tell whether it is of a disabled file. `None` —
    /// there is none.
    async fn take_copy_out(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        destination: &Path,
    ) -> Result<Option<bool>, InstanceError>;
}
