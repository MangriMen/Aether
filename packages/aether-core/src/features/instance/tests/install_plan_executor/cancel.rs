//! The user calling a run off from its bar: before the run starts on the target nothing is
//! left of it, after that it runs to its end.
use std::{collections::HashMap, sync::Arc, time::Duration};

use async_trait::async_trait;
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use crate::features::{
    events::{
        CancelState, Event, EventError, ProgressBarId, ProgressBarStorage, ProgressEvent,
        ProgressEventType, ProgressService, ProgressServiceImpl, ProgressStage, ProgressStatus,
        SharedDownload, SharedProgressWait, infra::InMemoryProgressBarStorage,
        test_support::ChannelEmitter,
    },
    instance::{
        ContentId, InstallCancellations, InstallFileEntry, InstallPlan, InstallTarget,
        InstanceError, InstanceId, InstanceName, NewInstance, ResolveTarget,
    },
    minecraft::{GameVersion, ModLoader},
};

use super::common::*;
use crate::features::instance::ResolveInstallPlanParams;

/// The real progress service, put into `fixture`, and what it stores and sends.
pub(super) struct Bars {
    pub(super) service: Arc<ProgressServiceImpl<InMemoryProgressBarStorage>>,
    storage: Arc<InMemoryProgressBarStorage>,
    events: mpsc::UnboundedReceiver<Event>,
}

impl Bars {
    pub(super) fn install(fixture: &mut Fixture) -> Self {
        let (tx, events) = mpsc::unbounded_channel();
        let storage = Arc::new(InMemoryProgressBarStorage::default());
        let service = Arc::new(ProgressServiceImpl::new(
            Arc::new(ChannelEmitter(tx)),
            storage.clone(),
        ));
        fixture.progress_service = Some(service.clone());
        *fixture.create_instance.game_progress.lock().unwrap() = Some(service.clone());
        Self {
            service,
            storage,
            events,
        }
    }

    /// The bar of the run: the one at the top.
    pub(super) async fn plan_bar(&self) -> Uuid {
        let roots: Vec<_> = self
            .storage
            .list()
            .await
            .into_iter()
            .filter(|bar| bar.parent_id.is_none())
            .collect();
        assert_eq!(roots.len(), 1, "{roots:?}");
        roots[0].id
    }

    /// The events sent so far.
    pub(super) fn sent_so_far(&mut self) -> Vec<ProgressEvent> {
        let mut sent = Vec::new();
        while let Ok(event) = self.events.try_recv() {
            if let Event::Progress(event) = event {
                sent.push(event);
            }
        }
        sent
    }

    /// The events of every bar, by bar in the order sent, once no bar is left.
    pub(super) async fn once_all_ended(&mut self) -> HashMap<Uuid, Vec<ProgressEvent>> {
        tokio::time::timeout(Duration::from_secs(5), async {
            while !self.storage.list().await.is_empty() {
                tokio::task::yield_now().await;
            }
        })
        .await
        .expect("bars were left behind");
        for _ in 0..10 {
            tokio::task::yield_now().await;
        }

        let mut by_bar: HashMap<Uuid, Vec<ProgressEvent>> = HashMap::new();
        while let Ok(event) = self.events.try_recv() {
            let Event::Progress(event) = event else {
                continue;
            };
            by_bar.entry(event.progress_bar_id).or_default().push(event);
        }
        by_bar
    }
}

/// The real progress service, with the user calling the run off right before its point of no
/// return, or right after it.
struct CallOffAtClose {
    inner: Arc<dyn ProgressService>,
    before: bool,
    /// Instead of the button, the removal of this instance starts at the first step the run takes
    /// after the point of no return.
    removal_after: Option<(Arc<InstallCancellations>, InstanceId)>,
    closed: std::sync::atomic::AtomicBool,
}

