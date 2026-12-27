use std::collections::HashMap;

use async_trait::async_trait;

use crate::{
    features::instance::domain::{InstanceError, InstanceId},
    shared::hash::FileHash,
};

/// What the pack of an instance is known to have put at one path.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct KnownPackFile {
    /// The file of the last pack that went in whole; `None` when no such pack was remembered.
    pub delivered: Option<FileHash>,
    /// The files of deliveries that did not finish: any of them may be in the instance.
    pub pending: Vec<FileHash>,
    /// Whether the last pack that went in no longer had the file, which the user had changed.
    pub dropped: bool,
}

impl KnownPackFile {
    /// Whether a file with this hash is the pack's, untouched by the user.
    pub fn holds(&self, sha1: &FileHash) -> bool {
        self.delivered.as_ref() == Some(sha1) || self.pending.contains(sha1)
    }
}

/// A file a pack is about to put into an instance.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackFileDelivery {
    /// The path as the file system compares it, without the `.disabled` suffix.
    pub path_key: String,
    pub sha1: FileHash,
    /// What the pack is known to have delivered here from elsewhere, when this storage has
    /// nothing on the path yet: remembered along with the delivery.
    pub base: Option<FileHash>,
}

/// What became of the files a delivery no longer has.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DroppedPackFiles {
    /// The paths nothing is left of to remember.
    pub forget: Vec<String>,
    /// The paths where a file the user changed stays, with what was delivered there.
    pub keep: Vec<(String, FileHash)>,
    /// The paths remembered as dropped which the pack has again, delivered or not.
    pub returned: Vec<String>,
}

/// Remembers the files a pack delivered, to tell the ones the user edited since.
#[async_trait]
pub trait DeliveredFileStorage: Send + Sync {
    /// Every path the pack of the instance delivered to and is still remembered at, also those it
    /// no longer has: a later version may bring the file back.
    async fn known_files(
        &self,
        instance_id: &InstanceId,
    ) -> Result<HashMap<String, KnownPackFile>, InstanceError>;

    /// Remember the files of a delivery before the first one is written, all or none: if it is
    /// cut short, its files are known as the pack's.
    async fn begin_delivery(
        &self,
        instance_id: &InstanceId,
        files: &[PackFileDelivery],
    ) -> Result<(), InstanceError>;

    /// Forget that `files` were on their way: their delivery was undone, or nobody goes on with
    /// it. What a delivery that went in whole put at their paths stays remembered.
    async fn forget_pending(
        &self,
        instance_id: &InstanceId,
        files: &[PackFileDelivery],
    ) -> Result<(), InstanceError>;

    /// The delivery went in whole: its files are what the pack delivered, and nothing else is
    /// remembered at their paths. Of two files at one path the later one counts. What
    /// `dropped` tells of the paths the delivery no longer has is taken along, all or none.
    async fn finish_delivery(
        &self,
        instance_id: &InstanceId,
        files: &[PackFileDelivery],
        dropped: &DroppedPackFiles,
    ) -> Result<(), InstanceError>;

    /// No longer remember the file at `path_key` as dropped, though what was delivered there
    /// still is: the user deleted it, and another file there later is not the one.
    async fn unmark_dropped(
        &self,
        instance_id: &InstanceId,
        path_key: &str,
    ) -> Result<(), InstanceError>;

    /// Forget all of the instance: its files were changed by someone who does not tell which.
    async fn forget_delivered(&self, instance_id: &InstanceId) -> Result<(), InstanceError>;
}
