use std::{
    fs::Metadata,
    io::ErrorKind,
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;

use crate::{
    features::{
        instance::{
            app::{PackCopy, PackCopyService, PackCopySide},
            domain::{
                ContentPath, INSTANCE_METADATA_FOLDER_NAME, InstanceError, InstanceId,
                InstanceRelativePath,
            },
        },
        settings::LocationInfo,
    },
    shared::io::{
        IoError,
        infra::{create_dir_all, rename},
    },
};

use super::instance_relative_path::resolve_instance_file_path;

/// The folder of the copies in the metadata folder of an instance, with one per side in it.
const PACK_COPIES_FOLDER_NAME: &str = "pack-copies";

const SIDES: [PackCopySide; 2] = [PackCopySide::Mine, PackCopySide::Pack];

fn side_folder_name(side: PackCopySide) -> &'static str {
    match side {
        PackCopySide::Mine => "mine",
        PackCopySide::Pack => "pack",
    }
}

/// Keeps each copy at its own path under `.metadata/pack-copies/<side>/`, so that the user finds
/// it by hand too.
pub struct FsPackCopyService {
    location_info: Arc<LocationInfo>,
}

impl FsPackCopyService {
    pub fn new(location_info: Arc<LocationInfo>) -> Self {
        Self { location_info }
    }

    fn copies_dir(&self, instance_id: &InstanceId) -> PathBuf {
        self.location_info
            .instance_dir(instance_id)
            .join(INSTANCE_METADATA_FOLDER_NAME)
            .join(PACK_COPIES_FOLDER_NAME)
    }

    /// Where `copy` is on disk, resolved inside the instance directory (symlinks).
    fn resolve(&self, instance_id: &InstanceId, copy: &PackCopy) -> Result<PathBuf, InstanceError> {
        self.resolve_in_copies(
            instance_id,
            &format!("{}/{}", side_folder_name(copy.side), copy.path),
        )
    }

    /// Whatever is at the place of `copy`. `None` — nothing.
    async fn look_at(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
    ) -> Result<Option<(PathBuf, Metadata)>, InstanceError> {
        let place = self.resolve(instance_id, copy)?;
        match tokio::fs::symlink_metadata(&place).await {
            Ok(metadata) => Ok(Some((place, metadata))),
            // `NotADirectory`: a copy is kept where this one would need a directory.
            Err(err) if matches!(err.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) => {
                Ok(None)
            }
            Err(err) => Err(InstanceError::storage(IoError::with_path(err, &place))),
        }
    }

    /// Where `path` of the folder of the copies is on disk, resolved as [`Self::resolve`].
    fn resolve_in_copies(
        &self,
        instance_id: &InstanceId,
        path: &str,
    ) -> Result<PathBuf, InstanceError> {
        let relative_path = InstanceRelativePath::parse(&format!(
            "{INSTANCE_METADATA_FOLDER_NAME}/{PACK_COPIES_FOLDER_NAME}/{path}"
        ))?;
        resolve_instance_file_path(
            instance_id,
            &self.location_info.instance_dir(instance_id),
            &relative_path,
        )
    }
}

/// The files under `dir`, relative to it and `/`-separated. Links are not followed.
fn files_under(dir: &Path) -> std::io::Result<Vec<String>> {
    let mut files = Vec::new();
    let mut dirs = vec![(dir.to_owned(), String::new())];

    while let Some((dir, prefix)) = dirs.pop() {
        let entries = match std::fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(err) if err.kind() == ErrorKind::NotFound => continue,
            Err(err) => return Err(err),
        };
        for entry in entries {
            let entry = entry?;
            let relative_path = format!("{prefix}{}", entry.file_name().to_string_lossy());
            let file_type = entry.file_type()?;
            if file_type.is_dir() {
                dirs.push((entry.path(), format!("{relative_path}/")));
            } else if file_type.is_file() {
                files.push(relative_path);
            }
        }
    }

    Ok(files)
}

#[async_trait]
impl PackCopyService for FsPackCopyService {
    async fn list_copies(&self, instance_id: &InstanceId) -> Result<Vec<PackCopy>, InstanceError> {
        let copies_dir = self.copies_dir(instance_id);

        tokio::task::spawn_blocking(move || {
            let mut copies = Vec::new();
            for side in SIDES {
                let files = files_under(&copies_dir.join(side_folder_name(side)))
                    .map_err(InstanceError::storage)?;
                copies.extend(
                    files
                        .iter()
                        // Not put there by the launcher.
                        .filter_map(|path| ContentPath::parse(path).ok())
                        .map(|path| PackCopy { side, path }),
                );
            }
            Ok(copies)
        })
        .await
        .map_err(|err| InstanceError::storage(std::io::Error::other(err)))?
    }

    async fn locate_copy(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
    ) -> Result<Option<PathBuf>, InstanceError> {
        // A directory is where copies are kept, not one of them.
        Ok(self
            .look_at(instance_id, copy)
            .await?
            .and_then(|(place, metadata)| metadata.is_file().then_some(place)))
    }

    async fn remove_copies(
        &self,
        instance_id: &InstanceId,
        side: PackCopySide,
    ) -> Result<(), InstanceError> {
        let dir = self.resolve_in_copies(instance_id, side_folder_name(side))?;
        match tokio::fs::remove_dir_all(&dir).await {
            Err(err) if err.kind() != ErrorKind::NotFound => {
                Err(InstanceError::storage(IoError::with_path(err, &dir)))
            }
            _ => Ok(()),
        }
    }

    async fn prepare_place(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
    ) -> Result<PathBuf, InstanceError> {
        let place = self.resolve(instance_id, copy)?;
        if let Some(parent) = place.parent() {
            create_dir_all(parent)
                .await
                .map_err(InstanceError::storage)?;
        }
        // Again, now that its directories exist, as for a content file.
        self.resolve(instance_id, copy)
    }

    async fn store_copy(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        from: &Path,
    ) -> Result<(), InstanceError> {
        let place = self.prepare_place(instance_id, copy).await?;
        rename(from, place).await.map_err(InstanceError::storage)
    }

    async fn restore_copy(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        from: &Path,
    ) -> Result<(), InstanceError> {
        let place = self.prepare_place(instance_id, copy).await?;
        if tokio::fs::try_exists(&place).await.unwrap_or(true) {
            return Err(InstanceError::storage(IoError::with_path(
                ErrorKind::AlreadyExists.into(),
                &place,
            )));
        }
        rename(from, place).await.map_err(InstanceError::storage)
    }

    async fn take_copy_out(
        &self,
        instance_id: &InstanceId,
        copy: &PackCopy,
        destination: &Path,
    ) -> Result<bool, InstanceError> {
        // Looked at first, so that a rename failing for want of `destination` is not taken for a
        // copy that is not there. A directory of copies goes as well: the new one takes its place.
        let Some((place, _)) = self.look_at(instance_id, copy).await? else {
            return Ok(false);
        };
        rename(&place, destination)
            .await
            .map_err(InstanceError::storage)?;

        // The directories it leaves empty go, up to and with the one of the copies: those of the
        // path, the side's and that one.
        let levels = copy.path.as_str().split('/').count() + 1;
        for dir in place.ancestors().skip(1).take(levels) {
            if tokio::fs::remove_dir(dir).await.is_err() {
                break;
            }
        }

        Ok(true)
    }
}