#[async_trait]
impl ProgressService for CallOffAtClose {
    async fn init_progress(
        &self,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> Result<ProgressBarId, EventError> {
        self.inner.init_progress(event_type, total, stage).await
    }
    async fn init_cancellable_progress(
        &self,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> Result<(ProgressBarId, CancellationToken), EventError> {
        self.inner
            .init_cancellable_progress(event_type, total, stage)
            .await
    }
    async fn cancel_progress(&self, progress_bar_id: Uuid) -> Result<(), EventError> {
        self.inner.cancel_progress(progress_bar_id).await
    }
    async fn close_cancellation(&self, progress_bar_id: &ProgressBarId) -> Result<(), EventError> {
        if self.before {
            self.inner.cancel_progress(progress_bar_id.id).await?;
            self.inner.close_cancellation(progress_bar_id).await
        } else if self.removal_after.is_some() {
            self.closed.store(true, std::sync::atomic::Ordering::SeqCst);
            self.inner.close_cancellation(progress_bar_id).await
        } else {
            self.inner.close_cancellation(progress_bar_id).await?;
            self.inner.cancel_progress(progress_bar_id.id).await
        }
    }
    async fn init_child_progress(
        &self,
        parent_id: Uuid,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> Result<ProgressBarId, EventError> {
        self.inner
            .init_child_progress(parent_id, event_type, total, stage)
            .await
    }
    async fn init_shared_progress(
        &self,
        download: SharedDownload,
        total: f64,
        stage: ProgressStage,
    ) -> Result<ProgressBarId, EventError> {
        self.inner
            .init_shared_progress(download, total, stage)
            .await
    }
    async fn wait_on_shared(
        &self,
        waiting: Option<&ProgressBarId>,
        download: SharedDownload,
    ) -> SharedProgressWait {
        self.inner.wait_on_shared(waiting, download).await
    }
    async fn init_or_edit_progress(
        &self,
        progress_bar_id: Option<ProgressBarId>,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> Result<ProgressBarId, EventError> {
        self.inner
            .init_or_edit_progress(progress_bar_id, event_type, total, stage)
            .await
    }
    async fn emit_progress(
        &self,
        progress_bar_id: &ProgressBarId,
        increment_frac: f64,
        stage: Option<ProgressStage>,
    ) -> Result<(), EventError> {
        if let Some((cancellations, instance_id)) = &self.removal_after
            && self.closed.load(std::sync::atomic::Ordering::SeqCst)
        {
            // One poll starts the removal, which fires the token of the run; the removal itself
            // is not waited for.
            let removal = cancellations.begin_removal(instance_id);
            tokio::pin!(removal);
            assert!(futures::poll!(removal).is_pending());
        }
        self.inner
            .emit_progress(progress_bar_id, increment_frac, stage)
            .await
    }
    async fn edit_progress(
        &self,
        progress_bar_id: &ProgressBarId,
        event_type: ProgressEventType,
        total: f64,
        stage: ProgressStage,
    ) -> Result<(), EventError> {
        self.inner
            .edit_progress(progress_bar_id, event_type, total, stage)
            .await
    }
    async fn set_progress_stage(
        &self,
        progress_bar_id: &ProgressBarId,
        stage: ProgressStage,
    ) -> Result<(), EventError> {
        self.inner.set_progress_stage(progress_bar_id, stage).await
    }
    async fn add_progress_bytes(
        &self,
        progress_bar_id: &ProgressBarId,
        bytes: u64,
    ) -> Result<(), EventError> {
        self.inner.add_progress_bytes(progress_bar_id, bytes).await
    }
    async fn add_progress_bytes_total(
        &self,
        progress_bar_id: &ProgressBarId,
        bytes: u64,
    ) -> Result<(), EventError> {
        self.inner
            .add_progress_bytes_total(progress_bar_id, bytes)
            .await
    }
}

impl Bars {
    /// Put the service into `fixture` behind a user calling the run off at its point of no
    /// return: right `before` it, or right after.
    fn call_off_at_close(&self, fixture: &mut Fixture, before: bool) {
        fixture.progress_service = Some(Arc::new(CallOffAtClose {
            inner: self.service.clone(),
            before,
            removal_after: None,
            closed: false.into(),
        }));
    }

    /// Put the service into `fixture` behind the removal of `instance_id` starting right after
    /// the point of no return of the run, at its next step.
    fn remove_after_close(&self, fixture: &mut Fixture, instance_id: &InstanceId) {
        fixture.progress_service = Some(Arc::new(CallOffAtClose {
            inner: self.service.clone(),
            before: false,
            removal_after: Some((fixture.cancellations.clone(), instance_id.clone())),
            closed: false.into(),
        }));
    }
}

fn new_instance_plan(files: Vec<InstallFileEntry>) -> InstallPlan {
    InstallPlan {
        target: InstallTarget::New(NewInstance {
            name: InstanceName::parse("My Pack").unwrap(),
            game_version: GameVersion::from_static("1.20.1"),
            mod_loader: ModLoader::Vanilla,
            loader_version: None,
            icon_path: None,
            cube_seed: None,
            skip_install_instance: Some(true),
            pack_info: None,
        }),
        files,
        overrides: Vec::new(),
    }
}

/// The last event of the run's bar.
pub(super) fn plan_end(bars: &HashMap<Uuid, Vec<ProgressEvent>>) -> &ProgressEvent {
    let roots: Vec<_> = bars
        .values()
        .filter(|events| events[0].parent_id.is_none())
        .collect();
    assert_eq!(roots.len(), 1, "{roots:?}");
    roots[0].last().unwrap()
}

#[tokio::test]
async fn should_create_no_instance_and_leave_no_files_when_cancelled_while_downloading() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let packwiz = plugin("packwiz");
    let run = fixture.execute(
        // One file: a concurrent download's write could land after staging is removed.
        new_instance_plan(vec![direct(
            "https://cdn.example/hang.jar",
            "mods/hang.jar",
        )]),
        &packwiz,
    );
    tokio::pin!(run);
    tokio::select! {
        result = &mut run => panic!("the run cannot end by itself: {result:?}"),
        () = fixture.downloader.hanging.notified() => {}
    }

    let plan_bar = bars.plan_bar().await;
    bars.service.cancel_progress(plan_bar).await.unwrap();
    // A second press, before the run is through, changes nothing.
    bars.service.cancel_progress(plan_bar).await.unwrap();
    let err = tokio::time::timeout(Duration::from_secs(5), run)
        .await
        .expect("the run did not stop")
        .unwrap_err();

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert!(fixture.create_instance.created.lock().unwrap().is_empty());
    assert!(fixture.remove.removed.lock().unwrap().is_empty());
    assert_eq!(
        fixture.instance_files(NEW_INSTANCE_ID),
        Vec::<String>::new()
    );
    assert!(fixture.staging_is_clean());
    let bars = bars.once_all_ended().await;
    assert_eq!(plan_end(&bars).status, ProgressStatus::Cancelled);
    assert!(
        bars.values()
            .all(|events| events.last().unwrap().status == ProgressStatus::Cancelled),
        "{bars:?}"
    );
}

#[tokio::test]
async fn should_leave_the_instance_as_it_was_when_an_update_is_cancelled_while_downloading() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let packwiz = plugin("packwiz");
    fixture
        .put_installed("mods/a.jar", "old", Some(pack_of(&packwiz)))
        .await;
    let records_before = format!("{:?}", fixture.records(INSTANCE_ID).await);
    let run = fixture.execute(
        existing(vec![direct("https://cdn.example/hang.jar", "mods/a.jar")]),
        &packwiz,
    );
    tokio::pin!(run);
    tokio::select! {
        result = &mut run => panic!("the run cannot end by itself: {result:?}"),
        () = fixture.downloader.hanging.notified() => {}
    }

    bars.service
        .cancel_progress(bars.plan_bar().await)
        .await
        .unwrap();
    let err = tokio::time::timeout(Duration::from_secs(5), run)
        .await
        .expect("the run did not stop")
        .unwrap_err();

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/a.jar"]);
    assert_eq!(
        fixture.instance_file(INSTANCE_ID, "mods/a.jar").as_deref(),
        Some("old")
    );
    assert_eq!(
        format!("{:?}", fixture.records(INSTANCE_ID).await),
        records_before
    );
    assert!(fixture.backup_dirs().is_empty());
    assert!(fixture.staging_is_clean());
    assert_eq!(
        plan_end(&bars.once_all_ended().await).status,
        ProgressStatus::Cancelled
    );
}

#[tokio::test]
async fn should_stop_an_update_and_leave_the_instance_when_the_instance_is_removed_while_downloading()
 {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let packwiz = plugin("packwiz");
    fixture
        .put_installed("mods/a.jar", "old", Some(pack_of(&packwiz)))
        .await;
    let run = fixture.execute(
        existing(vec![direct("https://cdn.example/hang.jar", "mods/a.jar")]),
        &packwiz,
    );
    tokio::pin!(run);
    tokio::select! {
        result = &mut run => panic!("the run cannot end by itself: {result:?}"),
        () = fixture.downloader.hanging.notified() => {}
    }

    let id = InstanceId::try_from(INSTANCE_ID).unwrap();
    let removal = fixture.cancellations.begin_removal(&id);
    tokio::pin!(removal);
    let err = tokio::time::timeout(Duration::from_secs(5), async {
        tokio::select! {
            result = &mut run => result.unwrap_err(),
            _ = &mut removal => panic!("the removal came before the run was gone"),
        }
    })
    .await
    .expect("the run did not stop");
    let _removal = tokio::time::timeout(Duration::from_secs(5), removal)
        .await
        .expect("the removal waits for the run for good");

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert_eq!(
        fixture.instance_file(INSTANCE_ID, "mods/a.jar").as_deref(),
        Some("old")
    );
    assert!(fixture.staging_is_clean());
    assert_eq!(
        plan_end(&bars.once_all_ended().await).status,
        ProgressStatus::Cancelled
    );
}

#[tokio::test]
async fn should_create_no_instance_when_called_off_right_before_the_point_of_no_return() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    bars.call_off_at_close(&mut fixture, true);

    let err = fixture
        .execute(
            new_instance_plan(vec![direct("https://cdn.example/a.jar", "mods/a.jar")]),
            &plugin("packwiz"),
        )
        .await
        .unwrap_err();

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert!(fixture.create_instance.created.lock().unwrap().is_empty());
    assert_eq!(
        fixture.instance_files(NEW_INSTANCE_ID),
        Vec::<String>::new()
    );
    assert!(fixture.staging_is_clean());
    assert_eq!(
        plan_end(&bars.once_all_ended().await).status,
        ProgressStatus::Cancelled
    );
}

#[tokio::test]
async fn should_install_everything_when_called_off_past_the_point_of_no_return() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    bars.call_off_at_close(&mut fixture, false);

