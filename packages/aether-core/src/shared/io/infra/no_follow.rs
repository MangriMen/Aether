//! Opening what lies under a trusted folder without following a link on the way.
//!
//! Every component is opened from a handle on the one before it, so one swapped for a symlink (a
//! junction on Windows) at any time fails the open instead of leading elsewhere.

use std::{
    ffi::OsStr,
    fs::File,
    io,
    path::{Component, Path},
};

use cap_fs_ext::{DirExt, FollowSymlinks, OpenOptionsFollowExt, OpenOptionsSyncExt};
use cap_std::{
    ambient_authority,
    fs::{Dir, FileType},
};

/// Why a path could not be opened without following a link.
#[derive(Debug, thiserror::Error)]
pub(crate) enum NoFollowError {
    #[error("a link is on the path")]
    Link,
    #[error("not a regular file")]
    NotRegularFile,
    #[error(transparent)]
    Io(#[from] io::Error),
}

impl From<NoFollowError> for io::Error {
    fn from(err: NoFollowError) -> Self {
        match err {
            NoFollowError::Io(err) => err,
            NoFollowError::Link | NoFollowError::NotRegularFile => {
                io::Error::new(io::ErrorKind::InvalidInput, err)
            }
        }
    }
}

/// The folder to start from, opened by its path: the core trusts it, links and all.
pub(crate) fn open_trusted_dir(path: &Path) -> io::Result<Dir> {
    Dir::open_ambient_dir(path, ambient_authority())
}

/// Open the directory at `path` under `root`; `root` itself for an empty path.
pub(crate) fn open_dir_nofollow_in(root: Dir, path: &Path) -> Result<Dir, NoFollowError> {
    let names = plain_components(path)?;

    Ok(open_dirs(&root, &names)?.unwrap_or(root))
}

/// Open the regular file at `path` under `root` for reading.
pub(crate) fn open_file_nofollow_in(root: &Dir, path: &Path) -> Result<File, NoFollowError> {
    let names = plain_components(path)?;
    let (name, parents) = names
        .split_last()
        .ok_or_else(|| invalid_input("not a file path"))?;

    let parent = open_dirs(root, parents)?;
    let parent = parent.as_ref().unwrap_or(root);

    let mut options = cap_std::fs::OpenOptions::new();
    // Non-blocking: opening a named pipe nobody writes to would hang on Unix.
    options.read(true).follow(FollowSymlinks::No).nonblock(true);
    let file =
        parent
            .open_with(name, &options)
            .map_err(|err| match file_type_of(parent, name) {
                Some(file_type) if file_type.is_symlink() => NoFollowError::Link,
                Some(file_type) if !file_type.is_file() => NoFollowError::NotRegularFile,
                _ => NoFollowError::Io(err),
            })?;
    if !file.metadata()?.is_file() {
        return Err(NoFollowError::NotRegularFile);
    }

    Ok(file.into_std())
}

/// The directory at `names` under `root`; `None` for no names, `root` itself.
fn open_dirs(root: &Dir, names: &[&OsStr]) -> Result<Option<Dir>, NoFollowError> {
    let mut opened: Option<Dir> = None;
    for name in names {
        let parent = opened.as_ref().unwrap_or(root);
        let next =
            parent
                .open_dir_nofollow(name)
                .map_err(|err| match file_type_of(parent, name) {
                    Some(file_type) if file_type.is_symlink() => NoFollowError::Link,
                    // Nothing can be under a file. The OS names this differently on each platform.
                    Some(file_type) if !file_type.is_dir() => {
                        io::Error::from(io::ErrorKind::NotFound).into()
                    }
                    _ => NoFollowError::Io(err),
                })?;
        opened = Some(next);
    }

    Ok(opened)
}

/// What `name` is, itself and not what it leads to: tells why it could not be opened, as the OS
/// errors for that differ by platform.
fn file_type_of(parent: &Dir, name: &OsStr) -> Option<FileType> {
    Some(parent.symlink_metadata(name).ok()?.file_type())
}

/// The names `path` is made of, refused unless each is a plain name.
fn plain_components(path: &Path) -> io::Result<Vec<&OsStr>> {
    path.components()
        .map(|component| match component {
            Component::Normal(name) => Ok(name),
            _ => Err(invalid_input("not a plain relative path")),
        })
        .collect()
}

fn invalid_input(reason: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, reason.to_owned())
}

