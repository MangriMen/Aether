//! Turns an [`InstallPlan`] into files in an instance.
//!
//! Phases: check the plan as data ([`select_files`], paths, overrides, who may change the game);
//! resolve every [`ContentSource::ProviderRef`](crate::features::instance::ContentSource::ProviderRef)
//! through the provider chosen for its platform ([`super::platform_provider`]) against the game
//! the target runs once the plan is applied; diff against the instance
//! ([`diff_against_installed`]); download and verify into staging; create or prepare
//! the target; record the files under the plan's [`PlanOrigin`] and move them in; apply the
//! overrides; remove the dropped files.
//!
//! Invariants:
//!
//! * Nothing is written into an instance, nor is one created or moved to another game, before
//!   every file has been resolved, downloaded and verified: a wrong hash or a refused host leaves
//!   the instance as it was. A new instance that fails after it was created is removed again.
//! * An existing instance that fails after that is rolled back ([`Undo`]): every file written
//!   over or removed is first moved aside, so the files, their records and the game are put back
//!   as they were, and the caller may report the instance in the stage it had. Rolling back
//!   rather than marking the instance for repair keeps it launchable, and a plan that keeps
//!   failing (a file held open) cannot lock it out. Should putting a file back fail too, the
//!   backups are kept in the temp directory and the failure is logged.
//! * A run's directories in the temp directory go with it, even when its future is dropped
//!   halfway ([`PlanDirs`]); what a crash leaves is removed on the next start
//!   ([`remove_plan_leftovers`]). Backups holding files are kept either way: they may be the
//!   only copy of a file the run moved aside.
//! * The user may call a run off ([`PlanProgress::unless_cancelled`]) only until it starts on the
//!   target ([`PlanProgress::commit`]): until then nothing is changed, so calling off needs no
//!   rollback. From there on it runs to its end, failing or not.
//! * A file is recorded before it is moved in, dropped files are removed only once the new ones
//!   are in, and a record goes only after its file: a run killed before it could roll back leaves
//!   no file of the origin's without a record, so the next plan of the origin, of whichever
//!   version, removes what it does not have. A record without its file is taken for a file the
//!   user deleted: the next plan of the origin writes it again. The exception are the files a
//!   pack's user may edit and the pack no longer names: their records go before they are settled,
//!   and what the pack delivered there stays remembered until then ([`dropped_files`]).
//! * A run that delivers the pack of an existing instance keeps it as pending there
//!   ([`PendingPack`]) from the moment the target starts to change, so that a run killed after
//!   that is known to be unfinished, and one killed before it is known to have changed nothing.
//! * Only a plan of the pack the instance was installed from may change its game
//!   ([`InstallTarget::Existing::game`](InstallTarget)). A failed update moves the instance back
//!   to its old game, which stays installed.
//!
//! # What an update may touch
//!
//! * **Removed**: a file recorded as installed by the same origin ([`installed_state::is_installed_by`]) whose path
//!   the plan no longer has, and another version of a content the plan installs, whoever
//!   installed it. Files added by hand or by another plan are otherwise never removed. A run that
//!   delivers the pack also takes out the untouched files the pack delivered and no longer names,
//!   recorded or not ([`dropped_files`]).
//! * **Kept**: a planned path already holding the plan's bytes, checked on disk against the plan's
//!   hash (not the possibly stale record). A planned file without a hash is downloaded again.
//! * **Written over**: a planned path holding other bytes; the plan claims its paths. A run that
//!   delivers the pack keeps what the user edited, or a copy of it ([`pack_edits`]).
//! * **Disabled** files stay disabled (`<path>.disabled`), and a new version of a disabled content
//!   under a new path is installed disabled too.
//!
//! An instance never holds two versions of one content: a plan of a content replaces the pack's
//! copy of it and owns the file from then on, while a pack's update leaves out its file of a
//! content the user installed on its own, or holds a file of it recorded as their choice. A file
//! without a recognised content is never taken for another's version.
//!
//! # Files of another content
//!
//! A planned file with an [`owner`](InstallFileEntry::owner) is a dependency of the content the
//! plan is of. It is downloaded, written and rolled back with the plan, but recorded under its
//! own content, as if the user had installed it: the next version of the mod it came with does
//! not take it for a file it no longer has. Whether the instance needs it is settled before the
//! plan gets here ([`ContentDependencies`](super::ContentDependencies)).
//!
//! Why a file is there ([`PackFile::install_reason`]) is told by its entry and recorded as told. Of
//! a pack's files nothing is told; one the pack leaves out for a dependency already there takes
//! that mark away, as the file is now the pack's wish too.
//!
//! # Overrides
//!
//! Files a pack ships as they are ([`plan_overrides`]). They pass the same path checks as planned
//! files, and an archive entry escaping the archive refuses the whole plan before any download.
//! Server sources are skipped, later sources win over earlier ones, and planned files win over
//! overrides. Their count and bytes are bounded over the whole plan, the bytes counted while
//! staging so an archive declaring less than it holds is still refused. Overrides overwrite their
//! paths on every update, but for the files the user edited ([`pack_edits`]). One in a content
//! folder (`mods/x.jar`, not deeper, not disabled) is recorded under the plan's origin, as a
//! planned file is: the next update replaces it, and removes it when the pack drops it, so an
//! instance never holds two versions of a mod the pack ships as an override. An override over a
//! file another plan installed is left out; any other (a config, a nested file, a disabled one)
//! is not recorded, and the record of the plan's own file at such a path goes while the file
//! stays; what the pack delivered there is remembered apart, by which an update removes it
//! ([`dropped_files`]). Overrides are applied before the removals, and their paths are
//! never among them. A pack installed before this was not recorded this way and is not migrated.

use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering},
    },
};

use async_trait::async_trait;
use futures::{StreamExt, TryStreamExt, future::try_join_all};

mod checks;
mod dropped_files;
mod installed_state;
mod pack_edits;
mod resolve;
mod rollback;
mod staging;

use super::{
    file_changes::{FileChanges, InstanceFiles},
    plan_overrides::{self, OverrideFile, StagedOverride},
};
use crate::shared::limits::ContentInstallLimits;
use crate::{
    features::{
        events::{
            CancellableBar, ProgressBarId, ProgressEventType, ProgressService, ProgressServiceExt,
            ProgressStage,
        },
        instance::{
            ContentDownloader, ContentFileService, ContentFileUpdateInfo, ContentId, ContentPath,
            ContentProvider, ContentVersionId, DeliveredFileStorage, FileSide,
            InstallCancellations, InstallFileEntry, InstallPlan, InstallReason, InstallTarget,
            Instance, InstanceError, InstanceId, InstanceStorage, InstanceStorageExt,
            OverrideLocation, PackCopyService, PackFile, PackFileDelivery, PackStorage,
            PendingPack, PlanOrigin, PlatformProviderSelection, ProviderId,
            ResolveInstallPlanParams, ResolveTarget,
            app::{
                CallOff, DISABLED_SUFFIX, DownloadEvent, LocatedContentFile, RegisteredInstall,
                ports::{
                    ChangeInstanceGameUseCasePort, ContentMetadataCache, CreateInstanceUseCasePort,
                    InstallPlanExecutorPort, RemoveInstanceUseCasePort,
                },
            },
        },
        minecraft::{GameDownloadParams, GameVersion, MinecraftInstallService, ModLoader},
        settings::LocationInfo,
    },
    shared::{
        capability::CapabilityRegistry,
        hash::{FileHash, HashAlgorithm, infra::hash_file_hex_async},
        web_url::HttpsUrl,
    },
};
pub(super) use checks::file_key;
use installed_state::{
    diff_against_installed, dropped_paths, enabled_path, is_listed_disabled, is_of_another_plan,
    is_overwritten, is_recorded_override, select_files, without_separate_installs,
};
pub(super) use installed_state::{
    in_content_folder, install_path, is_installed_by, is_pack_of, is_selected, override_key,
};
use pack_edits::{Delivery, is_editable};
pub use staging::remove_plan_leftovers;
pub(super) use staging::{PlanDirs, remove_staging};

/// How many files on disk are hashed at once.
pub(super) const CONCURRENT_HASHES: usize = 8;

pub struct InstallPlanExecutor {
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    platform_selection: Arc<dyn PlatformProviderSelection>,
    instance_storage: Arc<dyn InstanceStorage>,
    create_instance: Arc<dyn CreateInstanceUseCasePort>,
    change_instance_game: Arc<dyn ChangeInstanceGameUseCasePort>,
    minecraft_install: Arc<dyn MinecraftInstallService>,
    content_downloader: Arc<dyn ContentDownloader>,
    content_file_service: Arc<dyn ContentFileService>,
    pack_storage: Arc<dyn PackStorage>,
    delivered_files: Arc<dyn DeliveredFileStorage>,
    pack_copies: Arc<dyn PackCopyService>,
    location_info: Arc<LocationInfo>,
    progress_service: Arc<dyn ProgressService>,
    remove_instance: Arc<dyn RemoveInstanceUseCasePort>,
    metadata_cache: Arc<dyn ContentMetadataCache>,
    limits: ContentInstallLimits,
    cancellations: Arc<InstallCancellations>,
}

/// The progress bar of one run, counted in steps, with a bar under it for each file downloaded.
/// The install of the game of a new instance (or of a new game) goes under it too, with mirrors
/// of the shared downloads it waits on (its Java, its game version). Dropping it completes the
/// bar.
///
/// The user calls the run off from the bar, until [`commit`](Self::commit).
pub struct PlanProgress {
    service: Arc<dyn ProgressService>,
    /// `None` when the bar could not be created: the plan runs without progress.
    bar: Option<ProgressBarId>,
    call_off: CallOff,
    /// The run in the registry of those that work for an instance, when it fills an existing
    /// one: the removal of that instance calls it off.
    _registration: Option<RegisteredInstall>,
    /// What the bar shows, to name it anew (see [`Self::resolve_plan`]).
    event_type: ProgressEventType,
    /// Shared by the bars of the files.
    instance_path: String,
    /// Whether the bar was made visible ([`Self::reveal`]).
    revealed: AtomicBool,
    /// Set by the first [`end`](Self::end): a run ends once, whoever gets to say it first.
    ended: AtomicBool,
    /// Set when a failed run could not undo all it did in an existing instance.
    left_changed: AtomicBool,
    /// Set once the pack is in: how many files were kept as a copy.
    files_to_choose: AtomicUsize,
}