    fixture
        .execute(
            new_instance_plan(vec![direct("https://cdn.example/a.jar", "mods/a.jar")]),
            &plugin("packwiz"),
        )
        .await
        .unwrap();

    assert_eq!(fixture.create_instance.created.lock().unwrap().len(), 1);
    assert_eq!(fixture.instance_files(NEW_INSTANCE_ID), ["mods/a.jar"]);
    assert!(fixture.staging_is_clean());
    let bars = bars.once_all_ended().await;
    let end = plan_end(&bars);
    assert_eq!(end.status, ProgressStatus::Done);
    assert_eq!(end.cancel, Some(CancelState::Closed));
}

#[tokio::test]
async fn should_install_everything_when_the_instance_is_removed_past_the_point_of_no_return() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let id = InstanceId::try_from(INSTANCE_ID).unwrap();
    bars.remove_after_close(&mut fixture, &id);
    let packwiz = plugin("packwiz");

    fixture
        .execute(
            existing(vec![direct("https://cdn.example/a.jar", "mods/a.jar")]),
            &packwiz,
        )
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/a.jar"]);
    assert!(fixture.staging_is_clean());
    let bars = bars.once_all_ended().await;
    assert_eq!(plan_end(&bars).status, ProgressStatus::Done);
}

/// A new instance has no id when the run starts, so it is registered once it is created.
#[tokio::test]
async fn should_discard_a_new_instance_when_it_is_removed_while_being_filled() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let id = InstanceId::try_from(NEW_INSTANCE_ID).unwrap();
    bars.remove_after_close(&mut fixture, &id);
    *fixture.remove.waits_on.lock().unwrap() = Some(fixture.cancellations.clone());

    let err = fixture
        .execute(
            new_instance_plan(vec![direct("https://cdn.example/a.jar", "mods/a.jar")]),
            &plugin("packwiz"),
        )
        .await
        .unwrap_err();

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert_eq!(*fixture.remove.removed.lock().unwrap(), [NEW_INSTANCE_ID]);
    assert!(fixture.staging_is_clean());
    assert!(fixture.backup_dirs().is_empty());
    assert_eq!(
        plan_end(&bars.once_all_ended().await).status,
        ProgressStatus::Cancelled
    );
}

