use std::{
    collections::{BTreeMap, HashMap},
    path::Path,
    sync::Arc,
    time::SystemTime,
};

use async_trait::async_trait;

use super::install_plan_executor::override_key;
use crate::{
    features::instance::{
        ContentFileService, ContentPath, DeliveredFileStorage, InstanceError, InstanceId,
        KnownPackFile, PackCopy, PackCopyService, PackCopySide, PackFileChoice, PackFileVersion,
        app::{LocatedContentFile, ports::ListPackFilesUseCasePort},
    },
    shared::hash::{FileHash, infra::sha1_file_hash_async},
};

/// The files the user can choose the version of, by path. Read from the disk, so it is the same
/// after a restart, and whatever became of the update that left the copies.
///
/// It takes no lock: what it tells may be outdated by the time the user chooses, which
/// [`ChoosePackFilesUseCase`](super::ChoosePackFilesUseCase) copes with.
pub struct ListPackFilesUseCase {
    content_file_service: Arc<dyn ContentFileService>,
    pack_copies: Arc<dyn PackCopyService>,
    delivered_files: Arc<dyn DeliveredFileStorage>,
}

impl ListPackFilesUseCase {
    pub fn new(
        content_file_service: Arc<dyn ContentFileService>,
        pack_copies: Arc<dyn PackCopyService>,
        delivered_files: Arc<dyn DeliveredFileStorage>,
    ) -> Self {
        Self {
            content_file_service,
            pack_copies,
            delivered_files,
        }
    }

    /// The versions of the file at `path`, of which `sides` are kept as copies.
    async fn versions_of(
        &self,
        instance_id: &InstanceId,
        path: &ContentPath,
        sides: Vec<PackCopySide>,
        known: &HashMap<String, KnownPackFile>,
    ) -> Result<Vec<PackFileVersion>, InstanceError> {
        let in_place =
            file_in_place(self.content_file_service.as_ref(), instance_id, path, known).await?;

        let mut versions = Vec::new();
        for side in sides {
            let copy = PackCopy {
                side,
                path: path.clone(),
            };
            let Some(location) = self.pack_copies.locate_copy(instance_id, &copy).await? else {
                continue;
            };
            // The user put the same file in by hand: nothing to choose.
            if let Some(in_place) = &in_place
                && sha1_of_file(&location).await? == in_place.sha1
            {
                continue;
            }
            versions.push(PackFileVersion {
                side,
                in_place: false,
                is_older: false,
                drops_copy: false,
                location,
            });
        }

        if let Some(in_place) = in_place
            && !versions.is_empty()
        {
            let mut in_place = PackFileVersion {
                side: in_place.side,
                in_place: true,
                is_older: false,
                drops_copy: false,
                location: in_place.file.path,
            };
            if let Some(twin) = versions.iter_mut().find(|copy| copy.side == in_place.side) {
                in_place.is_older =
                    modified(&in_place.location).await < modified(&twin.location).await;
                twin.is_older = !in_place.is_older;
                for copy in &mut versions {
                    copy.drops_copy = copy.side != in_place.side;
                }
            }
            versions.insert(0, in_place);
        }
        Ok(versions)
    }
}

/// `None`, which is before any time, when it cannot be told.
async fn modified(path: &Path) -> Option<SystemTime> {
    tokio::fs::metadata(path).await.ok()?.modified().ok()
}

#[async_trait]
impl ListPackFilesUseCasePort for ListPackFilesUseCase {
    async fn execute(&self, instance_id: InstanceId) -> Result<Vec<PackFileChoice>, InstanceError> {
        let mut sides_by_path: BTreeMap<String, (ContentPath, Vec<PackCopySide>)> = BTreeMap::new();
        for copy in self.pack_copies.list_copies(&instance_id).await? {
            sides_by_path
                .entry(override_key(&copy.path))
                .or_insert_with(|| (copy.path, Vec::new()))
                .1
                .push(copy.side);
        }
        if sides_by_path.is_empty() {
            return Ok(Vec::new());
        }

        let known = self.delivered_files.known_files(&instance_id).await?;
        let mut choices = Vec::new();
        for (path, sides) in sides_by_path.into_values() {
            match self.versions_of(&instance_id, &path, sides, &known).await {
                Ok(versions) if versions.is_empty() => {}
                Ok(versions) => choices.push(PackFileChoice { path, versions }),
                // Held open by a program, or moved by a choice going on: the others are still
                // there to choose.
                Err(err) => tracing::warn!(
                    "Could not read the versions of \"{path}\" of \"{instance_id}\": {err}"
                ),
            }
        }
        Ok(choices)
    }
}

/// The file in the instance at the path of a copy.
pub(super) struct FileInPlace {
    pub(super) file: LocatedContentFile,
    sha1: FileHash,
    /// Whose it is. The user's unless it is known to be one the pack delivered: the copies of the
    /// pack's files are dropped by the next update, and a file of the user's must not be among
    /// them.
    pub(super) side: PackCopySide,
}

pub(super) async fn file_in_place(
    content_file_service: &dyn ContentFileService,
    instance_id: &InstanceId,
    path: &ContentPath,
    known: &HashMap<String, KnownPackFile>,
) -> Result<Option<FileInPlace>, InstanceError> {
    let Some(file) = content_file_service
        .locate_content_file(instance_id, path)
        .await?
    else {
        return Ok(None);
    };
    let sha1 = sha1_of_file(&file.path).await?;
    let is_the_packs = known
        .get(&override_key(path))
        .is_some_and(|known| known.holds(&sha1));

    Ok(Some(FileInPlace {
        file,
        sha1,
        side: if is_the_packs {
            PackCopySide::Pack
        } else {
            PackCopySide::Mine
        },
    }))
}

async fn sha1_of_file(path: &Path) -> Result<FileHash, InstanceError> {
    sha1_file_hash_async(path)
        .await
        .map_err(InstanceError::storage)
}