impl PlanProgress {
    /// A run without a bar, for a test double of the executor.
    #[cfg(test)]
    pub(crate) fn without_bar(
        cancel: tokio_util::sync::CancellationToken,
        service: Arc<dyn ProgressService>,
    ) -> Self {
        Self {
            service,
            bar: None,
            call_off: CallOff::new(cancel, None),
            _registration: None,
            event_type: ProgressEventType::PackDownload {
                instance_path: String::new(),
                pack_name: String::new(),
                content_name: None,
                icon: None,
                pack_id: None,
                pack_version: None,
            },
            instance_path: String::new(),
            revealed: AtomicBool::new(true),
            ended: AtomicBool::new(false),
            left_changed: AtomicBool::new(false),
            files_to_choose: AtomicUsize::new(0),
        }
    }

    /// Whether the existing instance of a failed run is as it was before the run.
    pub fn put_back(&self) -> bool {
        !self.left_changed.load(Ordering::Acquire)
    }

    /// The existing instance is not as it was before the run, for all the run knows: the plugin
    /// it was handed over to left it changed.
    pub fn leave_changed(&self) {
        self.left_changed.store(true, Ordering::Release);
    }

    /// In how many files the run, delivering a pack, left the user a choice between theirs and
    /// the pack's.
    pub fn files_to_choose(&self) -> usize {
        self.files_to_choose.load(Ordering::Acquire)
    }

    /// What the caller called the content the run installs.
    fn content_name(&self) -> Option<String> {
        match &self.event_type {
            ProgressEventType::PackDownload { content_name, .. } => content_name.clone(),
            _ => None,
        }
    }

    /// Size the bar once the work is known: three steps per file to download (download, hash,
    /// install), one per override, one to finish.
    ///
    /// `event_type` is what the bar shows from now on: the plan names the instance, which the
    /// bar did not know while the plan was being resolved.
    async fn size_for(&self, event_type: ProgressEventType, to_download: usize, overrides: usize) {
        let Some(bar) = &self.bar else {
            return;
        };
        #[expect(
            clippy::cast_precision_loss,
            reason = "a count of files, far below the precision of an f64"
        )]
        let total = (3 * to_download + overrides + 1) as f64;
        let sized = self
            .service
            .edit_progress(bar, event_type, total, ProgressStage::Downloading)
            .await;
        if let Err(err) = sized {
            tracing::debug!("Failed to send progress: {err}");
        }
        // The edit sends nothing while the bar stands at zero: this shows the stage at once.
        self.service
            .set_progress_stage_safe(bar, ProgressStage::Downloading)
            .await;
    }

    async fn step(&self, stage: ProgressStage) {
        self.advance(1.0, Some(stage)).await;
    }

    /// Move the bar by part of a step.
    async fn advance(&self, steps: f64, stage: Option<ProgressStage>) {
        if let Some(bar) = &self.bar {
            self.service.emit_progress_safe(bar, steps, stage).await;
        }
    }

    async fn set_stage(&self, stage: ProgressStage) {
        if let Some(bar) = &self.bar {
            self.service.set_progress_stage_safe(bar, stage).await;
        }
    }

    /// Resolve the plan of `params` with `provider`, unless the user calls the run off first.
    /// What the provider downloads meanwhile (a pack's archive) is counted in the bar's bytes
    /// and speed, as the files of the plan are later.
    pub async fn resolve_plan(
        &self,
        provider: &dyn ContentProvider,
        params: ResolveInstallPlanParams,
    ) -> Result<InstallPlan, InstanceError> {
        let (sender, mut received) = tokio::sync::mpsc::unbounded_channel::<DownloadEvent>();
        let report = move |event| {
            let _ = sender.send(event);
        };

        let resolving = async {
            let plan = provider.resolve_install_plan(params, &report).await;
            // Closes the channel, which ends the reporting below.
            drop(report);
            plan
        };
        let reporting = async {
            let Some(bar) = &self.bar else {
                return;
            };
            while let Some(event) = received.recv().await {
                match event {
                    DownloadEvent::Named(title) => self.name_new_instance_bar(bar, title).await,
                    DownloadEvent::Expected(bytes) => {
                        self.service.add_progress_bytes_total_safe(bar, bytes).await;
                    }
                    DownloadEvent::Received(bytes) => {
                        self.service.add_progress_bytes_safe(bar, bytes).await;
                    }
                }
            }
        };

        let plan = self
            .unless_cancelled(async { futures::join!(resolving, reporting).0 })
            .await;
        // A provider that never named the pack leaves it to its id.
        self.reveal().await;
        plan
    }

    /// Show the bar: a new bar is not shown until its first event, which this is, so its cancel
    /// button is there while the plan and its refs are resolved.
    async fn reveal(&self) {
        if self.revealed.swap(true, Ordering::AcqRel) {
            return;
        }
        self.set_stage(ProgressStage::Preparing).await;
    }

    /// Caption the bar of a new instance with the pack's `title` instead of its id, as soon as
    /// the provider knows it: before the bar has bytes, which renaming starts over.
    async fn name_new_instance_bar(&self, bar: &ProgressBarId, title: String) {
        let ProgressEventType::PackDownload {
            instance_path,
            content_name,
            icon,
            pack_id,
            pack_version,
            ..
        } = self.event_type.clone()
        else {
            return;
        };
        // An existing instance is captioned by its own name.
        if !instance_path.is_empty() {
            return;
        }
        let event_type = ProgressEventType::PackDownload {
            instance_path,
            pack_name: title,
            content_name,
            icon,
            pack_id,
            pack_version,
        };
        let renamed = self
            .service
            .edit_progress(bar, event_type, 1.0, ProgressStage::Preparing)
            .await;
        if let Err(err) = renamed {
            tracing::debug!("Failed to send progress: {err}");
        }
        self.reveal().await;
    }

    /// The run goes on in a plugin that does the work itself: the bar says so, and shows
    /// neither speed nor steps. What the plugin does cannot be called off from here.
    pub async fn hand_over_to_plugin(&self) {
        if let Some(bar) = &self.bar {
            self.service.close_cancellation_safe(bar).await;
            self.service
                .set_progress_stage_safe(bar, ProgressStage::ByPlugin)
                .await;
        }
    }

    /// Run `work` unless the user calls the run off first: then it is dropped halfway, every
    /// download in it with it, and the run ends as cancelled.
    // Not `async`: that would hold `work`, which is large, twice.
    pub fn unless_cancelled<T>(
        &self,
        work: impl Future<Output = Result<T, InstanceError>>,
    ) -> impl Future<Output = Result<T, InstanceError>> {
        self.call_off.unless_called_off(work)
    }

    /// Pass the point of no return, before anything in the target changes: from here on the
    /// run is not called off. A call that came first ends it as cancelled.
    async fn commit(&self) -> Result<(), InstanceError> {
        if let Some(bar) = &self.bar {
            self.service.close_cancellation_safe(bar).await;
        }
        if self.call_off.is_called_off() {
            return Err(InstanceError::Cancelled);
        }
        Ok(())
    }

    /// Take the last step, or mark the bar as failed or cancelled, by the run's `result`. Called
    /// once the run is over (every download stopped, every file's bar gone), so that no update
    /// writes over the failure.
    ///
    /// Only the first call counts: the bar is started before the plan is resolved, so whoever
    /// ends the run (the executor, or the caller that never got to it) may come second.
    pub async fn end<T>(&self, result: &Result<T, InstanceError>) {
        if self.ended.swap(true, Ordering::AcqRel) {
            return;
        }
        match (result, &self.bar) {
            // On the stage the bar is at: a run handed to a plugin stays so to its end.
            (Ok(_), _) => self.advance(1.0, None).await,
            (Err(InstanceError::Cancelled), Some(bar)) => bar.cancel().await,
            (Err(err), Some(bar)) => bar.fail(err.clone()).await,
            (Err(_), None) => {}
        }
    }

    /// Start the bar of a file to download, captioned with its file name and expecting its size
    /// when that is known. The plan's bar counts the file's bytes through it.
    async fn start_file(&self, entry: &DownloadEntry) -> FileProgress<'_> {
        let bar = match &self.bar {
            Some(parent) => {
                self.service
                    .init_child_progress_safe(
                        parent.id,
                        ProgressEventType::PackFileDownload {
                            instance_path: self.instance_path.clone(),
                            pack_name: entry.relative_path.file_name().to_owned(),
                            icon: None,
                            pack_version: entry
                                .resolved
                                .as_ref()
                                .map_or_default(|resolved| resolved.version.to_string()),
                        },
                        1.0,
                        ProgressStage::Downloading,
                    )
                    .await
            }
            None => None,
        };

        let mut file = FileProgress {
            plan: self,
            bar: CancellableBar::new(bar),
            announced: 0,
        };
        if let Some(size) = entry.size.filter(|size| *size > 0) {
            file.add_bytes_total(size).await;
            file.announced = size;
        }
        file.set_stage(ProgressStage::Downloading).await;
        file
    }
}

/// The bar of one file to download, under the plan's bar. Settled by the result of the file
/// ([`CancellableBar::settle`]); dropped before that — cut short by another file's failure — it
/// ends cancelled.
struct FileProgress<'p> {
    plan: &'p PlanProgress,
    /// Without a bar (it could not be created) the bytes go to the plan's bar directly.
    bar: CancellableBar,
    /// The bytes the file was expected to have.
    announced: u64,
}

