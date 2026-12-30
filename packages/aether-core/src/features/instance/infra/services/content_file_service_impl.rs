use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use async_trait::async_trait;
use tokio::task::spawn_blocking;

use crate::{
    features::{
        instance::{
            app::{ContentFileService, DISABLED_SUFFIX, LocatedContentFile, content_path_of},
            domain::{
                ContentFileFailure, ContentPath, ContentType, InstanceError, InstanceId,
                InstanceRelativePath,
            },
        },
        settings::LocationInfo,
    },
    shared::io::{
        IoError,
        infra::{create_dir_all, remove_file, rename},
    },
};

use super::instance_relative_path::resolve_instance_file_path;

/// Where `content_path` is on disk, resolved inside the instance directory (symlinks).
fn resolve_content(
    instance_id: &InstanceId,
    instance_dir: &Path,
    content_path: &ContentPath,
) -> Result<PathBuf, InstanceError> {
    resolve_instance_file_path(instance_id, instance_dir, content_path.as_relative())
}

/// Where the [`DISABLED_SUFFIX`] variant of `content_path` is on disk, resolved as
/// [`resolve_content`].
fn resolve_disabled(
    instance_id: &InstanceId,
    instance_dir: &Path,
    content_path: &ContentPath,
) -> Result<PathBuf, InstanceError> {
    resolve_instance_file_path(
        instance_id,
        instance_dir,
        &content_path.with_suffix(DISABLED_SUFFIX)?,
    )
}

/// The names of what is in a content folder and is not a directory. None for a folder the instance
/// has not made yet.
fn file_names(
    instance_id: &InstanceId,
    instance_dir: &Path,
    folder: &str,
) -> Result<Vec<String>, InstanceError> {
    let folder = InstanceRelativePath::parse(folder)?;
    let folder = resolve_instance_file_path(instance_id, instance_dir, &folder)?;
    let entries = match std::fs::read_dir(&folder) {
        Ok(entries) => entries,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(err) => return Err(InstanceError::storage(IoError::with_path(err, &folder))),
    };

    Ok(entries
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| !kind.is_dir()))
        .filter_map(|entry| entry.file_name().into_string().ok())
        .collect())
}

/// Whether `path` is there; a path that cannot be looked at is taken as not.
async fn exists(path: &std::path::Path) -> bool {
    tokio::fs::try_exists(path).await.unwrap_or(false)
}

/// Renames every file of `renames` (content path, from, to), the ones before a failure and the
/// ones after it alike: a file a game holds open fails alone, and the others still change. What
/// failed is reported together, with how many did change.
async fn rename_all(
    renames: Vec<(&ContentPath, PathBuf, PathBuf)>,
    mut failures: Vec<ContentFileFailure>,
) -> Result<(), InstanceError> {
    let mut changed = 0;
    // A path given twice is one file: its second rename would find nothing to rename.
    let mut seen = std::collections::HashSet::new();

    for (content_path, from, to) in renames {
        if !seen.insert(from.clone()) {
            continue;
        }

        match rename(from, to).await {
            Ok(()) => changed += 1,
            Err(err) => failures.push(ContentFileFailure {
                content_path: content_path.clone(),
                cause: err.into(),
            }),
        }
    }

    if failures.is_empty() {
        Ok(())
    } else {
        Err(InstanceError::ContentStateChangeFailed { changed, failures })
    }
}

pub struct FsContentFileService {
    location_info: Arc<LocationInfo>,
}

impl FsContentFileService {
    pub fn new(location_info: Arc<LocationInfo>) -> Self {
        Self { location_info }
    }

    /// The directory of `instance_id`, or `None` when it has none: then no file of it can be
    /// removed, enabled or disabled.
    async fn existing_instance_dir(&self, instance_id: &InstanceId) -> Option<PathBuf> {
        let instance_dir = self.location_info.instance_dir(instance_id);

        tokio::fs::metadata(&instance_dir)
            .await
            .is_ok_and(|metadata| metadata.is_dir())
            .then_some(instance_dir)
    }
}

#[async_trait]
impl ContentFileService for FsContentFileService {
    async fn remove_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError> {
        let Some(instance_dir) = self.existing_instance_dir(instance_id).await else {
            return Ok(());
        };

        for content_path in content_paths {
            let enabled_path = resolve_content(instance_id, &instance_dir, content_path)?;
            // A disabled file is removed the same as an enabled one.
            let file_path = if exists(&enabled_path).await {
                enabled_path
            } else {
                resolve_disabled(instance_id, &instance_dir, content_path)?
            };

            match remove_file(&file_path).await {
                Ok(()) => {}
                // Neither the file nor its disabled variant is there: nothing left to remove.
                Err(IoError::IoPathError { source, .. })
                    if source.kind() == std::io::ErrorKind::NotFound => {}
                Err(err) => return Err(InstanceError::storage(err)),
            }
        }

        Ok(())
    }

