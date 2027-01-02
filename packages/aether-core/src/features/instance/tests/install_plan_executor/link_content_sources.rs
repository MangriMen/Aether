//! Files without a source, linked by their bytes: `LinkContentSourcesUseCase` against a catalog in
//! memory, and what the real executor does with what it recorded.

use std::{
    path::Path,
    sync::{Arc, atomic::Ordering},
    time::Duration,
};

use async_trait::async_trait;
use rstest::rstest;
use tokio::sync::{Notify, Semaphore, mpsc};

use super::{
    cancel::{Bars, plan_end},
    common::*,
    content_dependencies::{Catalog, register, status},
    one_version::{MODMENU, modmenu_entry, modmenu_on_its_own, modmenu_record},
    pack_edits::{pack_instance, try_deliver},
};
use crate::{
    features::{
        events::{
            Event, InstanceEventType, ProgressEventType, ProgressService, ProgressStatus,
            test_support::ChannelEmitter,
        },
        instance::{
            ContentCopies, ContentPath, ContentProvider, ContentProviderRejection, InstallReason,
            InstanceError, InstanceId, InstanceLocks, LinkContentSources,
            LinkContentSourcesUseCase, LinkedContentSources, PackFile, PlanOrigin,
            infra::FsContentFileService,
            tests::hooked_files::{HookedFiles, MoveInHook},
        },
        minecraft::ModLoader,
    },
    shared::limits::IDENTIFY_FILES_TIMEOUT,
};

pub(super) const MOD: &str = "mods/modmenu-v7.jar";
pub(super) const BYTES: &str = "modmenu 7";

/// Holds every look at a file until it is opened.
struct Gate {
    reached: Notify,
    open: Semaphore,
}

impl Gate {
    fn closed() -> Arc<Self> {
        Arc::new(Self {
            reached: Notify::new(),
            open: Semaphore::new(0),
        })
    }

    fn open(&self) {
        self.open.add_permits(1);
    }
}

#[async_trait]
impl MoveInHook for Arc<Gate> {
    async fn before(&self, _: &str, _: &Path) -> Result<(), InstanceError> {
        Ok(())
    }

    async fn before_locate(&self) {
        self.reached.notify_one();
        drop(self.open.acquire().await.unwrap());
    }
}

/// The search in the instance of a fixture, with Modrinth registered.
pub(super) struct Linker {
    pub(super) catalog: Arc<Catalog>,
    /// Open, unless a test closes it.
    gate: Arc<Gate>,
    locks: Arc<InstanceLocks>,
    events: mpsc::UnboundedReceiver<Event>,
    use_case: LinkContentSourcesUseCase,
}

impl Linker {
    pub(super) async fn new(fixture: &Fixture) -> Self {
        let linker = Self::gated(fixture).await;
        linker.gate.open();
        linker
    }

    /// One that reads nothing until the gate is opened.
    async fn gated(fixture: &Fixture) -> Self {
        let catalog = Catalog::new(modrinth_id(), Some("modrinth"));
        catalog.publish(BYTES, MODMENU, "v7");
        catalog.publish("modmenu 9", MODMENU, "v9");
        register(fixture, &catalog).await;

        let gate = Gate::closed();
        let locks = Arc::new(InstanceLocks::new());
        let (tx, events) = mpsc::unbounded_channel();
        let use_case = LinkContentSourcesUseCase::new(
            fixture.registry.clone(),
            Arc::new(FixedSelection(fixture.selected.clone())),
            fixture.instance_storage(),
            fixture.pack_storage.clone(),
            Arc::new(HookedFiles {
                real: FsContentFileService::new(fixture.location_info.clone()),
                hook: gate.clone(),
            }),
            locks.clone(),
            fixture.cancellations.clone(),
            fixture.progress_in_use(),
            Arc::new(ChannelEmitter(tx)),
        );
        Self {
            catalog,
            gate,
            locks,
            events,
            use_case,
        }
    }

    pub(super) async fn link(
        &self,
        content_paths: &[&str],
    ) -> Result<LinkedContentSources, InstanceError> {
        self.use_case
            .execute(LinkContentSources {
                instance_id: instance_id(),
                provider_id: modrinth_id(),
                content_paths: paths(content_paths),
            })
            .await
    }
}

pub(super) fn instance_id() -> InstanceId {
    InstanceId::try_from(INSTANCE_ID).unwrap()
}