impl FileProgress<'_> {
    /// Where the bytes of the file are counted: its own bar, which passes them on to the plan's.
    fn bytes_bar(&self) -> Option<&ProgressBarId> {
        self.bar.bar().or(self.plan.bar.as_ref())
    }

    /// Count `bytes` more as downloaded, for the bytes and speed of the file and the plan.
    async fn add_bytes(&self, bytes: u64) {
        if let Some(bar) = self.bytes_bar() {
            self.plan.service.add_progress_bytes_safe(bar, bytes).await;
        }
    }

    async fn add_bytes_total(&self, bytes: u64) {
        if let Some(bar) = self.bytes_bar() {
            self.plan
                .service
                .add_progress_bytes_total_safe(bar, bytes)
                .await;
        }
    }

    /// Move the file's bar by `share` of the file, and the plan's by as much of its step.
    async fn advance(&self, share: f64) {
        if let Some(bar) = self.bar.bar() {
            self.plan.service.emit_progress_safe(bar, share, None).await;
        }
        self.plan
            .advance(share, Some(ProgressStage::Downloading))
            .await;
    }

    async fn set_stage(&self, stage: ProgressStage) {
        if let Some(bar) = self.bar.bar() {
            self.plan.service.set_progress_stage_safe(bar, stage).await;
        }
    }

    /// Download one file, spreading its *Downloading* step over the bytes as they arrive, so the
    /// bar moves inside a large file. The step adds up to exactly 1 once the file is done:
    /// bytes beyond the expected size move nothing, and a file of unknown size moves the bar
    /// only at its end.
    ///
    /// The bytes expected grow to the bytes downloaded once the file is in, when it had more
    /// than it was expected to (or no known size at all), so that the plan's bar does not end
    /// with more bytes done than expected.
    ///
    /// Every byte is spent from the plan's `budget` as it arrives; the download is dropped the
    /// moment the plan goes over it.
    async fn download(
        &self,
        downloader: &dyn ContentDownloader,
        entry: &DownloadEntry,
        destination: &Path,
        budget: &PlanBudget,
    ) -> Result<u64, InstanceError> {
        let (sender, mut received) = tokio::sync::mpsc::unbounded_channel::<u64>();
        let on_bytes = move |bytes: u64| {
            let _ = sender.send(bytes);
        };

        let transfer = async {
            let result = downloader
                .download(
                    &entry.origin,
                    &entry.url,
                    entry.hash.as_ref(),
                    destination,
                    Some(&on_bytes),
                )
                .await;
            // Closes the channel, which ends the reporting below.
            drop(on_bytes);
            result
        };
        let reporting = async {
            let mut reported = 0.0_f64;
            let mut pending = 0_u64;
            let mut counted = 0_u64;

            while let Some(bytes) = received.recv().await {
                counted += bytes;
                budget.spend(bytes, entry.relative_path.as_str())?;
                self.add_bytes(bytes).await;

                let Some(expected) = entry.size.filter(|size| *size > 0) else {
                    continue;
                };
                pending += bytes;

                // A tenth of a percent of the file at a time: a bar does not need more, and
                // every report is an event for the frontend.
                #[expect(clippy::cast_precision_loss, reason = "a progress fraction")]
                let fraction = pending as f64 / expected as f64;
                if fraction >= 0.001 {
                    let share = fraction.min(1.0 - reported);
                    pending = 0;
                    reported += share;
                    self.advance(share).await;
                }
            }

            Ok((reported, counted))
        };

        // An error of either ends both: a download over the budget is not finished.
        let (size, (reported, counted)) = futures::try_join!(transfer, reporting)?;
        // A downloader that does not report its bytes is counted by the size it returns.
        let uncounted = size.saturating_sub(counted);
        budget.spend(uncounted, entry.relative_path.as_str())?;
        if uncounted > 0 {
            self.add_bytes(uncounted).await;
        }
        let transferred = size.max(counted);
        if transferred > self.announced {
            self.add_bytes_total(transferred - self.announced).await;
        }

        // What the stream did not account for — all of it when the size was unknown.
        let rest = 1.0 - reported;
        if rest > 1e-9 {
            self.advance(rest).await;
        }

        Ok(size)
    }
}

/// The bytes the downloads of one plan may bring in together
/// ([`ContentInstallLimits::max_plan_bytes`]), spent by all of them at once.
struct PlanBudget {
    spent: AtomicU64,
    limit: u64,
}

impl PlanBudget {
    fn new(limit: u64) -> Self {
        Self {
            spent: AtomicU64::new(0),
            limit,
        }
    }

    /// Spend `bytes` of the file at `relative_path`; past the limit, the plan is refused.
    fn spend(&self, bytes: u64, relative_path: &str) -> Result<(), InstanceError> {
        let spent = self
            .spent
            .fetch_add(bytes, Ordering::Relaxed)
            .saturating_add(bytes);
        if spent > self.limit {
            return Err(InstanceError::FileTooLarge {
                path: relative_path.to_owned(),
                size: spent,
                limit: self.limit,
            });
        }
        Ok(())
    }
}

/// What a ref is resolved against: the game version and loader the target runs, or will run.
pub(super) struct TargetGame {
    pub(super) game_version: GameVersion,
    /// `None` for vanilla.
    pub(super) loader: Option<ModLoader>,
}

impl TargetGame {
    pub(super) fn new(game_version: GameVersion, loader: ModLoader) -> Self {
        Self {
            game_version,
            loader: (loader != ModLoader::Vanilla).then_some(loader),
        }
    }

    /// Whether the game loads a mod made for `loaders`. One for no loader known here may run, and
    /// a game without a loader is not told what does.
    pub(super) fn loads_mod_for(&self, loaders: &[ModLoader]) -> bool {
        let Some(loader) = self.loader else {
            return true;
        };
        let also_loads = match loader {
            ModLoader::Quilt => Some(ModLoader::Fabric),
            // The one version where NeoForge was still a drop-in for Forge.
            ModLoader::NeoForge if self.game_version.as_str() == "1.20.1" => Some(ModLoader::Forge),
            _ => None,
        };
        loaders.is_empty()
            || loaders
                .iter()
                .any(|made_for| *made_for == loader || Some(*made_for) == also_loads)
    }
}

/// A planned file once its bytes are known: where they come from, and whose word that is.
#[derive(Debug, Clone, PartialEq)]
struct DownloadEntry {
    relative_path: ContentPath,
    url: HttpsUrl,
    hash: Option<FileHash>,
    /// The provider that supplied `url`: the plan's for a direct source, the resolving
    /// provider's for a ref.
    origin: ProviderId,
    /// Expected size in bytes, when known: what progress inside the file is measured against.
    size: Option<u64>,
    /// What a ref resolved to, or the identity a direct source carries; `None` for a direct
    /// source without one.
    resolved: Option<ResolvedRef>,
    /// Recorded with the file: the plan entry's name, or the one its resolution gave.
    name: Option<String>,
    side: FileSide,
    /// The content the file is recorded under, when it is not the plan's own.
    owner: Option<ContentId>,
    /// Recorded with the file.
    reason: Option<InstallReason>,
}

/// The platform's ids of the file a ref resolved to (or a direct source names), under the
/// provider serving that platform: what the file is recorded with as its update info, and how a
/// new version of a disabled file is recognised.
#[derive(Debug, Clone, PartialEq)]
struct ResolvedRef {
    provider_id: ProviderId,
    content_id: ContentId,
    version: ContentVersionId,
}

impl ResolvedRef {
    /// Whether `record`'s update info names the same content.
    fn is_content_of(&self, record: &PackFile) -> bool {
        record
            .update
            .as_ref()
            .and_then(|update| update.get(&self.provider_id))
            .is_some_and(|info| info.content_id == self.content_id)
    }

    /// Whether `record` is this content as the user installed it on its own: recorded as
    /// installed by a plan of this very content.
    fn is_separate_install(&self, record: &PackFile) -> bool {
        self.is_content_of(record)
            && record
                .installed_by
                .as_ref()
                .is_some_and(|owner| owner.content_id == self.content_id)
    }
}

/// A planned file with where it lands.
#[derive(Debug, Clone, PartialEq)]
struct PlannedFile {
    entry: DownloadEntry,
    /// The path of the entry, or its other state (`<path>.disabled`, or the path without the
    /// suffix the pack ships it with) when the user has it so.
    install_path: String,
}

/// The plan against what the instance has.
#[derive(Debug, Default, PartialEq)]
struct InstallDiff {
    /// Already in the instance byte for byte: not downloaded again, only recorded.
    unchanged: Vec<InstalledFile>,
    to_download: Vec<PlannedFile>,
    /// Content paths of the files the plan's origin installed and the plan no longer has, and of
    /// the other versions of the contents it installs.
    to_remove: Vec<ContentPath>,
    /// Paths whose record goes and file stays: it is the file of a planned path, which the user
    /// has enabled ([`PlannedOnDisk::enabled_by_user`]) or the pack lists in its other state now, or
    /// one of [`Self::separate`], which the user has where the pack's was.
    to_forget: Vec<ContentPath>,
    /// Paths of the files the plan leaves its own out for ([`without_separate_installs`]).
    separate: Vec<ContentPath>,
}

/// What an instance has, as far as one plan is concerned.
#[derive(Debug, Default)]
struct InstalledState {
    /// Every recorded file, by content path.
    records: HashMap<ContentPath, PackFile>,
    /// The planned paths that hold a file.
    planned: HashMap<ContentPath, PlannedOnDisk>,
    /// The files of the plan's origin whose paths the plan no longer has, and the other versions
    /// of the contents it installs ([`dropped_paths`]).
    dropped: Vec<DroppedFile>,
    /// Where the files the plan leaves its own out for are ([`InstallDiff::separate`]), disabled
    /// ones with the suffix.
    separate: Vec<String>,
}

