//! `ImportInstanceUseCase` settling the instances a plugin created for a pack.
use crate::features::minecraft::GameVersion;

use crate::features::instance::InstanceName;

use std::sync::{Arc, Mutex};

use async_trait::async_trait;

use super::install_instance_test::pending;

use crate::features::instance::{CapabilityId, PluginId};
use crate::{
    features::{
        instance::{
            CapabilityMetadata, ImportInstance, ImportInstanceUseCase, ImportOutcome, Importer,
            ImporterCapabilityMetadata, Instance, InstanceBuilder, InstanceError, InstanceId,
            InstanceInstallStage, InstanceStorage, ListOptionalPackFilesUseCase,
            ListOptionalPackFilesUseCasePort, OptionalFilesChoice, OptionalPackFiles, PackInfo,
            PendingPack, StorageError,
        },
        minecraft::ModLoader,
        plugins::UserAction,
    },
    shared::capability::{CapabilityRegistry, infra::MemoryCapabilityRegistry},
};

const PLUGIN: &str = "packwiz";
const IMPORTER: &str = "packwiz";

#[derive(Default)]
struct MemStorage {
    instances: Mutex<Vec<Instance>>,
    /// The instance whose changes are refused.
    unwritable: Option<&'static str>,
}

impl MemStorage {
    /// An instance of a pack of `plugin`, its pack being delivered.
    async fn put_installing(&self, id: &str, plugin: &str) {
        let mut instance = InstanceBuilder::new(
            InstanceId::try_from(id).unwrap(),
            InstanceName::parse("Pack").unwrap(),
            GameVersion::from_static("1.21.1"),
            ModLoader::Fabric,
        )
        .with_pack_info(Some(PackInfo {
            provider_id: format!("{plugin}#packs").parse().unwrap(),
            modpack_id: "pack".try_into().unwrap(),
            version_id: "v1".to_owned(),
        }))
        .build();
        instance.install_stage = InstanceInstallStage::PackInstalling;
        instance.pending_pack = pending("v1");
        self.upsert(&instance).await.unwrap();
    }

    fn state(&self, id: &str) -> (InstanceInstallStage, Option<PendingPack>) {
        let instances = self.instances.lock().unwrap();
        let instance = instances
            .iter()
            .find(|instance| instance.id().as_str() == id)
            .unwrap();
        (instance.install_stage, instance.pending_pack.clone())
    }
}

#[async_trait]
impl InstanceStorage for MemStorage {
    async fn list(&self) -> Result<Vec<Instance>, InstanceError> {
        Ok(self.instances.lock().unwrap().clone())
    }

    async fn get(&self, id: &InstanceId) -> Result<Instance, InstanceError> {
        self.instances
            .lock()
            .unwrap()
            .iter()
            .find(|instance| instance.id() == id)
            .cloned()
            .ok_or_else(|| InstanceError::NotFound {
                instance_id: id.to_string(),
            })
    }

    async fn upsert(&self, instance: &Instance) -> Result<(), InstanceError> {
        let mut instances = self.instances.lock().unwrap();
        instances.retain(|existing| existing.id() != instance.id());
        instances.push(instance.clone());
        Ok(())
    }

    async fn update(
        &self,
        id: &InstanceId,
        change: crate::features::instance::InstanceChange<'_>,
    ) -> Result<Instance, InstanceError> {
        if self.unwritable == Some(id.as_str()) {
            return Err(InstanceError::storage(StorageError::other("locked")));
        }
        let mut instance = self.get(id).await?;
        if change(&mut instance)? {
            self.upsert(&instance).await?;
        }
        Ok(instance)
    }

    async fn remove(&self, id: &InstanceId) -> Result<(), InstanceError> {
        self.instances
            .lock()
            .unwrap()
            .retain(|instance| instance.id() != id);
        Ok(())
    }
}

const PATH: &str = "pack.toml";

/// What the user chose, in every import of these tests.
fn choice() -> OptionalFilesChoice {
    OptionalFilesChoice::from([("mods/map.pw.toml".to_owned(), false)])
}

/// An importer that has created `created` for packs, and fails after that or does not.
struct PackImporter {
    plugin: PluginId,
    metadata: ImporterCapabilityMetadata,
    created: Vec<InstanceId>,
    fails: bool,
}

#[async_trait]
impl Importer for PackImporter {
    fn metadata(&self) -> &ImporterCapabilityMetadata {
        &self.metadata
    }

    async fn list_optional_files(&self, path: &str) -> Result<OptionalPackFiles, InstanceError> {
        let action = UserAction::current().expect("the user asks for the list");
        assert!(action.is_for(&self.plugin));
        assert_eq!(path, PATH);
        Ok(OptionalPackFiles::default())
    }

    async fn import(
        &self,
        path: &str,
        optional_files: Option<OptionalFilesChoice>,
    ) -> ImportOutcome {
        let action = UserAction::current().expect("the import is the user's");
        assert!(action.is_for(&self.plugin));
        assert_eq!(path, PATH);
        assert_eq!(optional_files, Some(choice()));
        ImportOutcome {
            pack_instances: self.created.clone(),
            result: if self.fails {
                Err(InstanceError::ImportFailed {
                    plugin_id: PLUGIN.into(),
                    capability_id: IMPORTER.into(),
                    reason: "the importer failed".into(),
                })
            } else {
                Ok(())
            },
        }
    }
}