/// A removal that came before the run was registered does not wait for it.
#[tokio::test]
async fn should_write_nothing_into_a_new_instance_that_is_already_being_removed() {
    let fixture = Fixture::new().await;
    let id = InstanceId::try_from(NEW_INSTANCE_ID).unwrap();
    let _removal = fixture.cancellations.begin_removal(&id).await;

    let err = fixture
        .execute(
            new_instance_plan(vec![direct("https://cdn.example/a.jar", "mods/a.jar")]),
            &plugin("packwiz"),
        )
        .await
        .unwrap_err();

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert_eq!(
        fixture.instance_files(NEW_INSTANCE_ID),
        Vec::<String>::new()
    );
    assert_eq!(*fixture.remove.removed.lock().unwrap(), [NEW_INSTANCE_ID]);
}

#[tokio::test]
async fn should_write_nothing_into_a_new_instance_that_is_already_removed() {
    let mut fixture = Fixture::new().await;
    fixture.new_instance_gone = true;

    let err = fixture
        .execute(
            new_instance_plan(vec![direct("https://cdn.example/a.jar", "mods/a.jar")]),
            &plugin("packwiz"),
        )
        .await
        .unwrap_err();

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert_eq!(
        fixture.instance_files(NEW_INSTANCE_ID),
        Vec::<String>::new()
    );
}

