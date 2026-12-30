use std::path::{Path, PathBuf};

use async_trait::async_trait;

use crate::{
    features::instance::domain::{
        ContentPath, ContentType, InstanceError, InstanceId, InvalidRelativePath,
    },
    shared::safe_path::PathRejection,
};

/// The suffix a disabled content file carries on disk: `mods/a.jar` is kept as
/// `mods/a.jar.disabled`, its content path staying `mods/a.jar`.
pub(crate) const DISABLED_SUFFIX: &str = ".disabled";

/// `path` without the suffix of a disabled file: a pack may ship one disabled, and the user turns
/// it on by dropping the suffix. A file that is named by the suffix alone is not a disabled one.
pub(crate) fn enabled_path(path: &ContentPath) -> ContentPath {
    path.as_str()
        .strip_suffix(DISABLED_SUFFIX)
        .and_then(|enabled| ContentPath::parse(enabled).ok())
        .unwrap_or_else(|| path.clone())
}

/// The content path of `name` right in the content folder `folder`.
///
/// An error for a name that can never be in a content path (a trailing dot or space, a `:` where
/// the platform refuses it, a `\` that parsing would turn into a separator): such a file cannot
/// be tracked or changed.
pub(crate) fn path_in_folder(folder: &str, name: &str) -> Result<ContentPath, InvalidRelativePath> {
    let spelled = format!("{folder}/{name}");
    let path = ContentPath::parse(&spelled)?;
    if path.as_str() == spelled {
        Ok(path)
    } else {
        Err(InvalidRelativePath {
            path: spelled,
            reason: PathRejection::NotSingleSegment,
        })
    }
}

/// The content path of the file called `file_name` on disk in the content folder `folder`, as
/// [`path_in_folder`], and whether the file is disabled.
pub(crate) fn content_path_of(
    folder: &str,
    file_name: &str,
) -> Result<(ContentPath, bool), InvalidRelativePath> {
    // Only one suffix: `a.jar.disabled.disabled` is the disabled `a.jar.disabled`.
    let (name, disabled) = match file_name.strip_suffix(DISABLED_SUFFIX) {
        Some(enabled) => (enabled, true),
        None => (file_name, false),
    };
    Ok((path_in_folder(folder, name)?, disabled))
}

/// Where the file of `path` is on disk: at it, or at its `.disabled` variant.
pub(crate) fn install_path(path: &ContentPath, disabled: bool) -> String {
    if disabled {
        format!("{path}{DISABLED_SUFFIX}")
    } else {
        path.to_string()
    }
}

/// A content file as it is on disk.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LocatedContentFile {
    /// The file itself: the content path, or its [`DISABLED_SUFFIX`] variant.
    pub path: PathBuf,
    pub disabled: bool,
}

#[async_trait]
pub trait ContentFileService: Send + Sync {
    /// Removes content files from disk for the given instance.
    /// Also handles `.disabled` variants.
    ///
    /// A file that is already gone counts as removed. The first file that cannot be removed
    /// stops the call with an error: the files before it are gone, it and those after it are
    /// not, so a caller dropping records removes one path at a time.
    ///
    /// Here and in [`Self::enable_content_files`] and [`Self::disable_content_files`], every
    /// path is already a [`ContentPath`], so nothing is left to check before a file is touched, and each
    /// file must resolve inside the instance directory, as in [`Self::locate_content_file`].
    async fn remove_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError>;

    /// Renames `.disabled` → original for the given content paths.
    ///
    /// Here and in [`Self::disable_content_files`], a file that cannot be renamed does not stop
    /// the others: the call goes on and ends with [`InstanceError::ContentStateChangeFailed`],
    /// which counts the files that did change and names those that did not. Every path is
    /// resolved before the first rename, so a path outside the instance fails the call with
    /// nothing changed.
    async fn enable_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError>;

    /// Renames original → `.disabled` for the given content paths.
    async fn disable_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError>;

    /// Where the file of `content_path` is on disk: under that path, or disabled under its
    /// [`DISABLED_SUFFIX`] variant. The enabled file wins when both exist, as in
    /// [`Self::remove_content_files`]. `None` — neither is a file.
    ///
    /// The file must resolve inside the instance directory (no symlink out of it).
    async fn locate_content_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Result<Option<LocatedContentFile>, InstanceError>;

    /// The content paths of the files right in the folder of `content_type` (`mods/x.jar`, not
    /// deeper), recorded or not, sorted: of a disabled file the path it is enabled under. Whether
    /// one is a file to read is for [`Self::locate_content_file`] to tell: it may be a link.
    ///
    /// None for a folder the instance has not made yet; one that leads out of it is an error.
    async fn list_content_files(
        &self,
        instance_id: &InstanceId,
        content_type: ContentType,
    ) -> Result<Vec<ContentPath>, InstanceError>;

    /// Moves the file at exactly `content_path` (no [`DISABLED_SUFFIX`] variant is looked for)
    /// out of the instance to `destination`, so that [`Self::install_content_file`] can put it
    /// back. `false` — nothing is there; a directory there is an error.
    ///
    /// `content_path` is checked as a [`ContentPath`].
    async fn move_content_file_out(
        &self,
        instance_id: &InstanceId,
        content_path: &str,
        destination: &Path,
    ) -> Result<bool, InstanceError>;

    /// Creates parent directories and moves a temp file to the final
    /// content path inside the instance directory.
    ///
    /// `content_path` is checked as a [`ContentPath`] and must resolve inside
    /// the instance directory on disk too (no symlink out of it); otherwise nothing is moved.
    async fn install_content_file(
        &self,
        instance_id: &InstanceId,
        content_path: &str,
        temp_path: &Path,
    ) -> Result<(), InstanceError>;
}