/// An import by `plugin` that creates the instances `created`, which are in `storage` already.
pub(super) async fn import_by(
    plugin: &'static str,
    storage: Arc<dyn InstanceStorage>,
    created: &[&str],
    fails: bool,
) -> Result<(), InstanceError> {
    ImportInstanceUseCase::new(importers_of(plugin, created, fails).await, storage)
        .execute(ImportInstance {
            plugin_id: PluginId::from_static(plugin),
            importer_id: CapabilityId::from_static(IMPORTER),
            path: PATH.into(),
            optional_files: Some(choice()),
        })
        .await
}

/// The importer `plugin` offers, which creates the instances `created`.
async fn importers_of(
    plugin: &'static str,
    created: &[&str],
    fails: bool,
) -> Arc<MemoryCapabilityRegistry<Arc<dyn Importer>>> {
    let registry = Arc::new(MemoryCapabilityRegistry::<Arc<dyn Importer>>::default());
    registry
        .add(
            PluginId::from_static(plugin),
            CapabilityId::from_static(IMPORTER),
            Arc::new(PackImporter {
                plugin: PluginId::from_static(plugin),
                metadata: ImporterCapabilityMetadata {
                    base: CapabilityMetadata {
                        id: CapabilityId::from_static(IMPORTER),
                        name: "Packwiz".into(),
                        description: None,
                        icon: None,
                    },
                    field_label: None,
                    supported_extensions: Vec::new(),
                    pick_folder: false,
                },
                created: created
                    .iter()
                    .map(|id| InstanceId::try_from(*id).unwrap())
                    .collect(),
                fails,
            }),
        )
        .await
        .unwrap();
    registry
}

/// The importer checks that the user is taken to ask for it: a command they denied before is put
/// to them again, as by the import that follows.
#[tokio::test]
async fn should_ask_the_importer_for_the_optional_files_when_the_user_imports() {
    let files = ListOptionalPackFilesUseCase::new(
        Arc::new(MemStorage::default()),
        importers_of(PLUGIN, &[], false).await,
        Arc::new(MemoryCapabilityRegistry::default()),
        Arc::new(MemoryCapabilityRegistry::default()),
    )
    .of_source(
        PluginId::from_static(PLUGIN),
        CapabilityId::from_static(IMPORTER),
        PATH.to_owned(),
    )
    .await;

    assert_eq!(files.unwrap(), OptionalPackFiles::default());
}

/// The importer's call is over: the pack is in, and its instance can be launched.
#[tokio::test]
async fn should_finish_the_pack_instances_when_an_import_succeeds() {
    let storage = Arc::new(MemStorage::default());
    storage.put_installing("pack", PLUGIN).await;

    import_by(PLUGIN, storage.clone(), &["pack"], false)
        .await
        .unwrap();

    assert_eq!(
        storage.state("pack"),
        (InstanceInstallStage::Installed, None)
    );
}

/// The pack may be half deployed: its instance is not launchable, but can be gone on with.
#[tokio::test]
async fn should_leave_the_pack_pending_when_an_import_fails() {
    let storage = Arc::new(MemStorage::default());
    storage.put_installing("pack", PLUGIN).await;

    let err = import_by(PLUGIN, storage.clone(), &["pack"], true)
        .await
        .unwrap_err();

    assert!(matches!(err, InstanceError::ImportFailed { .. }), "{err:?}");
    assert_eq!(
        storage.state("pack"),
        (InstanceInstallStage::NotInstalled, pending("v1"))
    );
}

#[rstest::rstest]
#[tokio::test]
async fn should_leave_other_installs_alone_when_an_import_ends(#[values(false, true)] fails: bool) {
    let storage = Arc::new(MemStorage::default());
    storage.put_installing("pack", PLUGIN).await;
    storage.put_installing("parallel", PLUGIN).await;
    // The instance of the import was removed, and another plugin's took its id.
    storage.put_installing("reused", "other").await;

    let result = import_by(PLUGIN, storage.clone(), &["pack", "reused"], fails).await;

    assert_eq!(result.is_err(), fails);
    for id in ["parallel", "reused"] {
        assert_eq!(
            storage.state(id),
            (InstanceInstallStage::PackInstalling, pending("v1")),
            "{id}"
        );
    }
}

#[rstest::rstest]
#[case::success(false, InstanceInstallStage::Installed)]
#[case::failure(true, InstanceInstallStage::NotInstalled)]
#[tokio::test]
async fn should_settle_the_rest_when_an_instance_was_removed_during_the_import(
    #[case] fails: bool,
    #[case] stage: InstanceInstallStage,
) {
    let storage = Arc::new(MemStorage::default());
    storage.put_installing("pack", PLUGIN).await;

    let result = import_by(PLUGIN, storage.clone(), &["removed", "pack"], fails).await;

    assert_eq!(result.is_err(), fails);
    assert_eq!(storage.state("pack").0, stage);
    assert_eq!(storage.list().await.unwrap().len(), 1);
}

#[rstest::rstest]
#[case::success(false, InstanceInstallStage::Installed)]
#[case::failure(true, InstanceInstallStage::NotInstalled)]
#[tokio::test]
async fn should_settle_the_rest_and_report_when_a_stage_cannot_be_written(
    #[case] fails: bool,
    #[case] stage: InstanceInstallStage,
) {
    let storage = Arc::new(MemStorage {
        unwritable: Some("stuck"),
        ..MemStorage::default()
    });
    storage.put_installing("stuck", PLUGIN).await;
    storage.put_installing("pack", PLUGIN).await;

    let err = import_by(PLUGIN, storage.clone(), &["stuck", "pack"], fails)
        .await
        .unwrap_err();

    // The failure of the import itself comes first.
    assert_eq!(
        matches!(err, InstanceError::ImportFailed { .. }),
        fails,
        "{err:?}"
    );
    assert_eq!(storage.state("pack").0, stage);
}
