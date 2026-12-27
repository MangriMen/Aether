use std::{
    collections::{BTreeMap, HashMap},
    path::Path,
    sync::Arc,
    time::SystemTime,
};

use async_trait::async_trait;

use super::{
    install_plan_executor::override_key, instance_tree::NamesOnDisk, plan_overrides::blocking,
};
use crate::{
    features::{
        instance::{
            ContentFileService, ContentPath, DeliveredFileStorage, InstanceError, InstanceId,
            KnownPackFile, PackCopy, PackCopyService, PackCopySide, PackFileChoice,
            PackFileRemoval, PackFileVersion,
            app::{LocatedContentFile, ports::ListPackFilesUseCasePort},
        },
        settings::LocationInfo,
    },
    shared::hash::{FileHash, infra::sha1_file_hash_async},
};

/// The files the user can choose the version of, and the changed ones the pack no longer has, by
/// path. Read from the disk and what is remembered of the pack, so it is the same after a
/// restart, and whatever became of the update that left them.
///
/// It takes no lock: what it tells may be outdated by the time the user chooses, which
/// [`ChoosePackFilesUseCase`](super::ChoosePackFilesUseCase) copes with.
pub struct ListPackFilesUseCase {
    content_file_service: Arc<dyn ContentFileService>,
    pack_copies: Arc<dyn PackCopyService>,
    delivered_files: Arc<dyn DeliveredFileStorage>,
    location_info: Arc<LocationInfo>,
}

impl ListPackFilesUseCase {
    pub fn new(
        content_file_service: Arc<dyn ContentFileService>,
        pack_copies: Arc<dyn PackCopyService>,
        delivered_files: Arc<dyn DeliveredFileStorage>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            content_file_service,
            pack_copies,
            delivered_files,
            location_info,
        }
    }

    /// The paths of `path_keys` which have a file, as they are spelled on disk: the keys have
    /// lost the case.
    async fn files_on_disk(
        &self,
        instance_id: &InstanceId,
        path_keys: Vec<String>,
    ) -> Result<Vec<(String, ContentPath)>, InstanceError> {
        let mut disk = NamesOnDisk::new(self.location_info.instance_dir(instance_id));
        blocking(move || {
            Ok(path_keys
                .into_iter()
                .filter_map(|path_key| match disk.find(&path_key) {
                    Ok(path) => path.map(|path| (path_key, path)),
                    Err(err) => {
                        tracing::warn!("Could not look for \"{path_key}\": {err}");
                        None
                    }
                })
                .collect())
        })
        .await
    }

    /// The versions of the file at `path`, of which `sides` are kept as copies. None when there
    /// is nothing to do about it.
    async fn choice_of(
        &self,
        instance_id: &InstanceId,
        path: ContentPath,
        sides: Vec<PackCopySide>,
        known: &HashMap<String, KnownPackFile>,
    ) -> Result<Option<PackFileChoice>, InstanceError> {
        let in_place = file_in_place(
            self.content_file_service.as_ref(),
            instance_id,
            &path,
            known,
        )
        .await?;
        let is_left = in_place
            .as_ref()
            .is_some_and(|in_place| is_left_by_pack(known, &path, in_place));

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

        let removal = is_left.then(|| PackFileRemoval {
            drops_copy: versions.iter().any(|copy| copy.side == PackCopySide::Mine),
        });

        if let Some(in_place) = in_place
            && (removal.is_some() || !versions.is_empty())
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
        Ok((!versions.is_empty()).then_some(PackFileChoice {
            path,
            versions,
            removal,
        }))
    }
}

/// Whether the file in place is one the last pack no longer had, which the user had changed and
/// can delete. Not while a delivery is on its way: it may bring the file back.
pub(super) fn is_left_by_pack(
    known: &HashMap<String, KnownPackFile>,
    path: &ContentPath,
    in_place: &FileInPlace,
) -> bool {
    in_place.side == PackCopySide::Mine
        && known
            .get(&override_key(path))
            .is_some_and(|known| known.dropped && known.pending.is_empty())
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

        let known = self.delivered_files.known_files(&instance_id).await?;
        let dropped = known
            .iter()
            .filter(|(path_key, known)| known.dropped && !sides_by_path.contains_key(*path_key))
            .map(|(path_key, _)| path_key.clone())
            .collect();
        for (path_key, path) in self.files_on_disk(&instance_id, dropped).await? {
            sides_by_path.insert(path_key, (path, Vec::new()));
        }

        let mut choices = Vec::new();
        for (path, sides) in sides_by_path.into_values() {
            let name = path.to_string();
            match self.choice_of(&instance_id, path, sides, &known).await {
                Ok(choice) => choices.extend(choice),
                // Held open by a program, or moved by a choice going on: the others are still
                // there to choose.
                Err(err) => tracing::warn!(
                    "Could not read the versions of \"{name}\" of \"{instance_id}\": {err}"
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