pub(super) fn paths(content_paths: &[&str]) -> Vec<ContentPath> {
    content_paths
        .iter()
        .map(|path| ContentPath::parse(path).unwrap())
        .collect()
}

pub(super) fn linked(content_paths: &[&str]) -> LinkedContentSources {
    LinkedContentSources {
        linked: paths(content_paths),
        ..LinkedContentSources::default()
    }
}

/// The record of a file nothing tells the source of.
fn without_source(path: &str, bytes: &str) -> PackFile {
    PackFile::from_hash(file_name(path), sha1_hash(bytes))
}

pub(super) fn others() -> PlanOrigin {
    PlanOrigin {
        provider_id: plugin("other"),
        content_id: "mod-menu".try_into().unwrap(),
    }
}

#[rstest]
#[case::imported(Some((None, Some(InstallReason::Requested))), MOD)]
#[case::without_a_record(None, MOD)]
#[case::disabled(None, "mods/modmenu-v7.jar.disabled")]
#[case::an_override_of_the_pack(Some((Some(pack_of(&plugin("packwiz"))), None)), MOD)]
#[tokio::test]
async fn should_link_files_when_the_provider_knows_their_bytes(
    #[case] recorded: Option<(Option<PlanOrigin>, Option<InstallReason>)>,
    #[case] on_disk: &str,
) {
    let fixture = match &recorded {
        Some((Some(_), _)) => pack_instance().await,
        _ => Fixture::new().await,
    };
    let mut linker = Linker::new(&fixture).await;
    fixture.put(on_disk, BYTES);
    if let Some((installed_by, install_reason)) = recorded.clone() {
        let record = PackFile {
            name: Some("Named by the user".to_owned()),
            installed_by,
            install_reason,
            ..without_source(MOD, BYTES)
        };
        fixture.record(MOD, record).await;
    }

    let sources = linker.link(&[MOD]).await.unwrap();

    assert_eq!(sources, linked(&[MOD]));
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.len(), 1);
    let record = &records[MOD];
    assert_eq!(record.update_provider_id, Some(modrinth_id()));
    assert_eq!(record.update, Some(modrinth_update(MODMENU, "v7")));
    assert_eq!(record.hash, sha1_hash(BYTES));
    if let Some((installed_by, install_reason)) = recorded {
        assert_eq!(record.name.as_deref(), Some("Named by the user"));
        assert_eq!(record.installed_by, installed_by);
        assert_eq!(record.install_reason, install_reason);
    }
    let Ok(Event::Instance(event)) = linker.events.try_recv() else {
        panic!("the instance is not said to have changed");
    };
    assert!(matches!(event.event, InstanceEventType::Edited));
}

#[rstest]
#[case::without_a_pack(false)]
#[case::beside_the_files_of_a_pack(true)]
#[tokio::test]
async fn should_mark_the_file_as_chosen_when_nobody_owns_it(#[case] of_pack: bool) {
    let fixture = if of_pack {
        let fixture = pack_instance().await;
        fixture
            .put_installed("mods/a.jar", "a", Some(pack_of(&plugin("packwiz"))))
            .await;
        fixture
    } else {
        Fixture::new().await
    };
    let linker = Linker::new(&fixture).await;
    fixture.put_installed(MOD, BYTES, None).await;

    linker.link(&[MOD]).await.unwrap();

    let record = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(record.install_reason, Some(InstallReason::Requested));
    assert_eq!(record.installed_by, None);
}

/// Marked, it would never be updated by the pack again.
#[rstest]
#[case::a_pack_that_recorded_no_owners("config/options.txt", None)]
#[case::a_file_the_pack_lists_disabled(
    "mods/modmenu-v7.jar.disabled",
    Some(pack_of(&plugin("packwiz")))
)]
#[tokio::test]
async fn should_not_mark_the_file_as_chosen_when_it_may_be_the_packs(
    #[case] neighbour: &str,
    #[case] installed_by: Option<PlanOrigin>,
) {
    let fixture = pack_instance().await;
    let linker = Linker::new(&fixture).await;
    fixture.put_installed(MOD, BYTES, None).await;
    let record = PackFile {
        installed_by,
        ..without_source(neighbour, BYTES)
    };
    fixture.record(neighbour, record).await;

    let sources = linker.link(&[MOD]).await.unwrap();

    assert_eq!(sources, linked(&[MOD]));
    let record = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(record.install_reason, None);
}