#[tokio::test]
async fn should_download_nothing_when_cancelled_while_resolving_refs() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let modrinth = MockProvider::builtin_modrinth();
    fixture.register(&modrinth).await;
    let packwiz = plugin("packwiz");
    let run = fixture.execute(
        existing(vec![
            provider_ref("modrinth", "hang", "mods/hang.jar"),
            direct("https://cdn.example/a.jar", "mods/a.jar"),
        ]),
        &packwiz,
    );
    tokio::pin!(run);
    tokio::select! {
        result = &mut run => panic!("the run cannot end by itself: {result:?}"),
        () = modrinth.hanging.notified() => {}
    }
    // Listeners see the bar, and its cancel button, while the refs are resolved.
    let shown = bars.sent_so_far();
    assert!(
        shown.iter().any(|event| event.parent_id.is_none()
            && event.stage == ProgressStage::Preparing
            && event.cancel == Some(CancelState::Open)),
        "{shown:?}"
    );

    bars.service
        .cancel_progress(bars.plan_bar().await)
        .await
        .unwrap();
    let err = tokio::time::timeout(Duration::from_secs(5), run)
        .await
        .expect("the run did not stop")
        .unwrap_err();

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert!(fixture.downloaded_urls().is_empty());
    assert_eq!(fixture.instance_files(INSTANCE_ID), Vec::<String>::new());
    assert!(fixture.staging_is_clean());
    assert_eq!(
        plan_end(&bars.once_all_ended().await).status,
        ProgressStatus::Cancelled
    );
}

