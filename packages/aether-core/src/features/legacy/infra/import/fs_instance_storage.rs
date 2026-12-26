use std::{path::Path, sync::Arc};

use async_trait::async_trait;
use tracing::warn;

use crate::{
    core::domain::error_chain,
    features::{
        instance::{
            Instance, InstanceChange, InstanceError, InstanceId, InstanceStorage,
            infra::fs::instance::{InstanceV1, InstanceV2},
        },
        settings::LocationInfo,
    },
    shared::io::{
        IoError,
        infra::{read_json_async, remove_dir_all, rename, write_json_async},
    },
};

use super::super::quarantine::is_moving_leftover;
use super::run::SkippedItem;

pub struct FsInstanceStorage {
    location_info: Arc<LocationInfo>,
    // Serializes read-modify-write cycles so concurrent edits keep each other's fields.
    write_lock: tokio::sync::Mutex<()>,
}

impl FsInstanceStorage {
    pub fn new(location_info: Arc<LocationInfo>) -> Self {
        Self {
            location_info,
            write_lock: tokio::sync::Mutex::new(()),
        }
    }

    async fn write(&self, instance: &Instance) -> Result<(), InstanceError> {
        let path = self.location_info.instance_metadata_file(instance.id());
        write_json_async(&path, InstanceV2::from(instance))
            .await
            .map_err(InstanceError::storage)?;
        Ok(())
    }

    /// The `instance.json` of `id`.
    pub fn file_path(&self, id: &InstanceId) -> std::path::PathBuf {
        self.location_info.instance_metadata_file(id)
    }

    /// Sets the legacy `instance.json` aside as `instance.json.migrated`, so that it is read once
    /// and a later start does not bring the instance back from it.
    pub async fn mark_migrated(&self, id: &InstanceId) -> Result<(), InstanceError> {
        let path = self.location_info.instance_metadata_file(id);
        if !path.exists() {
            return Ok(());
        }
        let mut renamed = path.clone().into_os_string();
        renamed.push(".migrated");
        rename(&path, renamed).await.map_err(InstanceError::storage)
    }

    /// Reads an instance file as 0.8 (V1) or a later build (V2) wrote it, without writing it
    /// back: the import leaves the legacy files as they are.
    async fn load_instance_internal(&self, path: &Path) -> Result<Instance, InstanceError> {
        match read_json_async::<InstanceV2>(path).await {
            Ok(instance) => Instance::try_from(instance),
            Err(original_err) => match read_json_async::<InstanceV1>(path).await {
                Ok(v1) => Instance::try_from(v1),
                Err(_) => Err(InstanceError::storage(original_err)),
            },
        }
    }

    /// The instances of the folders that have an `instance.json`, and the files that could not
    /// be taken, with why. A folder without the file (set aside by an earlier import) is not one.
    pub async fn list_for_import(&self) -> Result<(Vec<Instance>, Vec<SkippedItem>), IoError> {
        let instances_dir = self.location_info.instances_dir();
        let entries = match std::fs::read_dir(&instances_dir) {
            Ok(entries) => entries,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Default::default()),
            Err(err) => return Err(IoError::with_path(err, &instances_dir)),
        };

        let mut instances = Vec::new();
        let mut skipped = Vec::new();
        for entry in entries.flatten() {
            if is_moving_leftover(&entry.file_name()) {
                continue;
            }
            let instance_json_path = self
                .location_info
                .instance_metadata_file_with_instance_dir(&entry.path());
            if !instance_json_path.is_file() {
                continue;
            }

            match self.load_instance_internal(&instance_json_path).await {
                // The id is the folder: a file that names another instance is a copy of it, and
                // taking it in would bring back (or overwrite) that one.
                Ok(instance) if instance.id().as_str() != entry.file_name() => {
                    skipped.push(SkippedItem::new(
                        instance_json_path,
                        format!(
                            "the file names instance {} but is in another folder",
                            instance.id()
                        ),
                    ));
                }
                Ok(instance) => instances.push(instance),
                Err(err) => {
                    skipped.push(SkippedItem::new(instance_json_path, error_chain(&err)));
                }
            }
        }

        Ok((instances, skipped))
    }
}

#[async_trait]
impl InstanceStorage for FsInstanceStorage {
    async fn list(&self) -> Result<Vec<Instance>, InstanceError> {
        let (instances, skipped) = self
            .list_for_import()
            .await
            .map_err(InstanceError::storage)?;
        for item in skipped {
            warn!(path = %item.path.display(), "Skipped a legacy instance: {}", item.reason);
        }
        Ok(instances)
    }

    async fn get(&self, id: &InstanceId) -> Result<Instance, InstanceError> {
        let path = self.location_info.instance_metadata_file(id);
        self.load_instance_internal(&path).await
    }

    async fn upsert(&self, instance: &Instance) -> Result<(), InstanceError> {
        let _guard = self.write_lock.lock().await;
        self.write(instance).await
    }

    async fn update(
        &self,
        id: &InstanceId,
        change: InstanceChange<'_>,
    ) -> Result<Instance, InstanceError> {
        let _guard = self.write_lock.lock().await;
        let mut instance = self.get(id).await?;
        if change(&mut instance)? {
            self.write(&instance).await?;
        }
        Ok(instance)
    }