#[tokio::test]
async fn should_record_the_provider_of_the_platform_when_another_one_is_chosen_for_it() {
    let mut fixture = Fixture::new().await;
    let mirror = Catalog::new(plugin("mirror"), Some("modrinth"));
    fixture.selected = Some(mirror.provider_id());
    register(&fixture, &mirror).await;
    let linker = Linker::new(&fixture).await;
    fixture.put(MOD, BYTES);

    linker.link(&[MOD]).await.unwrap();

    let record = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(record.update_provider_id, Some(mirror.provider_id()));
    let update = record.update.as_ref().unwrap();
    assert_eq!(
        update.keys().collect::<Vec<_>>(),
        [&mirror.provider_id()],
        "{update:?}"
    );
}

#[rstest]
#[case::readable(false)]
#[case::with_an_unusable_hash(true)]
#[tokio::test]
async fn should_leave_files_alone_when_they_have_a_source(#[case] unusable_hash: bool) {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    fixture.put(MOD, BYTES);
    let record = PackFile {
        update: Some(modrinth_update(SODIUM, "s1")),
        ..modmenu_record(MOD, BYTES, "v7", others())
    };
    fixture.record(MOD, record.clone()).await;
    if unusable_hash {
        sqlx::query("UPDATE pack_files SET hash = 'bad'")
            .execute(fixture.pack_storage.pool())
            .await
            .unwrap();
    }

    linker.link(&[MOD]).await.unwrap();

    let after = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(after.update, record.update);
    assert_eq!(after.install_reason, record.install_reason);
    // A record that cannot be read tells nothing until it is repaired.
    let asked = linker.catalog.identified.lock().unwrap().len();
    assert_eq!(asked, usize::from(unusable_hash));
}

#[rstest]
#[case::a_dependency(InstallReason::Dependency, None)]
#[case::chosen_by_the_user(InstallReason::Requested, Some(InstallReason::Requested))]
#[tokio::test]
async fn should_record_what_is_on_disk_when_the_record_is_out_of_date(
    #[case] before: InstallReason,
    #[case] after: Option<InstallReason>,
) {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    fixture.put(MOD, BYTES);
    let record = PackFile {
        installed_by: Some(others()),
        install_reason: Some(before),
        ..without_source(MOD, "replaced since")
    };
    fixture.record(MOD, record).await;

    linker.link(&[MOD]).await.unwrap();

    let record = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(record.hash, sha1_hash(BYTES));
    assert_eq!(record.install_reason, after);
}

#[rstest]
#[case::one_is_enabled(
    &[("mods/a.jar", BYTES), ("mods/b.jar.disabled", "modmenu 9")],
    None,
    &["mods/a.jar"],
    &["mods/b.jar"],
)]
#[case::both_are_enabled(
    &[("mods/a.jar", BYTES), ("mods/b.jar", "modmenu 9")],
    None,
    &[],
    &["mods/a.jar", "mods/b.jar"],
)]
#[case::of_the_same_bytes(
    &[("mods/a.jar", BYTES), ("mods/b.jar", BYTES)],
    None,
    &[],
    &["mods/a.jar", "mods/b.jar"],
)]
#[case::linked_before(
    &[("mods/a.jar", BYTES), ("mods/old.jar", "modmenu 9")],
    Some("mods/old.jar"),
    &[],
    &["mods/a.jar"],
)]
#[case::linked_before_and_deleted(
    &[("mods/a.jar", BYTES)],
    Some("mods/old.jar"),
    &["mods/a.jar"],
    &[],
)]
#[tokio::test]
async fn should_link_one_file_when_several_are_of_one_project(
    #[case] on_disk: &[(&str, &str)],
    #[case] recorded: Option<&str>,
    #[case] expected: &[&str],
    #[case] copies: &[&str],
) {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    for (path, bytes) in on_disk {
        fixture.put(path, bytes);
    }
    if let Some(path) = recorded {
        let record = modmenu_record(path, "modmenu 9", "v9", modmenu_on_its_own());
        fixture.record(path, record).await;
    }

    let asked: Vec<_> = on_disk
        .iter()
        .map(|(path, _)| path.trim_end_matches(".disabled"))
        .collect();
    let sources = linker.link(&asked).await.unwrap();

    let mut should_have: Vec<_> = expected.iter().copied().chain(recorded).collect();
    should_have.sort_unstable();
    let copies = (!copies.is_empty()).then(|| ContentCopies {
        linked: paths(&should_have),
        files: paths(copies),
    });
    assert_eq!(
        sources,
        LinkedContentSources {
            copies: copies.into_iter().collect(),
            ..linked(expected)
        }
    );
    let records = fixture.records(INSTANCE_ID).await;
    let mut with_source: Vec<_> = records
        .iter()
        .filter(|(_, record)| record.update_provider_id.is_some())
        .map(|(path, _)| path.as_str())
        .collect();
    with_source.sort_unstable();
    assert_eq!(with_source, should_have);
}