#[tokio::test]
async fn should_end_the_bar_cancelled_when_cancelled_while_the_plan_is_resolved() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let executor = fixture.executor();
    let progress = executor
        .begin(
            &ResolveTarget::New,
            &ContentId::try_from("pack").unwrap(),
            None,
        )
        .await;
    // Not shown yet: it is shown by the pack's title, which is not known by now.
    let shown = bars.sent_so_far();
    assert!(shown.is_empty(), "{shown:?}");

    let result = {
        let resolving =
            progress.unless_cancelled(std::future::pending::<Result<(), InstanceError>>());
        tokio::pin!(resolving);
        tokio::select! {
            result = &mut resolving => panic!("nothing ends it: {result:?}"),
            () = tokio::task::yield_now() => {}
        }
        bars.service
            .cancel_progress(bars.plan_bar().await)
            .await
            .unwrap();
        tokio::time::timeout(Duration::from_secs(5), resolving)
            .await
            .expect("the resolving did not stop")
    };
    assert!(
        matches!(result, Err(InstanceError::Cancelled)),
        "{result:?}"
    );
    progress.end(&result).await;
    drop(progress);

    assert_eq!(
        plan_end(&bars.once_all_ended().await).status,
        ProgressStatus::Cancelled
    );
}

#[tokio::test]
async fn should_stop_resolving_the_plan_when_the_instance_is_removed_meanwhile() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let executor = fixture.executor();
    let id = InstanceId::try_from(INSTANCE_ID).unwrap();
    let progress = executor
        .begin(
            &ResolveTarget::Existing {
                instance_id: id.clone(),
                game_version: GameVersion::from_static("1.21.1"),
                loader: Some(ModLoader::Fabric),
            },
            &ContentId::try_from("pack").unwrap(),
            None,
        )
        .await;

    let removal = fixture.cancellations.begin_removal(&id);
    tokio::pin!(removal);
    let result = {
        let resolving =
            progress.unless_cancelled(std::future::pending::<Result<(), InstanceError>>());
        tokio::pin!(resolving);
        tokio::time::timeout(Duration::from_secs(5), async {
            tokio::select! {
                result = &mut resolving => result,
                _ = &mut removal => panic!("the removal came before the run was gone"),
            }
        })
        .await
        .expect("the resolving did not stop")
    };
    assert!(
        matches!(result, Err(InstanceError::Cancelled)),
        "{result:?}"
    );

    progress.end(&result).await;
    drop(progress);
    let _removal = tokio::time::timeout(Duration::from_secs(5), removal)
        .await
        .expect("the removal waits for the run for good");
    assert_eq!(
        plan_end(&bars.once_all_ended().await).status,
        ProgressStatus::Cancelled
    );
}

#[tokio::test]
async fn should_end_the_bar_once_when_the_run_and_its_caller_both_end_it() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    fixture.register(&MockProvider::builtin_modrinth()).await;
    let packwiz = plugin("packwiz");
    let executor = fixture.executor();
    let progress = executor
        .begin(
            &ResolveTarget::Existing {
                instance_id: InstanceId::try_from(INSTANCE_ID).unwrap(),
                game_version: GameVersion::from_static("1.21.1"),
                loader: Some(ModLoader::Fabric),
            },
            &ContentId::try_from("pack").unwrap(),
            None,
        )
        .await;

    let result = executor
        .execute_in(
            existing(vec![direct("https://cdn.example/a.jar", "mods/a.jar")]),
            pack_of(&packwiz),
            None,
            &progress,
        )
        .await;
    // What the caller does with whatever the run answered.
    progress.end(&Err::<(), _>(InstanceError::Cancelled)).await;
    drop(progress);

    result.unwrap();
    assert_eq!(
        plan_end(&bars.once_all_ended().await).status,
        ProgressStatus::Done
    );
}