#[cfg(test)]
mod tests {
    use std::io::Read;

    use tempfile::TempDir;

    use super::*;
    use crate::test_support::{link_dir, link_file};

    /// `root/dir/file.txt`, and `secret/file.txt` beside the root.
    fn setup() -> (TempDir, Dir) {
        let temp = TempDir::new().unwrap();
        for (dir, text) in [("root/dir", "data"), ("secret", "secret")] {
            std::fs::create_dir_all(temp.path().join(dir)).unwrap();
            std::fs::write(temp.path().join(dir).join("file.txt"), text).unwrap();
        }
        let root = open_trusted_dir(&temp.path().join("root")).unwrap();
        (temp, root)
    }

    fn open(root: &Dir, path: &str) -> Result<File, NoFollowError> {
        open_file_nofollow_in(root, Path::new(path))
    }

    #[test]
    fn should_open_the_file_when_no_link_is_on_the_path() {
        let (_temp, root) = setup();

        let mut text = String::new();
        open(&root, "dir/file.txt")
            .unwrap()
            .read_to_string(&mut text)
            .unwrap();

        assert_eq!(text, "data");
    }

    #[test]
    fn should_tell_a_link_when_a_directory_on_the_path_is_one() {
        let (temp, root) = setup();
        link_dir(&temp.path().join("secret"), &temp.path().join("root/out"));
        // Relative: cap-std refuses an absolute target even where it follows links.
        link_dir(Path::new("dir"), &temp.path().join("root/in"));

        for path in ["out/file.txt", "in/file.txt"] {
            let err = open(&root, path).unwrap_err();
            assert!(matches!(err, NoFollowError::Link), "{path}: {err:?}");
        }
    }

    #[test]
    fn should_tell_a_link_when_the_file_is_one() {
        let (temp, root) = setup();
        // Relative: cap-std refuses an absolute target even where it follows links.
        link_file(
            &Path::new("dir").join("file.txt"),
            &temp.path().join("root/link.txt"),
        );

        let err = open(&root, "link.txt").unwrap_err();

        assert!(matches!(err, NoFollowError::Link), "{err:?}");
    }

    #[test]
    fn should_tell_not_a_regular_file_when_the_path_is_a_directory() {
        let (_temp, root) = setup();

        let err = open(&root, "dir").unwrap_err();

        assert!(matches!(err, NoFollowError::NotRegularFile), "{err:?}");
    }

    #[test]
    fn should_tell_not_found_when_nothing_is_at_the_path() {
        let (_temp, root) = setup();

        for path in ["dir/none.txt", "none/file.txt", "dir/file.txt/under"] {
            let err = open(&root, path).unwrap_err();
            assert!(
                matches!(&err, NoFollowError::Io(err) if err.kind() == io::ErrorKind::NotFound),
                "{path}: {err:?}"
            );
        }
    }

    #[test]
    fn should_refuse_the_path_when_it_is_not_plain_names() {
        let (_temp, root) = setup();

        for path in ["", "../secret/file.txt", "dir/../../secret/file.txt"] {
            let err = open(&root, path).unwrap_err();
            assert!(
                matches!(&err, NoFollowError::Io(err) if err.kind() == io::ErrorKind::InvalidInput),
                "{path}: {err:?}"
            );
        }
    }

    /// Opened the usual way, a pipe nobody writes to would block the thread for good.
    #[cfg(unix)]
    #[test]
    fn should_tell_not_a_regular_file_when_the_path_is_a_named_pipe() {
        let (temp, root) = setup();
        let made = std::process::Command::new("mkfifo")
            .arg(temp.path().join("root/pipe"))
            .status()
            .unwrap();
        assert!(made.success());

        let err = open(&root, "pipe").unwrap_err();

        assert!(matches!(err, NoFollowError::NotRegularFile), "{err:?}");
    }
}