#[tokio::test]
async fn should_report_files_when_they_cannot_be_linked() {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    linker
        .catalog
        .publish_for(ModLoader::NeoForge, "neoforge", SODIUM, "s1");
    fixture.put("mods/unknown.jar", "unknown");
    fixture.put("mods/modmenu.jar.old", BYTES);
    fixture.put("mods/neoforge.jar", "neoforge");

    let sources = linker
        .link(&[
            "mods/unknown.jar",
            "mods/modmenu.jar.old",
            "mods/neoforge.jar",
            "mods/missing.jar",
        ])
        .await
        .unwrap();

    assert_eq!(
        sources,
        LinkedContentSources {
            not_found: paths(&["mods/unknown.jar", "mods/modmenu.jar.old"]),
            other_loader: paths(&["mods/neoforge.jar"]),
            unchecked: paths(&["mods/missing.jar"]),
            ..LinkedContentSources::default()
        }
    );
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
}

#[tokio::test]
async fn should_not_link_a_file_when_it_changed_during_the_search() {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    fixture.put(MOD, BYTES);
    let file = fixture.location_info.instance_dir(&instance_id()).join(MOD);
    *linker.catalog.while_identifying.lock().unwrap() = Some(Box::new(move || {
        std::fs::write(file, "another mod altogether").unwrap();
    }));

    let sources = linker.link(&[MOD]).await.unwrap();

    assert_eq!(
        sources,
        LinkedContentSources {
            unchecked: paths(&[MOD]),
            ..LinkedContentSources::default()
        }
    );
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
}

#[rstest]
#[case::at_the_second_request(false)]
#[case::without_an_answer(true)]
#[tokio::test]
async fn should_link_nothing_when_the_provider_fails(#[case] never_answers: bool) {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    let files: Vec<String> = (0..=100).map(|index| format!("mods/{index}.jar")).collect();
    for path in &files {
        fixture.put(path, path);
        linker.catalog.publish(path, &file_name(path), "v1");
    }
    let asked: Vec<&str> = files.iter().map(String::as_str).collect();

    let result = if never_answers {
        linker.catalog.identify_hangs.store(true, Ordering::SeqCst);
        let wait = async {
            linker.catalog.hanging.notified().await;
            tokio::time::pause();
            tokio::time::advance(IDENTIFY_FILES_TIMEOUT + Duration::from_secs(1)).await;
            tokio::time::resume();
        };
        tokio::join!(linker.link(&asked), wait).0
    } else {
        *linker.catalog.identify_failure.lock().unwrap() = Some(status(503));
        linker
            .catalog
            .identify_failure_after
            .store(1, Ordering::SeqCst);
        linker.link(&asked).await
    };

    assert!(
        matches!(
            result,
            Err(InstanceError::ContentProviderError {
                reason: ContentProviderRejection::Request(_)
            })
        ),
        "{result:?}"
    );
    let requests = linker.catalog.identified.lock().unwrap().len();
    assert_eq!(requests, if never_answers { 1 } else { 2 });
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
}

/// Where the search is when it is called off.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Moment {
    Reading,
    Asking,
    WaitingForTheLock,
}