/// The file on disk at a planned path.
#[derive(Debug, Clone)]
struct PlannedOnDisk {
    install_path: String,
    /// The path without the `.disabled` the plan has it with, when the file is there.
    enabled_by_user: Option<ContentPath>,
    /// The sha1 of the file when it is the planned one: it hashes to the plan's hash. `None`
    /// without one. Taken along with that check, as the user may edit the file while the others
    /// download, and their edit must not be recorded as the pack's.
    planned_sha1: Option<FileHash>,
}

/// A file of the plan's origin the plan no longer has, or another version of a content the plan
/// installs.
#[derive(Debug, Clone)]
struct DroppedFile {
    content_path: ContentPath,
    record: PackFile,
    /// Disabled on disk. `false` when the file is gone.
    disabled: bool,
    /// On disk, and enabled by the user though the plan's origin lists it disabled: the record is
    /// the second one of that file, and tells its content once it is linked to a source.
    enabled_by_user: bool,
}

/// A downloaded, verified file waiting in the staging directory.
struct StagedFile {
    file: PlannedFile,
    path: PathBuf,
    /// What the pack storage records it under ([`sha1_of`]).
    sha1: FileHash,
}

/// The overrides of a plan for this side, source by source in the order they are applied,
/// without those a planned file or a later source takes the place of.
struct PlanOverrides {
    sources: Vec<(OverrideLocation, Vec<OverrideFile>)>,
}

impl PlanOverrides {
    /// The paths the overrides write, as [`dropped_paths`] compares them.
    fn overridden_keys(&self) -> HashSet<String> {
        self.sources
            .iter()
            .flat_map(|(_, files)| files)
            .filter_map(|file| ContentPath::parse(&file.relative_path).ok())
            .map(|path| override_key(&path))
            .collect()
    }

    fn file_count(&self) -> usize {
        self.sources.iter().map(|(_, files)| files.len()).sum()
    }
}

/// A planned file now in the instance, as it is recorded.
#[derive(Debug, PartialEq)]
struct InstalledFile {
    entry: DownloadEntry,
    sha1: FileHash,
}

/// A staged file, planned or an override, on its way into the instance.
struct FileToWrite {
    path: ContentPath,
    /// `path`, or its `.disabled` variant.
    install_path: String,
    staged: PathBuf,
    sha1: FileHash,
}

/// What a run puts into its target and takes out of it, all of it at hand.
struct FilesToApply {
    staged: Vec<StagedFile>,
    unchanged: Vec<InstalledFile>,
    overrides: Vec<StagedOverride>,
    to_remove: Vec<ContentPath>,
    to_forget: Vec<ContentPath>,
    separate: Vec<ContentPath>,
    /// The paths of the listed files, chosen or not, and of the overrides this side applies
    /// ([`override_key`]).
    plan_keys: HashSet<String>,
}

/// The staged overrides of a plan against the records of the instance.
#[derive(Default)]
struct OverridesToApply {
    /// Each with the enabled file of the pack's a disabled one takes the place of.
    to_write: Vec<(FileToWrite, Option<ContentPath>)>,
    /// One path for each left out: that of the file another plan installed there.
    skipped: Vec<ContentPath>,
    /// The files to record, by path.
    recorded: Vec<ContentPath>,
    /// Their records, one per path of `recorded`.
    records: Vec<PackFile>,
    /// The records an override takes the file of without being recorded itself.
    unrecorded: Vec<ContentPath>,
}

/// What a run changed in an instance, kept until it is through so that a failure can put an
/// existing instance back as it was.
struct Undo {
    files: FileChanges,
    /// The content paths whose records the run wrote or removed.
    records: Vec<ContentPath>,
    /// The files of the pack the run was the first to remember as on their way.
    pending_files: Vec<PackFileDelivery>,
    /// The instance as it was before the plan moved it to another game.
    game_before: Option<Instance>,
}