#[tokio::test]
async fn should_count_the_bytes_of_the_bar_when_the_plan_is_resolved_with_a_download() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let provider = MockProvider::builtin_modrinth();
    let executor = fixture.executor();
    let progress = executor
        .begin(
            &ResolveTarget::New,
            &ContentId::try_from("pack").unwrap(),
            None,
        )
        .await;

    progress
        .resolve_plan(
            provider.as_ref(),
            ResolveInstallPlanParams {
                content_id: ContentId::try_from("pack").unwrap(),
                version: None,
                installed_version: None,
                content_type: None,
                target: ResolveTarget::New,
            },
        )
        .await
        .unwrap();

    // Listeners see the bar, and its cancel button, by the title from its first event.
    let shown = bars.sent_so_far();
    let first = shown.first().expect("the bar said nothing");
    assert!(
        matches!(&first.event, ProgressEventType::PackDownload { pack_name, .. } if pack_name == "Cool Pack"),
        "{shown:?}"
    );
    assert!(
        shown
            .iter()
            .any(|event| event.stage == ProgressStage::Preparing
                && event.cancel == Some(CancelState::Open)),
        "{shown:?}"
    );

    let bar = bars.storage.get(bars.plan_bar().await).await.unwrap();
    assert_eq!((bar.bytes_done, bar.bytes_total), (Some(100), Some(100)));
    // Captioned by the pack's title, not its id, and the bytes that came after are kept.
    assert!(
        matches!(&bar.progress_type, ProgressEventType::PackDownload { pack_name, .. } if pack_name == "Cool Pack"),
        "{:?}",
        bar.progress_type
    );
}

#[tokio::test]
async fn should_say_a_plugin_does_the_work_and_stop_the_cancel_when_the_run_is_handed_over() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    let executor = fixture.executor();
    let progress = executor
        .begin(
            &ResolveTarget::New,
            &ContentId::try_from("pack").unwrap(),
            None,
        )
        .await;

    progress.hand_over_to_plugin().await;

    let shown = bars.sent_so_far();
    let last = shown.last().expect("the bar said nothing");
    assert_eq!(last.stage, ProgressStage::ByPlugin, "{shown:?}");
    assert_eq!(last.cancel, Some(CancelState::Closed), "{shown:?}");

    progress.end(&Ok(())).await;

    // To its end: the run is the plugin's.
    let shown = bars.sent_so_far();
    assert!(
        shown
            .iter()
            .all(|event| event.stage == ProgressStage::ByPlugin),
        "{shown:?}"
    );
}

pub(super) fn new_instance_with_a_game_plan() -> InstallPlan {
    let mut plan = new_instance_plan(Vec::new());
    let InstallTarget::New(spec) = &mut plan.target else {
        unreachable!()
    };
    spec.skip_install_instance = None;
    plan
}

#[tokio::test]
async fn should_create_no_instance_when_cancelled_while_the_game_downloads() {
    let mut fixture = Fixture::new().await;
    let mut bars = Bars::install(&mut fixture);
    fixture
        .game_download
        .hangs
        .store(true, std::sync::atomic::Ordering::SeqCst);
    let packwiz = plugin("packwiz");
    let run = fixture.execute(new_instance_with_a_game_plan(), &packwiz);
    tokio::pin!(run);
    tokio::select! {
        result = &mut run => panic!("the run cannot end by itself: {result:?}"),
        () = fixture.game_download.started.notified() => {}
    }

    bars.service
        .cancel_progress(bars.plan_bar().await)
        .await
        .unwrap();
    let err = tokio::time::timeout(Duration::from_secs(5), run)
        .await
        .expect("the run did not stop")
        .unwrap_err();

    assert!(matches!(err, InstanceError::Cancelled), "{err:?}");
    assert!(fixture.create_instance.created.lock().unwrap().is_empty());
    assert!(fixture.remove.removed.lock().unwrap().is_empty());
    assert!(fixture.staging_is_clean());
    let bars = bars.once_all_ended().await;
    assert_eq!(plan_end(&bars).status, ProgressStatus::Cancelled);
}