#[rstest]
#[case(Moment::Reading)]
#[case(Moment::Asking)]
#[case(Moment::WaitingForTheLock)]
#[tokio::test]
async fn should_link_nothing_when_cancelled(#[case] moment: Moment) {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let linker = Linker::gated(&fixture).await;
    fixture.put(MOD, BYTES);
    let answered = Arc::new(Notify::new());
    let mut held = None;
    match moment {
        Moment::Reading => {}
        Moment::Asking => {
            linker.gate.open();
            linker.catalog.identify_hangs.store(true, Ordering::SeqCst);
        }
        Moment::WaitingForTheLock => {
            linker.gate.open();
            held = Some(linker.locks.lock(&instance_id()).await);
            let answered = answered.clone();
            *linker.catalog.while_identifying.lock().unwrap() =
                Some(Box::new(move || answered.notify_one()));
        }
    }

    let cancel = async {
        match moment {
            Moment::Reading => linker.gate.reached.notified().await,
            Moment::Asking => linker.catalog.hanging.notified().await,
            Moment::WaitingForTheLock => {
                answered.notified().await;
                for _ in 0..20 {
                    tokio::task::yield_now().await;
                }
            }
        }
        let bar = bars.plan_bar().await;
        bars.service.cancel_progress(bar).await.unwrap();
        linker.gate.open();
    };
    let result = tokio::time::timeout(Duration::from_secs(5), async {
        tokio::join!(linker.link(&[MOD]), cancel).0
    })
    .await
    .expect("the search goes on");

    assert!(
        matches!(result, Err(InstanceError::Cancelled)),
        "{result:?}"
    );
    drop(held);
    let requests = linker.catalog.identified.lock().unwrap().len();
    assert_eq!(requests, usize::from(moment != Moment::Reading));
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
    let bars = bars.once_all_ended().await;
    assert_eq!(plan_end(&bars).status, ProgressStatus::Cancelled);
}

/// A bar is shown from its first event on, and there may be gigabytes to read before the next.
#[tokio::test]
async fn should_show_the_bar_when_the_search_starts() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let linker = Linker::gated(&fixture).await;
    fixture.put(MOD, BYTES);

    let shown = async {
        linker.gate.reached.notified().await;
        let sent = bars.sent_so_far();
        linker.gate.open();
        sent
    };
    let (result, shown) = tokio::join!(linker.link(&[MOD]), shown);

    result.unwrap();
    let first = shown.first().expect("nothing is shown yet");
    let ProgressEventType::ContentIdentification {
        instance_id: shown_for,
        instance_name,
        file_count,
    } = &first.event
    else {
        panic!("{first:?}");
    };
    assert_eq!(*shown_for, instance_id());
    assert_eq!(instance_name, "Instance");
    assert_eq!(*file_count, 1);
}

/// A file that is open cannot be deleted on Windows.
#[tokio::test]
async fn should_stop_reading_when_the_instance_is_removed() {
    let fixture = Fixture::new().await;
    let linker = Linker::gated(&fixture).await;
    fixture.put(MOD, BYTES);
    let dir = fixture.location_info.instance_dir(&instance_id());

    let removal = async {
        linker.gate.reached.notified().await;
        let id = instance_id();
        let begun = fixture.cancellations.begin_removal(&id);
        tokio::pin!(begun);
        let early = tokio::time::timeout(Duration::from_millis(50), &mut begun).await;
        assert!(early.is_err(), "the removal does not wait for the reading");
        linker.gate.open();
        let _removing = begun.await;
        std::fs::remove_dir_all(&dir).unwrap();
    };
    let (result, ()) = tokio::join!(linker.link(&[MOD]), removal);

    assert!(
        matches!(result, Err(InstanceError::Cancelled)),
        "{result:?}"
    );
    assert!(linker.catalog.identified.lock().unwrap().is_empty());
    assert!(!dir.exists());
}

/// A plugin may ask for the lock while it answers, and the user for the game.
#[tokio::test]
async fn should_not_hold_the_lock_when_the_provider_is_asked() {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    fixture.put(MOD, BYTES);
    linker.catalog.identify_hangs.store(true, Ordering::SeqCst);

    let locked = async {
        linker.catalog.hanging.notified().await;
        linker.locks.try_lock(&instance_id()).is_ok()
    };
    let is_free = tokio::select! {
        result = linker.link(&[MOD]) => panic!("{result:?}"),
        is_free = locked => is_free,
    };

    assert!(is_free);
}

#[tokio::test]
async fn should_refuse_when_the_provider_cannot_identify_files() {
    let fixture = Fixture::new().await;
    let linker = Linker::new(&fixture).await;
    register(&fixture, &Catalog::new(plugin("other"), None)).await;
    fixture.put(MOD, BYTES);

    let result = linker
        .use_case
        .execute(LinkContentSources {
            instance_id: instance_id(),
            provider_id: plugin("other"),
            content_paths: paths(&[MOD]),
        })
        .await;

    assert!(
        matches!(result, Err(InstanceError::UnsupportedOperation { .. })),
        "{result:?}"
    );
}

// ─── What the executor does with a linked file ─────────────────