impl InstallPlanExecutor {
    // One port per collaborator, wired once in the DI container; a parameter struct would only
    // repeat the field list.
    #[expect(
        clippy::too_many_arguments,
        reason = "one collaborator per argument, wired once in the DI container"
    )]
    pub fn new(
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        platform_selection: Arc<dyn PlatformProviderSelection>,
        instance_storage: Arc<dyn InstanceStorage>,
        create_instance: Arc<dyn CreateInstanceUseCasePort>,
        change_instance_game: Arc<dyn ChangeInstanceGameUseCasePort>,
        minecraft_install: Arc<dyn MinecraftInstallService>,
        content_downloader: Arc<dyn ContentDownloader>,
        content_file_service: Arc<dyn ContentFileService>,
        pack_storage: Arc<dyn PackStorage>,
        delivered_files: Arc<dyn DeliveredFileStorage>,
        pack_copies: Arc<dyn PackCopyService>,
        location_info: Arc<LocationInfo>,
        progress_service: Arc<dyn ProgressService>,
        remove_instance: Arc<dyn RemoveInstanceUseCasePort>,
        metadata_cache: Arc<dyn ContentMetadataCache>,
        limits: ContentInstallLimits,
    ) -> Self {
        Self {
            provider_registry,
            platform_selection,
            instance_storage,
            create_instance,
            change_instance_game,
            minecraft_install,
            content_downloader,
            content_file_service,
            pack_storage,
            delivered_files,
            pack_copies,
            location_info,
            progress_service,
            remove_instance,
            metadata_cache,
            limits,
            cancellations: Arc::default(),
        }
    }

    /// Run under a registry shared with whoever removes instances: removing the instance a run
    /// fills calls the run off, as long as it has not started on the instance.
    #[must_use]
    pub fn with_cancellations(mut self, cancellations: Arc<InstallCancellations>) -> Self {
        self.cancellations = cancellations;
        self
    }

    /// Start the bar of a run for `content_id` in `target`, before its plan is resolved: the
    /// archive of a modpack is downloaded then, which the user may want to call off too. The
    /// bar is named by what is known by now; [`Self::execute_in`] names it by the plan.
    pub async fn begin(
        &self,
        target: &ResolveTarget,
        content_id: &ContentId,
        content_name: Option<String>,
    ) -> PlanProgress {
        let instance = match target {
            ResolveTarget::Existing { instance_id, .. } => Some(instance_id),
            ResolveTarget::New => None,
        };
        self.progress_of(instance, content_id.to_string(), content_id, content_name)
            .await
    }

    pub async fn execute(
        &self,
        plan: InstallPlan,
        origin: PlanOrigin,
    ) -> Result<InstanceId, InstanceError> {
        let progress = match &plan.target {
            InstallTarget::Existing { instance_id, .. } => {
                self.progress_of(Some(instance_id), String::new(), &origin.content_id, None)
                    .await
            }
            InstallTarget::New(new_instance) => {
                let name = new_instance.name.to_string();
                self.progress_of(None, name, &origin.content_id, None).await
            }
        };
        self.execute_in(plan, origin, None, &progress).await
    }

    /// Apply `plan` under `progress`, started by [`Self::begin`]. For `delivers` see
    /// [`InstallPlanExecutorPort::execute_in`].
    pub async fn execute_in(
        &self,
        plan: InstallPlan,
        origin: PlanOrigin,
        delivers: Option<PendingPack>,
        progress: &PlanProgress,
    ) -> Result<InstanceId, InstanceError> {
        progress.reveal().await;
        let result = self.run(plan, origin, delivers, progress).await;
        progress.end(&result).await;
        result
    }

    async fn run(
        &self,
        plan: InstallPlan,
        origin: PlanOrigin,
        delivers: Option<PendingPack>,
        progress: &PlanProgress,
    ) -> Result<InstanceId, InstanceError> {
        let InstallPlan {
            target,
            files,
            overrides,
        } = plan;

        self.check_file_count(files.len())?;
        // Before the choice among them: an optional file left out is still the pack's.
        let mut plan_keys: HashSet<String> = files
            .iter()
            .map(|file| override_key(&file.relative_path))
            .collect();
        let files = select_files(files);
        Self::check_paths(&files)?;
        let game = self.target_game(&target, &origin).await?;

        let overrides = self.check_overrides(overrides, &files).await?;
        plan_keys.extend(overrides.overridden_keys());

        // The bar was started before the refs are resolved and the instance is hashed, so that
        // slow part can be called off too; it is sized once the work is known.
        let (installed, diff) = progress
            .unless_cancelled(self.diff_plan(
                files,
                &target,
                &origin,
                delivers.as_ref(),
                &game,
                &overrides,
            ))
            .await?;
        let event_type = self
            .pack_event(&target, &origin, progress.content_name())
            .await;
        progress
            .size_for(event_type, diff.to_download.len(), overrides.file_count())
            .await;
        let changes = (installed, diff, plan_keys);
        let result = self
            .apply(target, &origin, delivers, changes, overrides, progress)
            .await;
        if matches!(result, Err(InstanceError::Cancelled)) {
            tracing::info!("The user cancelled the install of {origin:?}");
        }

        result
    }

    /// Resolve the plan's refs against `game` and diff the files against what the target has.
    async fn diff_plan(
        &self,
        files: Vec<InstallFileEntry>,
        target: &InstallTarget,
        origin: &PlanOrigin,
        delivers: Option<&PendingPack>,
        game: &TargetGame,
        overrides: &PlanOverrides,
    ) -> Result<(InstalledState, InstallDiff), InstanceError> {
        let entries = self
            .resolve_all_refs(files, &origin.provider_id, game)
            .await?;

        let records = self.records_of(target).await?;
        let overridden = overrides.overridden_keys();
        // Any other plan is of a content the user asks for now: it replaces what they chose before.
        let chosen = match (target, delivers) {
            (InstallTarget::Existing { instance_id, .. }, Some(_)) => {
                self.chosen_by_user(instance_id, origin, &records, &entries, &overridden)
                    .await
            }
            _ => HashSet::new(),
        };
        let (entries, separate) = without_separate_installs(entries, &records, origin, &chosen);
        let installed = self
            .installed_state(target, origin, records, &entries, &separate, &overridden)
            .await?;
        let diff = InstallDiff {
            separate,
            ..diff_against_installed(entries, &installed)
        };
        Ok((installed, diff))
    }

    /// The files of the contents in `entries` the user chose and the pack of `origin` did not
    /// install, as their records tell. A record alone is not enough: the user may have deleted the
    /// file, and the instance would be left without the content. Nor does a file count that an
    /// override is about to write over.
    async fn chosen_by_user(
        &self,
        instance_id: &InstanceId,
        origin: &PlanOrigin,
        records: &HashMap<ContentPath, PackFile>,
        entries: &[DownloadEntry],
        overridden: &HashSet<String>,
    ) -> HashSet<ContentPath> {
        let mut chosen = HashSet::new();
        for (content_path, record) in records {
            let is_chosen = record.install_reason == Some(InstallReason::Requested)
                && record.installed_by.as_ref() != Some(origin)
                && !is_overwritten(content_path, record, origin, overridden)
                && entries
                    .iter()
                    .filter_map(|entry| entry.resolved.as_ref())
                    .any(|resolved| resolved.is_content_of(record));
            if !is_chosen {
                continue;
            }

            match self
                .content_file_service
                .locate_content_file(instance_id, &enabled_path(content_path))
                .await
            {
                Ok(None) => continue,
                Ok(Some(_)) => {}
                Err(err) => {
                    tracing::warn!("\"{content_path}\" of \"{instance_id}\" is kept: {err}");
                }
            }
            chosen.insert(content_path.clone());
        }
        chosen
    }

    /// Download and stage everything, then create or prepare the target and fill it; a
    /// failure after the target was touched discards the new instance or rolls the existing
    /// one back. The run's directories go with it.
    ///
    /// Every file is recorded before it is written (see the invariants of the module).
    async fn apply(
        &self,
        target: InstallTarget,
        origin: &PlanOrigin,
        delivers: Option<PendingPack>,
        (installed, diff, plan_keys): (InstalledState, InstallDiff, HashSet<String>),
        overrides: PlanOverrides,
        progress: &PlanProgress,
    ) -> Result<InstanceId, InstanceError> {
        let dirs = PlanDirs::new(&self.location_info.temp_dir());
        let staging = dirs.staging.clone();
        let mut undo = Undo {
            files: FileChanges::new(dirs.backup_dir.clone()),
            records: Vec::new(),
            pending_files: Vec::new(),
            game_before: None,
        };

        let game = self.game_to_download(&target).await;

        let result = async {
            let (staged, staged_overrides) = self
                .stage(diff.to_download, overrides, game, &staging, progress)
                .await?;
            let created = matches!(target, InstallTarget::New(_));
            self.mark_target_pending(&target, delivers.as_ref()).await?;
            let prepared = self
                .prepare_target(target, delivers.clone(), progress, &mut undo.game_before)
                .await;
            let instance_id = match prepared {
                Ok(instance_id) => instance_id,
                Err(err) => {
                    // Moved to the new game, which could not be installed.
                    if let Some(before) = &undo.game_before {
                        self.roll_back(before.id(), &installed.records, &undo, &err, progress)
                            .await;
                    }
                    return Err(err);
                }
            };
            // An existing instance is registered with the bar ([`Self::progress_of`]); a new one
            // has no id until here. Its removal waits until the run is done writing into it.
            let registration = created.then(|| self.cancellations.register(&instance_id));

            let mut filled = async {
                if let Some(registered) = &registration {
                    self.check_not_removed(&instance_id, registered).await?;
                }
                let files = FilesToApply {
                    staged,
                    unchanged: diff.unchanged,
                    overrides: staged_overrides,
                    to_remove: diff.to_remove,
                    to_forget: diff.to_forget,
                    separate: diff.separate,
                    plan_keys,
                };
                self.fill(
                    &instance_id,
                    origin,
                    delivers.as_ref(),
                    &installed.records,
                    files,
                    progress,
                    &mut undo,
                )
                .await
            }
            .await;

            // Past the point of no return, but what was filled is going away: ending as
            // cancelled keeps the caller from moving a removed instance on.
            if registration
                .as_ref()
                .is_some_and(|registered| registered.token.is_cancelled())
            {
                if let Err(err) = &filled {
                    tracing::debug!("Filling the removed instance \"{instance_id}\" ended: {err}");
                }
                filled = Err(InstanceError::Cancelled);
            }
            // Before `discard_created`: a removal waits for the registered runs, this one too.
            drop(registration);

            if let Err(err) = filled {
                if created {
                    self.discard_created(&instance_id, &err).await;
                } else {
                    self.roll_back(&instance_id, &installed.records, &undo, &err, progress)
                        .await;
                }
                return Err(err);
            }

            Ok(instance_id)
        }
        .await;

        // Removed here, retried, rather than by the guard.
        dirs.disarm();
        // Whatever is left there was never moved into the instance.
        remove_staging(&staging).await;
        if progress.put_back() {
            remove_staging(&undo.files.backup_dir).await;
        } else if undo.files.backup_dir.exists() {
            // Not there when only the game was changed: no file had been moved yet.
            tracing::error!(
                "Files that could not be put back are kept in \"{}\"; the failures logged above \
                 name the backup of each",
                undo.files.backup_dir.display()
            );
        }

        result
    }

    fn files_of<'a>(&'a self, instance_id: &'a InstanceId) -> InstanceFiles<'a> {
        InstanceFiles {
            instance_id,
            content_file_service: self.content_file_service.as_ref(),
            pack_copies: self.pack_copies.as_ref(),
        }
    }

    /// Record the files and put them into the instance, over what `records` say it has; with a
    /// `pack` the run delivers, as [`pack_edits`] tells.
    #[expect(
        clippy::too_many_arguments,
        reason = "the state of one run, handed down from `apply`"
    )]
    async fn fill(
        &self,
        instance_id: &InstanceId,
        origin: &PlanOrigin,
        pack: Option<&PendingPack>,
        records: &HashMap<ContentPath, PackFile>,
        files: FilesToApply,
        progress: &PlanProgress,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        crate::shared::io::infra::create_dir_all(&undo.files.backup_dir)
            .await
            .map_err(InstanceError::storage)?;

        let (planned_files, to_write) = files_to_record(files.staged, files.unchanged);
        let overrides = overrides_to_apply(origin, records, files.overrides)?;

        let mut delivery = match pack {
            Some(pack) => {
                let brought: Vec<(&ContentPath, &FileHash)> = planned_files
                    .iter()
                    .map(|file| (&file.entry.relative_path, &file.sha1))
                    .chain(
                        overrides
                            .to_write
                            .iter()
                            .map(|(file, _)| (&file.path, &file.sha1)),
                    )
                    .collect();
                Some(
                    self.begin_delivery(instance_id, pack, origin, records, &brought, undo)
                        .await?,
                )
            }
            None => None,
        };
        // Before the planned files: one of them may take the path of such a record.
        let left_as_they_are = files.separate.iter().chain(&overrides.skipped);
        self.record_as_shipped(instance_id, records, left_as_they_are, undo)
            .await?;
        self.record_installed(instance_id, origin, records, planned_files, undo)
            .await?;
        self.install_all(instance_id, to_write, delivery.as_mut(), progress, undo)
            .await?;
        // Before the removals: the paths the overrides write are never among them, and a failure
        // here leaves the old files as they were.
        self.apply_overrides(instance_id, overrides, delivery.as_mut(), progress, undo)
            .await?;
        self.remove_dropped(
            instance_id,
            origin,
            records,
            &files.to_remove,
            &files.plan_keys,
            delivery.as_mut(),
            undo,
        )
        .await?;
        self.forget_records(instance_id, &files.to_forget, undo)
            .await?;
        // Last: until then an interrupted run is one whose files are still on their way.
        if let Some(delivery) = &delivery {
            let dropped = self
                .drop_unshipped(
                    instance_id,
                    delivery,
                    &files.plan_keys,
                    records,
                    origin,
                    undo,
                )
                .await;
            self.finish_delivery(instance_id, delivery, &dropped, undo)
                .await?;
            progress
                .files_to_choose
                .store(delivery.copies_kept + dropped.newly_kept, Ordering::Release);
        }
        Ok(())
    }

    /// The game the target is about to run, when it is not installed yet: a new instance's, or
    /// the one an existing instance moves to.
    async fn game_to_download(&self, target: &InstallTarget) -> Option<GameDownloadParams> {
        match target {
            InstallTarget::New(spec) if spec.skip_install_instance != Some(true) => {
                Some(GameDownloadParams {
                    game_version: spec.game_version.clone(),
                    loader: spec.mod_loader,
                    loader_version: spec.loader_version.clone(),
                    java_path: None,
                })
            }
            InstallTarget::Existing {
                instance_id,
                game: Some(game),
            } => {
                let instance = self.instance_storage.get(instance_id).await.ok()?;
                if game.is_run_by(&instance) {
                    return None;
                }
                Some(GameDownloadParams {
                    game_version: game.game_version.clone(),
                    loader: game.mod_loader,
                    loader_version: game.loader_version.clone(),
                    java_path: instance.java_path_override(),
                })
            }
            _ => None,
        }
    }

    /// Download the files (and the game the target is about to run, which is shared, so it
    /// is kept when the run is called off) and stage the overrides into `staging`, then pass the
    /// point of no return ([`PlanProgress::commit`]): nothing in the target has changed until
    /// then.
    async fn stage(
        &self,
        to_download: Vec<PlannedFile>,
        overrides: PlanOverrides,
        game: Option<GameDownloadParams>,
        staging: &Path,
        progress: &PlanProgress,
    ) -> Result<(Vec<StagedFile>, Vec<StagedOverride>), InstanceError> {
        let staged = progress
            .unless_cancelled(self.download_all(to_download, staging, progress))
            .await?;
        if let Some(game) = game {
            // Under the plan's bar, so that the user can call off the largest download of an
            // install while nothing is changed yet; the install of the game then finds it all
            // in place.
            progress.set_stage(ProgressStage::Downloading).await;
            progress
                .unless_cancelled(async {
                    self.minecraft_install
                        .download_game(game, progress.bar.as_ref())
                        .await
                        .map_err(InstanceError::from)
                })
                .await?;
        }
        // Not cut short: the archive is read on a blocking thread, which would go on writing
        // into staging after the run is gone. A call-off waits for it to finish.
        let staged_overrides = plan_overrides::stage_overrides(
            overrides.sources,
            &staging.join("overrides"),
            self.limits.max_override_bytes,
        )
        .await?;
        progress.commit().await?;
        progress.set_stage(ProgressStage::Installing).await;
        Ok((staged, staged_overrides))
    }

    /// Start the bar, of one step until it is sized ([`PlanProgress::size_for`]). Its bytes are
    /// those of the bars under it ([`PlanProgress::start_file`]). `name` captions it until the
    /// plan names the instance, for a new one.
    async fn progress_of(
        &self,
        instance: Option<&InstanceId>,
        name: String,
        content_id: &ContentId,
        content_name: Option<String>,
    ) -> PlanProgress {
        let event_type = self
            .event_of(instance, name, content_id, content_name)
            .await;
        let instance_path = match &event_type {
            ProgressEventType::PackDownload { instance_path, .. } => instance_path.clone(),
            _ => String::new(),
        };
        let (bar, cancel) = self
            .progress_service
            .init_cancellable_progress_safe(event_type.clone(), 1.0, ProgressStage::Preparing)
            .await;
        // Until the run is dropped, so that removing the instance waits for it.
        let registration = instance.map(|instance_id| self.cancellations.register(instance_id));
        let progress = PlanProgress {
            service: self.progress_service.clone(),
            bar,
            call_off: CallOff::new(cancel, registration.as_ref()),
            _registration: registration,
            event_type,
            instance_path,
            revealed: AtomicBool::new(false),
            ended: AtomicBool::new(false),
            left_changed: AtomicBool::new(false),
            files_to_choose: AtomicUsize::new(0),
        };
        // An existing instance is named already. A new one is shown once the provider names the
        // pack, so that the bar does not show the pack's id first.
        if instance.is_some() {
            progress.reveal().await;
        }
        progress
    }

    /// What the bar of a run shows: the instance the plan fills, or `name` for a new one.
    async fn event_of(
        &self,
        instance: Option<&InstanceId>,
        name: String,
        content_id: &ContentId,
        content_name: Option<String>,
    ) -> ProgressEventType {
        let (instance_path, pack_name) = match instance {
            Some(instance_id) => (
                instance_id.to_string(),
                self.instance_storage.get(instance_id).await.map_or_else(
                    |_: InstanceError| content_id.to_string(),
                    |instance| instance.name().to_string(),
                ),
            ),
            None => (String::new(), name),
        };

        ProgressEventType::PackDownload {
            instance_path,
            pack_name,
            content_name,
            icon: None,
            pack_id: Some(content_id.to_string()),
            pack_version: None,
        }
    }

    /// What the bar shows once the plan is known; the name of the content stays as it was told.
    async fn pack_event(
        &self,
        target: &InstallTarget,
        origin: &PlanOrigin,
        content_name: Option<String>,
    ) -> ProgressEventType {
        let (instance, name) = match target {
            InstallTarget::Existing { instance_id, .. } => (Some(instance_id), String::new()),
            InstallTarget::New(new_instance) => (None, new_instance.name.to_string()),
        };
        self.event_of(instance, name, &origin.content_id, content_name)
            .await
    }

    /// Every recorded file of the target, by content path. A new instance has none.
    async fn records_of(
        &self,
        target: &InstallTarget,
    ) -> Result<HashMap<ContentPath, PackFile>, InstanceError> {
        match target {
            InstallTarget::Existing { instance_id, .. } => {
                self.pack_storage.get_pack_files(instance_id).await
            }
            InstallTarget::New(_) => Ok(HashMap::new()),
        }
    }

    /// Read what the target instance has that the plan cares about: besides its `records`, the
    /// files at the planned paths (hashed against the plan), the recorded files the plan drops and
    /// the `separate` ones it leaves its own out for. A new instance has nothing.
    async fn installed_state(
        &self,
        target: &InstallTarget,
        origin: &PlanOrigin,
        records: HashMap<ContentPath, PackFile>,
        entries: &[DownloadEntry],
        separate: &[ContentPath],
        overridden: &HashSet<String>,
    ) -> Result<InstalledState, InstanceError> {
        let InstallTarget::Existing { instance_id, .. } = target else {
            return Ok(InstalledState::default());
        };

        // The futures are collected first: a closure kept inside the stream would make the whole
        // `execute` future fail to be `Send` (rust-lang/rust#102211).
        let lookups: Vec<_> = entries
            .iter()
            .map(|entry| self.planned_on_disk(instance_id, entry, &records))
            .collect();
        let found: Vec<_> = futures::stream::iter(lookups)
            .buffer_unordered(CONCURRENT_HASHES)
            .try_collect()
            .await?;
        let planned = found.into_iter().flatten().collect();

        let mut dropped = Vec::new();
        for content_path in dropped_paths(&records, origin, entries, overridden) {
            let record = records[&content_path].clone();
            let located = self.look_up(instance_id, &content_path).await;
            let is_disabled = located.as_ref().is_some_and(|located| located.disabled);
            dropped.push(DroppedFile {
                disabled: is_disabled,
                enabled_by_user: located.is_some()
                    && !is_disabled
                    && record.installed_by.is_none()
                    && is_listed_disabled(&records, origin, &content_path),
                record,
                content_path,
            });
        }

        let mut separate_on_disk = Vec::with_capacity(separate.len());
        for content_path in separate {
            // The user may have enabled a file recorded disabled.
            let content_path = enabled_path(content_path);
            let located = self.look_up(instance_id, &content_path).await;
            let disabled = located.is_some_and(|located| located.disabled);
            separate_on_disk.push(install_path(&content_path, disabled));
        }

        Ok(InstalledState {
            records,
            planned,
            dropped,
            separate: separate_on_disk,
        })
    }

    async fn planned_on_disk(
        &self,
        instance_id: &InstanceId,
        entry: &DownloadEntry,
        records: &HashMap<ContentPath, PackFile>,
    ) -> Result<Option<(ContentPath, PlannedOnDisk)>, InstanceError> {
        let path = &entry.relative_path;

        // One recorded with an owner is not a file the user enabled: the pack had it enabled
        // itself, and the plan drops it, or it is another plan's.
        let enabled = enabled_path(path);
        let is_enabled_by_user = enabled != *path
            && records
                .get(&enabled)
                .is_none_or(|record| record.installed_by.is_none());
        let located = if is_enabled_by_user {
            self.content_file_service
                .locate_content_file(instance_id, &enabled)
                .await?
                .filter(|located| !located.disabled)
        } else {
            None
        };

        let (located, enabled_by_user) = match located {
            Some(located) => (located, Some(enabled)),
            None => match self
                .content_file_service
                .locate_content_file(instance_id, path)
                .await?
            {
                Some(located) => (located, None),
                None => return Ok(None),
            },
        };

        let planned_sha1 = match &entry.hash {
            Some(hash) => {
                // Before the check: an edit in between fails it.
                let sha1 = sha1_of(&located.path, Some(hash)).await?;
                let hex = hash_file_hex_async(hash.algorithm(), &located.path)
                    .await
                    .map_err(InstanceError::storage)?;
                hash.matches(&hex).then_some(sha1)
            }
            None => None,
        };

        Ok(Some((
            path.clone(),
            PlannedOnDisk {
                install_path: install_path(
                    enabled_by_user.as_ref().unwrap_or(path),
                    located.disabled,
                ),
                enabled_by_user,
                planned_sha1,
            },
        )))
    }

    /// The file of a record as it is on disk. A path that cannot be looked at counts as missing: all
    /// this decides is whether a new version starts disabled.
    async fn look_up(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Option<LocatedContentFile> {
        self.content_file_service
            .locate_content_file(instance_id, content_path)
            .await
            .unwrap_or_else(|err| {
                tracing::warn!("Failed to look at \"{content_path}\" of \"{instance_id}\": {err}");
                None
            })
    }

    /// Download every file into `staging`, concurrently; the shared download semaphore inside
    /// the request client is what bounds it. A file is hashed for its record right after it
    /// lands, in the same task, while the next ones download.
    ///
    /// The first failure cancels the rest: a pack of hundreds of files is not downloaded to the
    /// end only to be refused for one of them.
    ///
    /// The files share one budget of bytes ([`PlanBudget`]). Their declared sizes refuse a plan
    /// too large by its own account before anything is downloaded; the bytes that arrive are
    /// what holds it to the limit.
    async fn download_all(
        &self,
        files: Vec<PlannedFile>,
        staging: &Path,
        progress: &PlanProgress,
    ) -> Result<Vec<StagedFile>, InstanceError> {
        let mut declared: u64 = 0;
        for file in &files {
            declared = declared.saturating_add(file.entry.size.unwrap_or(0));
            if declared > self.limits.max_plan_bytes {
                return Err(InstanceError::FileTooLarge {
                    path: file.entry.relative_path.to_string(),
                    size: declared,
                    limit: self.limits.max_plan_bytes,
                });
            }
        }
        let budget = &PlanBudget::new(self.limits.max_plan_bytes);

        crate::shared::io::infra::create_dir_all(staging)
            .await
            .map_err(InstanceError::storage)?;

        try_join_all(files.into_iter().enumerate().map(|(index, file)| {
            // Named by position: the plan's paths are not flat file names, and two of them may
            // share a file name.
            let path = staging.join(index.to_string());

            async move {
                let entry = &file.entry;
                let file_progress = progress.start_file(entry).await;
                let staged = async {
                    file_progress
                        .download(self.content_downloader.as_ref(), entry, &path, budget)
                        .await?;
                    file_progress.set_stage(ProgressStage::Verifying).await;
                    sha1_of(&path, entry.hash.as_ref()).await
                }
                .await;
                // Once its download and hashing are over.
                file_progress.bar.settle(&staged).await;
                let sha1 = staged?;
                progress.step(ProgressStage::Verifying).await;

                Ok(StagedFile { file, path, sha1 })
            }
        }))
        .await
    }

    /// Keep the pack the plan `delivers` into an existing instance as pending there. A new
    /// instance is created with it.
    async fn mark_target_pending(
        &self,
        target: &InstallTarget,
        delivers: Option<&PendingPack>,
    ) -> Result<(), InstanceError> {
        let (InstallTarget::Existing { instance_id, .. }, Some(pack)) = (target, delivers) else {
            return Ok(());
        };
        // First: once the pack is pending, a world left unfinished is one to go on with.
        if self
            .instance_storage
            .get(instance_id)
            .await?
            .pending_pack
            .is_none()
        {
            self.forget_unfinished_worlds(instance_id).await?;
        }
        self.instance_storage
            .upsert_with(instance_id, |instance| {
                instance.pending_pack = Some(pack.clone());
                Ok(())
            })
            .await
            .map(drop)
    }

    /// The instance to install into: the new one created, or the existing one moved to the game
    /// the plan names (a no-op when it already runs it). `game_before` gets the instance as it was
    /// before that move, to move it back, also when the move fails.
    ///
    /// The game is installed under the plan's bar, with mirrors of the shared downloads it
    /// waits on (its Java, its game version) under the game's bar.
    async fn prepare_target(
        &self,
        target: InstallTarget,
        delivers: Option<PendingPack>,
        progress: &PlanProgress,
        game_before: &mut Option<Instance>,
    ) -> Result<InstanceId, InstanceError> {
        let parent_bar = progress.bar.as_ref();
        match target {
            InstallTarget::Existing { instance_id, game } => {
                if let Some(game) = game {
                    *game_before = Some(self.instance_storage.get(&instance_id).await?);
                    self.change_instance_game
                        .execute(instance_id.clone(), game, parent_bar)
                        .await?;
                }
                Ok(instance_id)
            }
            // A pack's instance is not launchable until the pack is in: the caller moves it
            // to `Installed` after the plan, and a failure removes it (`discard_created`).
            InstallTarget::New(spec) if spec.pack_info.is_some() => {
                self.create_instance
                    .execute_for_pack(spec, delivers.and_then(|pack| pack.version), parent_bar)
                    .await
            }
            InstallTarget::New(spec) => self.create_instance.execute(spec, parent_bar).await,
        }
    }

    /// A removal that came before the run was registered has not waited for it, and may
    /// already be through: nothing is to be written then.
    async fn check_not_removed(
        &self,
        instance_id: &InstanceId,
        registered: &RegisteredInstall,
    ) -> Result<(), InstanceError> {
        if registered.token.is_cancelled() {
            return Err(InstanceError::Cancelled);
        }
        match self.instance_storage.get(instance_id).await {
            Err(InstanceError::NotFound { .. }) => Err(InstanceError::Cancelled),
            found => found.map(drop),
        }
    }

    /// Remove an instance the plan created and could not fill. Half of a new instance is worth
    /// nothing to keep, and a pack's would stay `PackInstalling`, unlaunchable, for good; the
    /// user installs the plan again instead.
    async fn discard_created(&self, instance_id: &InstanceId, err: &InstanceError) {
        tracing::info!("Failed to fill the new instance \"{instance_id}\": {err}. Rolling back");

        if let Err(remove_err) = self.remove_instance.execute(instance_id.clone()).await {
            tracing::error!(
                "Failed to remove instance \"{instance_id}\" during rollback: {remove_err}"
            );
        }
    }

    /// Move the staged files into the instance; for `to_write` see [`files_to_record`]. Over a
    /// file the user edited only as [`Self::deliver_editable`] decides, when the plan delivers
    /// the pack.
    async fn install_all(
        &self,
        instance_id: &InstanceId,
        to_write: Vec<FileToWrite>,
        mut delivery: Option<&mut Delivery>,
        progress: &PlanProgress,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        for file in to_write {
            match delivery.as_deref_mut() {
                Some(delivery) if is_editable(&file.path) => {
                    self.deliver_editable(instance_id, delivery, &file, undo)
                        .await?;
                }
                _ => {
                    self.files_of(instance_id)
                        .put_file(&file.install_path, &file.staged, &mut undo.files)
                        .await?;
                }
            }
            progress.step(ProgressStage::Installing).await;
        }

        Ok(())
    }

    /// Record every planned file as `origin`'s, or as its own content's when it has an owner,
    /// under its content path (never the `.disabled` one, as `list_content` keys them).
    ///
    /// The side is the plan's, and so is the name when the plan has one. Update info, and a name
    /// the plan lacks, are kept from the old record while the bytes are the same, and dropped
    /// with them otherwise; a ref's file gets the update info of what it resolved to.
    async fn record_installed(
        &self,
        instance_id: &InstanceId,
        origin: &PlanOrigin,
        records: &HashMap<ContentPath, PackFile>,
        installed: Vec<InstalledFile>,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        let (paths, files): (Vec<_>, Vec<_>) = installed
            .into_iter()
            .map(|InstalledFile { entry, sha1 }| {
                let same_bytes = records
                    .get(&entry.relative_path)
                    .filter(|record| record.hash == sha1);

                let mut pack_file = recorded_file(
                    origin,
                    &entry.relative_path,
                    entry.name,
                    sha1,
                    entry.side,
                    same_bytes,
                );

                if let Some(content_id) = entry.owner {
                    pack_file.installed_by = Some(PlanOrigin {
                        provider_id: origin.provider_id.clone(),
                        content_id,
                    });
                }
                pack_file.install_reason = entry.reason;

                if let Some(resolved) = entry.resolved {
                    pack_file.update_provider_id = Some(resolved.provider_id.clone());
                    pack_file.update = Some(HashMap::from([(
                        resolved.provider_id,
                        ContentFileUpdateInfo {
                            content_id: resolved.content_id,
                            version: Some(resolved.version),
                        },
                    )]));
                }

                (entry.relative_path, pack_file)
            })
            .unzip();

        if paths.is_empty() {
            return Ok(());
        }

        undo.records.extend(paths.iter().cloned());
        self.pack_storage
            .update_pack_file_many(instance_id, &paths, &files)
            .await
    }

    /// Of the files a pack leaves its own out for (`left_as_they_are`), those the launcher
    /// installed for a mod are no longer there for that alone: the pack ships them too.
    async fn record_as_shipped(
        &self,
        instance_id: &InstanceId,
        records: &HashMap<ContentPath, PackFile>,
        left_as_they_are: impl Iterator<Item = &ContentPath> + Send,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        let (paths, files): (Vec<_>, Vec<_>) = left_as_they_are
            .filter_map(|content_path| {
                let record = records.get(content_path)?;
                (record.install_reason == Some(InstallReason::Dependency)).then(|| {
                    let record = PackFile {
                        install_reason: None,
                        ..record.clone()
                    };
                    (content_path.clone(), record)
                })
            })
            .unzip();
        if paths.is_empty() {
            return Ok(());
        }

        undo.records.extend(paths.iter().cloned());
        self.pack_storage
            .update_pack_file_many(instance_id, &paths, &files)
            .await
    }

    /// Move the overrides into the instance, over whatever is at their paths; a path the user
    /// disabled stays disabled. Over a file the user edited only as [`Self::deliver_editable`]
    /// decides, when the plan delivers the pack.
    async fn apply_overrides(
        &self,
        instance_id: &InstanceId,
        overrides: OverridesToApply,
        mut delivery: Option<&mut Delivery>,
        progress: &PlanProgress,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        let OverridesToApply {
            to_write,
            skipped,
            recorded,
            records,
            unrecorded,
        } = overrides;

        // Before the files, as the planned ones ([`Self::apply`]).
        undo.records.extend(recorded.iter().cloned());
        if !recorded.is_empty() {
            self.pack_storage
                .update_pack_file_many(instance_id, &recorded, &records)
                .await?;
        }

        for _ in &skipped {
            progress.step(ProgressStage::Installing).await;
        }
        for (file, replaced) in to_write {
            if let Some(delivery) = delivery.as_deref_mut()
                && is_editable(&file.path)
            {
                self.deliver_editable(instance_id, delivery, &file, undo)
                    .await?;
                progress.step(ProgressStage::Installing).await;
                continue;
            }

            // The state the user left it in, also when the pack ships it disabled.
            let enabled_path = enabled_path(&file.path);
            let install_path = match self
                .content_file_service
                .locate_content_file(instance_id, &enabled_path)
                .await?
            {
                Some(located) if located.disabled || replaced.is_none() => {
                    install_path(&enabled_path, located.disabled)
                }
                _ => file.install_path,
            };
            let files = self.files_of(instance_id);
            files
                .put_file(&install_path, &file.staged, &mut undo.files)
                .await?;
            progress.step(ProgressStage::Installing).await;
            if let Some(replaced) = replaced {
                files.move_aside(replaced.as_str(), &mut undo.files).await?;
            }
        }

        self.forget_records(instance_id, &unrecorded, undo).await
    }

    /// Remove the records of `content_paths`, whose files stay.
    async fn forget_records(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        if content_paths.is_empty() {
            return Ok(());
        }

        undo.records.extend(content_paths.iter().cloned());
        self.pack_storage
            .remove_pack_file_many(instance_id, content_paths)
            .await
    }

    /// Remove the dropped files — moved aside, enabled or disabled — then their records. A file
    /// that cannot be removed fails the plan before any record goes: dropping its record would
    /// leave an unrecorded copy next to the new version.
    ///
    /// When the plan delivers the pack, the files of its own which the user may edit and it no
    /// longer names only lose their records here, and are settled by [`Self::drop_unshipped`]; a
    /// run cut short in between still knows them as delivered. Another one the user edited is kept
    /// as a copy ([`Self::remove_dropped_editable`]).
    #[expect(
        clippy::too_many_arguments,
        reason = "the state of one run, handed down from `fill`"
    )]
    async fn remove_dropped(
        &self,
        instance_id: &InstanceId,
        origin: &PlanOrigin,
        records: &HashMap<ContentPath, PackFile>,
        content_paths: &[ContentPath],
        plan_keys: &HashSet<String>,
        mut delivery: Option<&mut Delivery>,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        for content_path in content_paths {
            if let Some(delivery) = delivery.as_deref_mut()
                && is_editable(content_path)
            {
                // The pack's own whose path it no longer names are settled with all it no longer
                // has ([`Self::drop_unshipped`]).
                let is_own = records
                    .get(content_path)
                    .is_some_and(|record| is_installed_by(record, origin));
                if !is_own || plan_keys.contains(&override_key(content_path)) {
                    self.remove_dropped_editable(instance_id, delivery, content_path, undo)
                        .await?;
                }
                continue;
            }
            // A file that is gone already counts as removed.
            let files = self.files_of(instance_id);
            if !files
                .move_aside(content_path.as_str(), &mut undo.files)
                .await?
            {
                files
                    .move_aside(&install_path(content_path, true), &mut undo.files)
                    .await?;
            }
        }

        self.forget_records(instance_id, content_paths, undo).await
    }
}