    async fn enable_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError> {
        let Some(instance_dir) = self.existing_instance_dir(instance_id).await else {
            return Ok(());
        };

        let mut renames = Vec::new();
        for content_path in content_paths {
            let enabled_path = resolve_content(instance_id, &instance_dir, content_path)?;

            if exists(&enabled_path).await {
                continue;
            }

            let disabled_path = resolve_disabled(instance_id, &instance_dir, content_path)?;

            if exists(&disabled_path).await {
                renames.push((content_path, disabled_path, enabled_path));
            }
        }

        rename_all(renames, Vec::new()).await
    }

    async fn disable_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError> {
        let Some(instance_dir) = self.existing_instance_dir(instance_id).await else {
            return Ok(());
        };

        let mut renames = Vec::new();
        let mut conflicts = Vec::new();
        let mut conflicted = std::collections::HashSet::new();
        for content_path in content_paths {
            let disabled_path = resolve_disabled(instance_id, &instance_dir, content_path)?;
            let enabled_path = resolve_content(instance_id, &instance_dir, content_path)?;

            if exists(&disabled_path).await {
                // Both copies are there: renaming would replace one with the other, and doing
                // nothing would say it is disabled when the enabled copy is still loaded.
                if exists(&enabled_path).await && conflicted.insert(disabled_path.clone()) {
                    conflicts.push(ContentFileFailure {
                        content_path: content_path.clone(),
                        cause: IoError::with_path(
                            std::io::Error::from(std::io::ErrorKind::AlreadyExists),
                            &disabled_path,
                        )
                        .into(),
                    });
                }
                continue;
            }

            if exists(&enabled_path).await {
                renames.push((content_path, enabled_path, disabled_path));
            }
        }

        rename_all(renames, conflicts).await
    }

    async fn locate_content_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Result<Option<LocatedContentFile>, InstanceError> {
        let instance_dir = self.location_info.instance_dir(instance_id);

        for disabled in [false, true] {
            let path = if disabled {
                resolve_disabled(instance_id, &instance_dir, content_path)?
            } else {
                resolve_content(instance_id, &instance_dir, content_path)?
            };

            if tokio::fs::metadata(&path)
                .await
                .is_ok_and(|metadata| metadata.is_file())
            {
                return Ok(Some(LocatedContentFile { path, disabled }));
            }
        }

        Ok(None)
    }

    async fn list_content_files(&self, instance_id: &InstanceId) -> Vec<ContentPath> {
        let instance_dir = self.location_info.instance_dir(instance_id);
        let instance_id = instance_id.clone();

        let listed = spawn_blocking(move || {
            let mut paths = BTreeSet::new();
            for folder in ContentType::iterator().map(|content_type| content_type.get_folder()) {
                match file_names(&instance_id, &instance_dir, folder) {
                    Ok(names) => paths.extend(
                        names
                            .iter()
                            .filter_map(|name| content_path_of(folder, name).ok())
                            .map(|(path, _)| path),
                    ),
                    Err(err) => {
                        tracing::warn!("Could not list \"{folder}\" of \"{instance_id}\": {err}");
                    }
                }
            }
            paths.into_iter().collect()
        });
        listed.await.unwrap_or_else(|err| {
            tracing::warn!("Could not list the content files: {err}");
            Vec::new()
        })
    }

    async fn move_content_file_out(
        &self,
        instance_id: &InstanceId,
        content_path: &str,
        destination: &Path,
    ) -> Result<bool, InstanceError> {
        let content_path = &ContentPath::parse(content_path)?;
        let Some(instance_dir) = self.existing_instance_dir(instance_id).await else {
            return Ok(false);
        };
        let path = resolve_content(instance_id, &instance_dir, content_path)?;

        // Looked at first, so that a rename failing for want of `destination` is not taken for
        // an empty path.
        match tokio::fs::symlink_metadata(&path).await {
            // Whatever the user keeps in a directory at a content path is not a content file.
            Ok(metadata) if metadata.is_dir() => {
                return Err(InstanceError::NotAContentFile {
                    instance_id: instance_id.to_string(),
                    content_path: content_path.to_string(),
                });
            }
            Ok(_) => {}
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(false),
            Err(err) => {
                return Err(InstanceError::storage(IoError::with_path(err, &path)));
            }
        }

        rename(&path, destination)
            .await
            .map(|()| true)
            .map_err(InstanceError::storage)
    }

    async fn install_content_file(
        &self,
        instance_id: &InstanceId,
        content_path: &str,
        temp_path: &Path,
    ) -> Result<(), InstanceError> {
        // The path may come from a provider's plan: it gets the same checks as a plugin's
        // `write_instance_file`, before and after the parent chain is created.
        let content_path = &ContentPath::parse(content_path)?;

        let instance_dir = self.location_info.instance_dir(instance_id);
        let absolute_content_path = resolve_content(instance_id, &instance_dir, content_path)?;

        if let Some(parent) = absolute_content_path.parent() {
            create_dir_all(parent)
                .await
                .map_err(InstanceError::storage)?;
        }

        let absolute_content_path = resolve_content(instance_id, &instance_dir, content_path)?;

        rename(temp_path, absolute_content_path)
            .await
            .map_err(InstanceError::storage)
    }
}