/// Mod Menu 7 put in by the user and linked. `disabled_by_pack`: over the one the pack lists
/// disabled.
async fn with_linked_modmenu(disabled_by_pack: bool) -> Fixture {
    let fixture = pack_instance().await;
    let linker = Linker::new(&fixture).await;
    let pack = pack_of(&plugin("packwiz"));
    fixture
        .put_installed("mods/a.jar", "a", Some(pack.clone()))
        .await;
    if disabled_by_pack {
        let listed = "mods/modmenu-v7.jar.disabled";
        fixture
            .record(listed, modmenu_record(listed, BYTES, "v7", pack))
            .await;
    }
    fixture.put(MOD, BYTES);

    assert_eq!(linker.link(&[MOD]).await.unwrap(), linked(&[MOD]));
    fixture
}

#[rstest]
#[case::on_its_own(false, modmenu_on_its_own())]
#[case::over_the_one_the_pack_lists_disabled(true, modmenu_on_its_own())]
#[case::by_a_plugin_without_a_platform(false, others())]
#[tokio::test]
async fn should_replace_a_linked_file_when_another_version_is_installed(
    #[case] disabled_by_pack: bool,
    #[case] origin: PlanOrigin,
) {
    let fixture = with_linked_modmenu(disabled_by_pack).await;

    fixture
        .execute_as(existing(vec![modmenu_entry("v9")]), origin.clone())
        .await
        .unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["mods/a.jar", "mods/modmenu-v9.jar"]
    );
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records["mods/modmenu-v9.jar"].installed_by, Some(origin));
}

#[tokio::test]
async fn should_keep_the_linked_file_when_the_pack_brings_that_mod() {
    let fixture = with_linked_modmenu(false).await;
    let a = "https://cdn.example/a.jar";

    let files = vec![hashed(a, "mods/a.jar"), modmenu_entry("v8")];
    try_deliver(&fixture, "v2", files, &[]).await.unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/a.jar", MOD]);
    let record = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(record.update, Some(modrinth_update(MODMENU, "v7")));
}

/// Linking is what lets the pack find the second record of the file, and the user must not lose the
/// mod by it, nor get one disabled twice.
#[rstest]
#[case::enabled("mods/modmenu-v7.jar", "mods/modmenu-v8.jar")]
#[case::disabled("mods/modmenu-v7.jar.disabled", "mods/modmenu-v8.jar.disabled")]
#[tokio::test]
async fn should_keep_the_state_of_the_linked_mod_when_the_pack_updates_the_one_it_lists_disabled(
    #[case] on_disk: &str,
    #[case] expected: &str,
) {
    let fixture = with_linked_modmenu(true).await;
    fixture.remove_file(MOD);
    fixture.put(on_disk, BYTES);

    let listed = identified(
        "https://cdn.example/modmenu-v8.jar",
        "mods/modmenu-v8.jar.disabled",
        "modrinth",
        MODMENU,
        "v8",
    );
    let files = vec![hashed("https://cdn.example/a.jar", "mods/a.jar"), listed];
    try_deliver(&fixture, "v2", files, &[]).await.unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["mods/a.jar", expected]
    );
}

/// Kept for the sake of the linked file, which the override then replaces, the pack's mod would be
/// gone altogether.
#[tokio::test]
async fn should_install_the_packs_mod_when_its_override_takes_the_path_of_the_linked_file() {
    let fixture = with_linked_modmenu(false).await;

    let files = vec![modmenu_entry("v8")];
    try_deliver(&fixture, "v2", files, &[(MOD, "not Mod Menu")])
        .await
        .unwrap();

    let files = fixture.instance_files(INSTANCE_ID);
    assert!(
        files.contains(&"mods/modmenu-v8.jar".to_owned()),
        "{files:?}"
    );
}

#[tokio::test]
async fn should_keep_the_link_when_the_pack_update_has_the_same_override() {
    let fixture = pack_instance().await;
    let linker = Linker::new(&fixture).await;
    try_deliver(&fixture, "v1", vec![], &[(MOD, BYTES)])
        .await
        .unwrap();
    assert_eq!(linker.link(&[MOD]).await.unwrap(), linked(&[MOD]));

    try_deliver(&fixture, "v2", vec![], &[(MOD, BYTES)])
        .await
        .unwrap();

    let record = &fixture.records(INSTANCE_ID).await[MOD];
    assert_eq!(record.update_provider_id, Some(modrinth_id()));
    assert_eq!(record.update, Some(modrinth_update(MODMENU, "v7")));
    assert_eq!(record.installed_by, Some(pack_of(&plugin("packwiz"))));
}