/// What the `staged` overrides do to an instance with these `records`. A file of a content folder
/// is recorded as `origin`'s, so that the next plan of the pack replaces it and removes it when
/// the pack drops it.
///
/// An override over a file another plan installed is left out: that file stays the other's. A
/// record of `origin`'s at a path an override takes without recording (a config) goes, the file
/// stays.
fn overrides_to_apply(
    origin: &PlanOrigin,
    records: &HashMap<ContentPath, PackFile>,
    staged: Vec<StagedOverride>,
) -> Result<OverridesToApply, InstanceError> {
    let by_key: HashMap<String, (&ContentPath, &PackFile)> = records
        .iter()
        .map(|(content_path, record)| (content_path.file_system_key(), (content_path, record)))
        .collect();
    let mut overrides = OverridesToApply::default();

    for StagedOverride {
        relative_path,
        path: staged,
        side,
        sha1,
    } in staged
    {
        // The same rule as when the overrides were checked, as a type from here on.
        let path = ContentPath::parse(&relative_path)?;
        let key = override_key(&path);
        let existing = by_key.get(&key).copied();
        // The pack listed the file disabled before.
        let listed_disabled = by_key.get(&format!("{key}{DISABLED_SUFFIX}")).copied();
        if let Some((owned_path, _)) = [existing, listed_disabled]
            .into_iter()
            .flatten()
            .find(|(_, record)| is_of_another_plan(record, origin))
        {
            tracing::info!(
                "Override \"{path}\" skipped: \"{owned_path}\" is installed by another plan"
            );
            overrides.skipped.push(owned_path.clone());
            continue;
        }

        // An override is never recorded under the disabled path.
        overrides
            .unrecorded
            .extend(listed_disabled.map(|(recorded_path, _)| recorded_path.clone()));

        let mut replaced = None;
        if is_recorded_override(&path) {
            let same_bytes = existing
                .or(listed_disabled)
                .map(|(_, record)| record)
                .filter(|record| record.hash == sha1);
            if let Some((owned_path, _)) = existing
                && *owned_path != path
            {
                overrides.unrecorded.push(owned_path.clone());
            }
            overrides.records.push(recorded_file(
                origin,
                &path,
                None,
                sha1.clone(),
                side,
                same_bytes,
            ));
            overrides.recorded.push(path.clone());
        } else if let Some((recorded_path, record)) = existing {
            let is_owned = record.installed_by.is_some();
            let is_shipped_disabled = path.as_str().ends_with(DISABLED_SUFFIX);
            // The record nobody owns is of a file the user enabled, about to be another one.
            if is_owned || is_shipped_disabled {
                overrides.unrecorded.push(recorded_path.clone());
            }
            // The pack now ships its file disabled: the enabled one it recorded goes, as the
            // removal of a dropped file would have taken it.
            if is_owned && is_shipped_disabled {
                replaced = Some(recorded_path.clone());
            }
        }

        let file = FileToWrite {
            install_path: path.to_string(),
            path,
            staged,
            sha1,
        };
        overrides.to_write.push((file, replaced));
    }

    Ok(overrides)
}

