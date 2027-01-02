//! Files taken from their source: `UnlinkContentSourceUseCase`, and what the real executor does
//! with what it left.

use std::{sync::Arc, time::Duration};

use rstest::rstest;
use tokio::sync::mpsc;

use super::{
    common::*,
    link_content_sources::{BYTES, Linker, MOD, instance_id, linked, others, paths},
    one_version::{MODMENU, modmenu_entry, modmenu_on_its_own, modmenu_record},
    pack_edits::{pack_instance, try_deliver},
};
use crate::features::{
    events::{Event, InstanceEventType, test_support::ChannelEmitter},
    instance::{
        ContentPath, FileSide, InstallReason, InstanceError, InstanceLocks, PackFile, PlanOrigin,
        UnlinkContentSource, UnlinkContentSourceUseCase,
    },
};

const DISABLED_MOD: &str = "mods/modmenu-v7.jar.disabled";

/// The unlink in the instance of a fixture.
struct Unlinker {
    locks: Arc<InstanceLocks>,
    events: mpsc::UnboundedReceiver<Event>,
    use_case: UnlinkContentSourceUseCase,
}

impl Unlinker {
    fn new(fixture: &Fixture) -> Self {
        let locks = Arc::new(InstanceLocks::new());
        let (tx, events) = mpsc::unbounded_channel();
        let use_case = UnlinkContentSourceUseCase::new(
            Arc::new(ChannelEmitter(tx)),
            fixture.instance_storage(),
            fixture.pack_storage.clone(),
            locks.clone(),
        );
        Self {
            locks,
            events,
            use_case,
        }
    }

    async fn unlink(&self, content_path: &str) -> Result<(), InstanceError> {
        self.use_case
            .execute(UnlinkContentSource {
                instance_id: instance_id(),
                content_path: ContentPath::parse(content_path).unwrap(),
            })
            .await
    }
}

fn pack() -> PlanOrigin {
    pack_of(&plugin("packwiz"))
}

fn assert_unlinked(record: &PackFile) {
    assert_eq!(record.update_provider_id, None);
    assert_eq!(record.update, None);
    assert_eq!(record.name, None);
}

#[rstest]
#[case::its_own_project(
    Some(modmenu_on_its_own()),
    Some(InstallReason::Dependency),
    Some(InstallReason::Requested)
)]
#[case::another_owner(Some(others()), None, Some(InstallReason::Requested))]
#[case::a_reason_without_an_owner(
    None,
    Some(InstallReason::Dependency),
    Some(InstallReason::Requested)
)]
#[case::nothing_tells(None, None, None)]
#[tokio::test]
async fn should_take_only_the_source_away(
    #[case] installed_by: Option<PlanOrigin>,
    #[case] before: Option<InstallReason>,
    #[case] after: Option<InstallReason>,
) {
    let fixture = pack_instance().await;
    let mut unlinker = Unlinker::new(&fixture);
    fixture.put(MOD, BYTES);
    let record = PackFile {
        name: Some("Mod Menu".to_owned()),
        side: Some(FileSide::Client),
        install_reason: before,
        ..modmenu_record(MOD, BYTES, "v7", modmenu_on_its_own())
    };
    fixture
        .record(
            MOD,
            PackFile {
                installed_by,
                ..record.clone()
            },
        )
        .await;
    let neighbour = "mods/other.jar";
    fixture.record(neighbour, record.clone()).await;

    unlinker.unlink(MOD).await.unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.len(), 2);
    let unlinked = &records[MOD];
    assert_unlinked(unlinked);
    assert_eq!(unlinked.installed_by, None);
    assert_eq!(unlinked.install_reason, after);
    assert_eq!(unlinked.hash, record.hash);
    assert_eq!(unlinked.file_name, record.file_name);
    assert_eq!(unlinked.side, record.side);
    assert_eq!(fixture.instance_file(INSTANCE_ID, MOD).unwrap(), BYTES);
    assert_eq!(format!("{:?}", records[neighbour]), format!("{record:?}"));
    let Ok(Event::Instance(event)) = unlinker.events.try_recv() else {
        panic!("the instance is not said to have changed");
    };
    assert!(matches!(event.event, InstanceEventType::Edited));
    assert!(unlinker.events.try_recv().is_err());
}

#[rstest]
#[case::its_own_project(modmenu_on_its_own(), MOD)]
#[case::of_a_plugin_without_a_platform(others(), MOD)]
#[case::disabled(modmenu_on_its_own(), DISABLED_MOD)]
#[tokio::test]
async fn should_keep_the_unlinked_file_when_that_mod_is_installed(
    #[case] origin: PlanOrigin,
    #[case] on_disk: &str,
) {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    let unlinker = Unlinker::new(&fixture);
    fixture.put(on_disk, BYTES);
    fixture
        .record(MOD, modmenu_record(MOD, BYTES, "v7", origin.clone()))
        .await;

    unlinker.unlink(on_disk).await.unwrap();
    fixture
        .execute_as(existing(vec![modmenu_entry("v9")]), origin)
        .await
        .unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [on_disk, "mods/modmenu-v9.jar"]
    );
}

