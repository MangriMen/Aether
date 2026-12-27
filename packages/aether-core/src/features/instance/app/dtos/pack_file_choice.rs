use std::path::PathBuf;

use crate::features::instance::{ContentPath, app::PackCopySide};

/// A file the user can choose what to do with: a [`PackCopy`](crate::features::instance::PackCopy)
/// of it is kept that differs from what is in the instance, or it is a changed file the pack no
/// longer has.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackFileChoice {
    /// Where the file belongs in the instance, without the `.disabled` suffix.
    pub path: ContentPath,
    /// The one in the instance first, when there is one, then the copies.
    pub versions: Vec<PackFileVersion>,
    /// What deleting the file takes; `None` unless the pack no longer has it.
    pub removal: Option<PackFileRemoval>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PackFileRemoval {
    /// The deleted file takes the place of the user's copy, which is lost.
    pub drops_copy: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackFileVersion {
    pub side: PackCopySide,
    /// Whether it is the one in the instance; a copy otherwise. Both may be the user's: the
    /// pack's file was edited after it took the place of theirs.
    pub in_place: bool,
    /// Whether the other version of its side was changed later.
    pub is_older: bool,
    /// Choosing it loses another copy: the file in the instance takes the place of the one of
    /// its side.
    pub drops_copy: bool,
    /// The file itself.
    pub location: PathBuf,
}