/// Every file of the plan to record, and the staged ones to move in: where each goes in the
/// instance, and where it is now.
fn files_to_record(
    staged: Vec<StagedFile>,
    unchanged: Vec<InstalledFile>,
) -> (Vec<InstalledFile>, Vec<FileToWrite>) {
    let mut files = Vec::with_capacity(staged.len() + unchanged.len());
    let mut to_write = Vec::with_capacity(staged.len());
    for StagedFile { file, path, sha1 } in staged {
        to_write.push(FileToWrite {
            install_path: file.install_path,
            path: file.entry.relative_path.clone(),
            staged: path,
            sha1: sha1.clone(),
        });
        files.push(InstalledFile {
            entry: file.entry,
            sha1,
        });
    }
    files.extend(unchanged);
    (files, to_write)
}

/// A file of `origin`'s as the pack storage records it. The side is the plan's, and so is the
/// name when it has one; update info, and a name the plan lacks, are kept from the old record
/// while the bytes are the same (`same_bytes`).
fn recorded_file(
    origin: &PlanOrigin,
    content_path: &ContentPath,
    name: Option<String>,
    sha1: FileHash,
    side: FileSide,
    same_bytes: Option<&PackFile>,
) -> PackFile {
    PackFile {
        file_name: content_path.file_name().to_owned(),
        name: name.or_else(|| same_bytes.and_then(|record| record.name.clone())),
        hash: sha1,
        download: None,
        option: None,
        side: Some(side),
        update_provider_id: same_bytes.and_then(|record| record.update_provider_id.clone()),
        update: same_bytes.and_then(|record| record.update.clone()),
        installed_by: Some(origin.clone()),
        install_reason: None,
    }
}