#[tokio::test]
async fn should_unlink_both_records_when_the_pack_lists_the_file_disabled() {
    let fixture = pack_instance().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    let unlinker = Unlinker::new(&fixture);
    fixture.put(DISABLED_MOD, BYTES);
    let users = PackFile {
        installed_by: None,
        install_reason: Some(InstallReason::Requested),
        ..modmenu_record(MOD, BYTES, "v7", pack())
    };
    fixture.record(MOD, users).await;
    fixture
        .record(
            DISABLED_MOD,
            modmenu_record(DISABLED_MOD, BYTES, "v7", pack()),
        )
        .await;

    unlinker.unlink(DISABLED_MOD).await.unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    assert_unlinked(&records[MOD]);
    assert_unlinked(&records[DISABLED_MOD]);
    assert_eq!(records[DISABLED_MOD].installed_by, Some(pack()));

    fixture
        .execute_as(existing(vec![modmenu_entry("v9")]), modmenu_on_its_own())
        .await
        .unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [DISABLED_MOD, "mods/modmenu-v9.jar"]
    );
}

#[tokio::test]
async fn should_leave_the_file_to_the_pack_when_the_pack_installed_it() {
    let fixture = pack_instance().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    let unlinker = Unlinker::new(&fixture);
    fixture.put(MOD, BYTES);
    fixture
        .record(MOD, modmenu_record(MOD, BYTES, "v7", pack()))
        .await;

    unlinker.unlink(MOD).await.unwrap();

    let record = &fixture.records(INSTANCE_ID).await[MOD];
    assert_unlinked(record);
    assert_eq!(record.installed_by, Some(pack()));
    assert_eq!(record.install_reason, None);

    try_deliver(&fixture, "v8", vec![modmenu_entry("v8")], &[])
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/modmenu-v8.jar"]);
    let record = &fixture.records(INSTANCE_ID).await["mods/modmenu-v8.jar"];
    assert_eq!(record.update, Some(modrinth_update(MODMENU, "v8")));
}

/// Unlinked and linked again, the file is the user's: an update of the pack does not bring its own
/// version over it.
#[rstest]
#[case::installed_on_its_own(Some(modmenu_on_its_own()), None)]
#[case::a_dependency_without_an_owner(None, Some(InstallReason::Dependency))]
#[tokio::test]
async fn should_keep_the_users_mod_when_it_is_linked_again_and_the_pack_updates(
    #[case] installed_by: Option<PlanOrigin>,
    #[case] install_reason: Option<InstallReason>,
) {
    let fixture = pack_instance().await;
    let linker = Linker::new(&fixture).await;
    let unlinker = Unlinker::new(&fixture);
    fixture.put(MOD, BYTES);
    let record = PackFile {
        installed_by,
        install_reason,
        ..modmenu_record(MOD, BYTES, "v7", modmenu_on_its_own())
    };
    fixture.record(MOD, record).await;

    unlinker.unlink(MOD).await.unwrap();
    assert_eq!(linker.link(&[MOD]).await.unwrap(), linked(&[MOD]));
    try_deliver(&fixture, "v8", vec![modmenu_entry("v8")], &[])
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), [MOD]);
    assert!(fixture.downloaded_urls().is_empty());
}

#[tokio::test]
async fn should_find_the_new_mod_when_the_file_was_replaced_and_unlinked() {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    linker.catalog.publish("sodium 1", SODIUM, "s1");
    let unlinker = Unlinker::new(&fixture);
    fixture.put(MOD, "sodium 1");
    fixture
        .record(MOD, modmenu_record(MOD, BYTES, "v7", modmenu_on_its_own()))
        .await;

    assert_eq!(linker.link(&[MOD]).await.unwrap(), linked(&[]));
    unlinker.unlink(MOD).await.unwrap();
    let sources = linker.link(&[MOD]).await.unwrap();

    assert_eq!(sources.linked, paths(&[MOD]));
    let record = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(record.update, Some(modrinth_update(SODIUM, "s1")));
    assert_eq!(record.hash, sha1_hash("sodium 1"));
}

#[rstest]
#[case::without_a_record(false)]
#[case::without_a_source(true)]
#[tokio::test]
async fn should_change_nothing_when_there_is_no_source(#[case] recorded: bool) {
    let fixture = Fixture::new().await;
    let mut unlinker = Unlinker::new(&fixture);
    fixture.put(MOD, BYTES);
    let record = PackFile {
        name: Some("Named by the user".to_owned()),
        installed_by: Some(others()),
        install_reason: Some(InstallReason::Dependency),
        ..PackFile::from_hash(file_name(MOD), sha1_hash(BYTES))
    };
    if recorded {
        fixture.record(MOD, record.clone()).await;
    }

    unlinker.unlink(MOD).await.unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.len(), usize::from(recorded));
    if recorded {
        assert_eq!(format!("{:?}", records[MOD]), format!("{record:?}"));
    }
    assert!(unlinker.events.try_recv().is_err());
}

#[tokio::test]
async fn should_refuse_when_the_instance_stays_locked() {
    let fixture = Fixture::new().await;
    let mut unlinker = Unlinker::new(&fixture);
    unlinker.use_case = unlinker.use_case.with_lock_wait(Duration::from_millis(20));
    fixture.put(MOD, BYTES);
    let record = modmenu_record(MOD, BYTES, "v7", modmenu_on_its_own());
    fixture.record(MOD, record.clone()).await;
    let _held = unlinker.locks.lock(&instance_id()).await;

    let result = tokio::time::timeout(Duration::from_secs(5), unlinker.unlink(MOD))
        .await
        .expect("the unlink goes on waiting");

    assert!(
        matches!(result, Err(InstanceError::InstanceStillInstalling { .. })),
        "{result:?}"
    );
    let after = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(format!("{after:?}"), format!("{record:?}"));
    assert!(unlinker.events.try_recv().is_err());
}
