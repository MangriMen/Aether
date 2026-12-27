use std::path::PathBuf;

use crate::features::instance::{ContentPath, app::PackCopySide};

/// A file the user can choose the version of: a [`PackCopy`](crate::features::instance::PackCopy)
/// of it is kept that differs from what is in the instance.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackFileChoice {
    /// Where the file belongs in the instance, without the `.disabled` suffix.
    pub path: ContentPath,
    /// The one in the instance first, when there is one, then the copies.
    pub versions: Vec<PackFileVersion>,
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