/// The sha1 the pack storage records a file under: `known` when it is one (the file was checked
/// against it), else read from the file.
async fn sha1_of(path: &Path, known: Option<&FileHash>) -> Result<FileHash, InstanceError> {
    match known {
        Some(hash) if hash.algorithm() == HashAlgorithm::Sha1 => Ok(hash.clone()),
        _ => {
            let hex = hash_file_hex_async(HashAlgorithm::Sha1, path)
                .await
                .map_err(InstanceError::storage)?;
            FileHash::new(HashAlgorithm::Sha1, hex).map_err(InstanceError::storage)
        }
    }
}

/// A path as an override is matched against the planned ones: with either separator, in any
/// case — on a case-insensitive file system these are one file.
fn path_key(relative_path: &str) -> String {
    relative_path.replace('\\', "/").to_lowercase()
}

#[async_trait]
impl InstallPlanExecutorPort for InstallPlanExecutor {
    async fn begin(
        &self,
        target: &ResolveTarget,
        content_id: &ContentId,
        content_name: Option<String>,
    ) -> PlanProgress {
        self.begin(target, content_id, content_name).await
    }

    async fn execute(
        &self,
        plan: InstallPlan,
        origin: PlanOrigin,
    ) -> Result<InstanceId, InstanceError> {
        self.execute(plan, origin).await
    }

    async fn execute_in(
        &self,
        plan: InstallPlan,
        origin: PlanOrigin,
        delivers: Option<PendingPack>,
        progress: &PlanProgress,
    ) -> Result<InstanceId, InstanceError> {
        self.execute_in(plan, origin, delivers, progress).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[rstest]
    #[case::its_own("1.21.1", ModLoader::Fabric, &[ModLoader::Forge, ModLoader::Fabric], true)]
    #[case::another("1.21.1", ModLoader::Fabric, &[ModLoader::Forge], false)]
    #[case::fabric_on_quilt("1.21.1", ModLoader::Quilt, &[ModLoader::Fabric], true)]
    #[case::quilt_on_fabric("1.21.1", ModLoader::Fabric, &[ModLoader::Quilt], false)]
    #[case::forge_on_early_neoforge("1.20.1", ModLoader::NeoForge, &[ModLoader::Forge], true)]
    #[case::forge_on_neoforge("1.21.1", ModLoader::NeoForge, &[ModLoader::Forge], false)]
    #[case::not_told("1.21.1", ModLoader::Fabric, &[], true)]
    #[case::vanilla("1.21.1", ModLoader::Vanilla, &[ModLoader::Fabric], true)]
    fn should_tell_which_mods_the_game_loads_when_asked_by_their_loaders(
        #[case] game_version: &'static str,
        #[case] loader: ModLoader,
        #[case] made_for: &[ModLoader],
        #[case] expected: bool,
    ) {
        let game = TargetGame::new(GameVersion::from_static(game_version), loader);

        assert_eq!(game.loads_mod_for(made_for), expected);
    }
}