    async fn remove(&self, id: &InstanceId) -> Result<(), InstanceError> {
        let _guard = self.write_lock.lock().await;
        let path = self.location_info.instance_dir(id);
        remove_dir_all(&path)
            .await
            .map_err(InstanceError::storage)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use crate::features::minecraft::GameVersion;
    use std::sync::Arc;

    use tempfile::TempDir;

    use super::*;
    use crate::features::instance::InstanceName;
    use crate::features::{
        instance::{
            ContentId, ContentVersionId, InstanceBuilder, InstanceInstallStage, PackInfo,
            PendingPack, ProviderId,
        },
        minecraft::ModLoader,
    };

    async fn store(storage: &FsInstanceStorage, id: &InstanceId) {
        let instance = InstanceBuilder::new(
            id.clone(),
            InstanceName::parse("Stored").unwrap(),
            GameVersion::from_static("1.20.1"),
            ModLoader::Vanilla,
        )
        .build();
        storage.upsert(&instance).await.unwrap();
    }

    /// Stores `kept` as usual and `broken` with `field` in its file set to `value`, as a plugin
    /// or an older version could have put there.
    async fn setup_broken(
        field: &str,
        value: &str,
    ) -> (TempDir, FsInstanceStorage, InstanceId, InstanceId) {
        let temp_dir = TempDir::new().unwrap();
        let location_info = Arc::new(LocationInfo::new(
            temp_dir.path().join("settings"),
            temp_dir.path().to_path_buf(),
        ));
        let storage = FsInstanceStorage::new(location_info.clone());
        let kept = InstanceId::try_from("kept").unwrap();
        let broken = InstanceId::try_from("broken").unwrap();
        store(&storage, &kept).await;
        store(&storage, &broken).await;

        let path = location_info.instance_metadata_file(&broken);
        let mut json: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        json[field] = value.into();
        std::fs::write(&path, json.to_string()).unwrap();

        (temp_dir, storage, kept, broken)
    }

    #[tokio::test]
    async fn should_not_find_an_instance_when_the_id_in_its_file_leaves_the_instances_directory() {
        let (_temp_dir, storage, _kept, broken) = setup_broken("id", "../plugins/planted").await;

        let err = storage.get(&broken).await.unwrap_err();

        assert!(matches!(err, InstanceError::NotFound { .. }), "{err}");
    }

    #[tokio::test]
    async fn should_skip_an_instance_when_the_id_in_its_file_is_invalid() {
        let (_temp_dir, storage, kept, _broken) = setup_broken("id", "../plugins/planted").await;

        let instances = storage.list().await.unwrap();

        assert_eq!(instances.len(), 1);
        assert_eq!(instances[0].id(), &kept);
    }

    #[tokio::test]
    async fn should_refuse_an_instance_when_the_game_version_in_its_file_is_invalid() {
        let (_temp_dir, storage, kept, broken) = setup_broken("game_version", "../x").await;

        let err = storage.get(&broken).await.unwrap_err();
        let instances = storage.list().await.unwrap();

        assert!(
            matches!(err, InstanceError::InvalidGameVersion { ref value, .. } if value == "../x"),
            "{err}"
        );
        assert_eq!(instances.len(), 1);
        assert_eq!(instances[0].id(), &kept);
    }

    #[tokio::test]
    async fn should_keep_an_instance_without_its_loader_version_when_the_stored_id_is_invalid() {
        let (_temp_dir, storage, _kept, broken) = setup_broken("loader_version", "0.16 .5").await;

        let instance = storage.get(&broken).await.unwrap();
        let instances = storage.list().await.unwrap();

        assert_eq!(instance.snapshot().loader_version, None);
        assert_eq!(instances.len(), 2);
    }

    /// Whichever build wrote the file, it did not tell whether the pack was in.
    #[tokio::test]
    async fn should_keep_the_pack_pending_when_the_file_does_not_say_it_is_installed() {
        let v1 = include_str!("fixtures/v0_8_7/instances/alpha/.metadata/instance.json");
        let mut v1: serde_json::Value = serde_json::from_str(v1).unwrap();
        v1["packInfo"] = serde_json::json!({
            "pluginId": "packwiz", "modpackId": "pack", "version": "v1",
        });

        let mut v2 = InstanceBuilder::new(
            InstanceId::try_from("alpha").unwrap(),
            InstanceName::parse("Alpha").unwrap(),
            GameVersion::from_static("1.20.1"),
            ModLoader::Vanilla,
        )
        .with_pack_info(Some(PackInfo {
            provider_id: ProviderId::from_parts("packwiz", "packwiz").unwrap(),
            modpack_id: ContentId::try_from("pack").unwrap(),
            version_id: "v1".to_owned(),
        }))
        .build();
        v2.install_stage = InstanceInstallStage::NotInstalled;
        let v2 = serde_json::to_value(InstanceV2::from(&v2)).unwrap();

        let pending = Some(PendingPack {
            version: Some(ContentVersionId::try_from("v1").unwrap()),
        });
        for (mut file, stage_field) in [(v1, "installStage"), (v2, "install_stage")] {
            for (stage, expected) in [("not_installed", &pending), ("installed", &None)] {
                file[stage_field] = stage.into();
                let temp_dir = TempDir::new().unwrap();
                let path = temp_dir.path().join("instance.json");
                std::fs::write(&path, file.to_string()).unwrap();
                let storage = FsInstanceStorage::new(Arc::new(LocationInfo::new(
                    temp_dir.path().join("settings"),
                    temp_dir.path().to_path_buf(),
                )));

                let instance = storage.load_instance_internal(&path).await.unwrap();

                assert_eq!(&instance.pending_pack, expected, "{stage_field}: {stage}");
            }
        }
    }
}
