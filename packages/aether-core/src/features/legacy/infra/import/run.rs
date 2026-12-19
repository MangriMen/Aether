//! What the coordinator of the legacy import runs its steps with: the marks of the steps in
//! `app_meta`, what a step reports, and the report of a whole run.
//!
//! A step that finished is marked with the version of the app and does not run again. One that
//! failed, or has more to do on a later start, is left unmarked and runs again on the next start;
//! after [`MAX_FAILED_RUNS`] such starts in a row it is given up on: reported, and marked, its
//! files left in the legacy backup. Once every step is marked, the import is marked done
//! ([`LEGACY_IMPORT_KEY`]) and the original legacy files are removed.

use std::{
    future::Future,
    path::{Path, PathBuf},
};

use tracing::{error, info, warn};

use crate::core::domain::error_chain;

use super::super::{LEGACY_IMPORT_KEY, LegacyMarker, quarantine::BACKUP_DIR_NAME};

/// Starts in a row on which a step may fail before it is given up on.
pub const MAX_FAILED_RUNS: u32 = 3;

/// A step of the import. The order they run in is the coordinator's.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LegacyStep {
    /// The move of the instance folders of an old data directory into the one in use.
    Relocate,
    Backup,
    Settings,
    DefaultInstanceSettings,
    AppSettings,
    Credentials,
    Instances,
    Packs,
    Java,
    MetadataCache,
    /// The removal of the original legacy files, once the import is done.
    Finish,
}

impl LegacyStep {
    pub fn name(self) -> &'static str {
        match self {
            Self::Relocate => "relocate",
            Self::Backup => "backup",
            Self::Settings => "settings",
            Self::DefaultInstanceSettings => "default_instance_settings",
            Self::AppSettings => "app_settings",
            Self::Credentials => "credentials",
            Self::Instances => "instances",
            Self::Packs => "packs",
            Self::Java => "java",
            Self::MetadataCache => "metadata_cache",
            Self::Finish => "finish",
        }
    }

    /// What the user would miss when the step does not finish.
    pub fn area(self) -> LegacyArea {
        match self {
            Self::Settings | Self::DefaultInstanceSettings | Self::AppSettings => {
                LegacyArea::Settings
            }
            Self::Credentials => LegacyArea::Accounts,
            Self::Relocate | Self::Instances => LegacyArea::Instances,
            Self::Packs => LegacyArea::Packs,
            Self::Backup | Self::Java | Self::MetadataCache | Self::Finish => LegacyArea::Other,
        }
    }

    fn key(self) -> String {
        format!("{LEGACY_IMPORT_KEY}.{}", self.name())
    }

    fn failures_key(self) -> String {
        format!("{LEGACY_IMPORT_KEY}.{}.failures", self.name())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum LegacyArea {
    Settings,
    Accounts,
    Instances,
    Packs,
    Other,
}

/// A record a step did not take. Its file stays in the legacy backup.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SkippedItem {
    pub path: PathBuf,
    pub reason: String,
}

impl SkippedItem {
    pub fn new(path: impl Into<PathBuf>, reason: impl Into<String>) -> Self {
        Self {
            path: path.into(),
            reason: reason.into(),
        }
    }
}

/// What a step that did not fail did.
#[derive(Debug, Default)]
pub struct StepOutcome {
    pub imported: usize,
    pub skipped: Vec<SkippedItem>,
    /// The step has more to do on a later start: what it needs was not there yet, or a file it
    /// had to delete is still there. It is not marked.
    pub retry: bool,
    /// With `retry`: the step is tried again on every start and never given up on, because what
    /// is left is a file that must not stay (the account tokens in plain text).
    pub retry_always: bool,
}

impl StepOutcome {
    pub fn imported(count: usize) -> Self {
        Self {
            imported: count,
            ..Self::default()
        }
    }

    pub fn skipped(item: SkippedItem) -> Self {
        Self {
            skipped: vec![item],
            ..Self::default()
        }
    }
}

/// A step that failed as a whole on this start.
#[derive(Debug, Clone)]
pub struct FailedStep {
    pub step: LegacyStep,
    pub error: String,
    /// It failed [`MAX_FAILED_RUNS`] starts in a row and is not tried again.
    pub given_up: bool,
}

/// What one run of the import could not do, for the user.
#[derive(Debug, Default)]
pub struct LegacyImportReport {
    pub failed: Vec<FailedStep>,
    pub skipped: Vec<(LegacyStep, SkippedItem)>,
    /// Where the copies of the legacy files are, when there is anything to report.
    pub backup_dir: Option<PathBuf>,
}

impl LegacyImportReport {
    pub fn is_empty(&self) -> bool {
        self.failed.is_empty() && self.skipped.is_empty()
    }
}

/// One run of the import: runs the steps it is given and keeps what they report.
pub struct LegacyImport {
    marker: LegacyMarker,
    version: String,
    /// A step of this run was left unmarked, so the import is not done.
    unfinished: bool,
    report: LegacyImportReport,
}

impl LegacyImport {
    /// `version` is the version of the app, written into the marks.
    pub fn new(marker: LegacyMarker, version: impl Into<String>) -> Self {
        Self {
            marker,
            version: version.into(),
            unfinished: false,
            report: LegacyImportReport::default(),
        }
    }

    /// Whether every step was done on an earlier start.
    pub async fn is_done(&self) -> Result<bool, sqlx::Error> {
        Ok(self.marker.get(LEGACY_IMPORT_KEY).await?.is_some())
    }

    /// Whether `step` is done. A mark that cannot be read counts as missing: the step then runs
    /// again, which its conditional writes make safe.
    pub async fn is_marked(&self, step: LegacyStep) -> bool {
        match self.marker.get(&step.key()).await {
            Ok(value) => value.is_some(),
            Err(err) => {
                warn!(
                    "Failed to read the mark of the legacy {} step: {err}",
                    step.name()
                );
                false
            }
        }
    }

    /// Runs `step` unless it is done, and marks it when it finishes.
    pub async fn run_step<F, Fut, E>(&mut self, step: LegacyStep, run: F)
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = Result<StepOutcome, E>>,
        E: std::error::Error + 'static,
    {
        if self.is_marked(step).await {
            return;
        }

        let mut retry_always = false;
        let (finished, error) = match run().await {
            Ok(outcome) => {
                if outcome.imported > 0 {
                    info!(
                        "Legacy {} step imported {} records",
                        step.name(),
                        outcome.imported
                    );
                }
                for item in outcome.skipped {
                    warn!(
                        path = %item.path.display(),
                        "Legacy {} step skipped a record: {}",
                        step.name(),
                        item.reason
                    );
                    self.report.skipped.push((step, item));
                }
                retry_always = outcome.retry && outcome.retry_always;
                (!outcome.retry, None)
            }
            Err(err) => {
                let error = error_chain(&err);
                error!("Legacy {} step failed: {error}", step.name());
                (false, Some(error))
            }
        };

        if finished {
            self.mark(step).await;
            return;
        }

        if retry_always {
            self.unfinished = true;
            return;
        }

        let given_up = self.count_failed_run(step).await >= MAX_FAILED_RUNS;
        if let Some(error) = error {
            self.report.failed.push(FailedStep {
                step,
                error,
                given_up,
            });
        }
        if given_up {
            warn!(
                "Legacy {} step gave up after {MAX_FAILED_RUNS} starts; its files stay in the backup",
                step.name()
            );
            self.mark(step).await;
        } else {
            self.unfinished = true;
        }
    }

    /// Whether `step` was given up on rather than finished.
    pub async fn gave_up(&self, step: LegacyStep) -> bool {
        self.failed_runs(step).await >= MAX_FAILED_RUNS
    }

    /// Once every step of this run is marked, marks the import done and then runs `cleanup`,
    /// which removes the original legacy files. A cleanup that fails runs again on the next
    /// start; the import does not. When the backup was given up on, the originals are the only
    /// copy and are kept.
    pub async fn finish<F, Fut, E>(&mut self, cleanup: F)
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = Result<(), E>>,
        E: std::error::Error + 'static,
    {
        if self.unfinished {
            return;
        }
        match self.is_done().await {
            Ok(true) => {}
            Ok(false) => {
                if let Err(err) = self.marker.set(LEGACY_IMPORT_KEY, &self.version).await {
                    error!("Failed to mark the legacy import done: {err}");
                    return;
                }
                info!("Legacy import done");
            }
            Err(err) => {
                error!("Failed to read the mark of the legacy import: {err}");
                return;
            }
        }

        if self.is_marked(LegacyStep::Finish).await {
            return;
        }
        if self.gave_up(LegacyStep::Backup).await {
            warn!("Kept the legacy files: there is no backup of them");
        } else if let Err(err) = cleanup().await {
            warn!(
                "Failed to remove the legacy files, retrying on the next start: {}",
                error_chain(&err)
            );
            return;
        }
        self.mark(LegacyStep::Finish).await;
    }

    /// The report of this run, pointing at the newest backup under `root` when there is
    /// anything to report, provided the backup step succeeded: a step that failed or was given up
    /// left no complete copy to point at.
    pub async fn into_report(mut self, root: &Path) -> LegacyImportReport {
        let backed_up =
            self.is_marked(LegacyStep::Backup).await && !self.gave_up(LegacyStep::Backup).await;
        if backed_up && !self.report.is_empty() {
            self.report.backup_dir = latest_backup_dir(root);
        }
        self.report
    }

    async fn mark(&mut self, step: LegacyStep) {
        if let Err(err) = self.marker.set(&step.key(), &self.version).await {
            // Not marked: the step runs again on the next start.
            error!("Failed to mark the legacy {} step done: {err}", step.name());
            self.unfinished = true;
        }
    }

    async fn failed_runs(&self, step: LegacyStep) -> u32 {
        self.marker
            .get(&step.failures_key())
            .await
            .ok()
            .flatten()
            .and_then(|value| value.parse().ok())
            .unwrap_or(0)
    }

    /// Counts a start on which `step` did not finish, and returns how many there were in a row:
    /// a step that finishes is marked and never counted again.
    async fn count_failed_run(&self, step: LegacyStep) -> u32 {
        let runs = self.failed_runs(step).await + 1;
        if let Err(err) = self
            .marker
            .set(&step.failures_key(), &runs.to_string())
            .await
        {
            warn!(
                "Failed to count a failed run of the legacy {} step: {err}",
                step.name()
            );
        }
        runs
    }
}

/// The newest backup under `root`: the names are UTC timestamps, so the greatest is the newest.
fn latest_backup_dir(root: &Path) -> Option<PathBuf> {
    std::fs::read_dir(root.join(BACKUP_DIR_NAME))
        .ok()?
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .map(|entry| entry.path())
        .max()
}

#[cfg(test)]
mod tests {
    use std::convert::Infallible;

    use super::*;

    async fn marker() -> LegacyMarker {
        // One connection: every connection to an in-memory database gets its own copy.
        let pool = sqlx::pool::PoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        crate::core::migrations::run_migrations(&pool)
            .await
            .unwrap();
        LegacyMarker::new(pool)
    }

    /// One start of the app on which the credentials step has to retry. Returns whether the step
    /// is marked afterwards.
    async fn start_with_retrying_step(marker: &LegacyMarker, retry_always: bool) -> bool {
        let mut import = LegacyImport::new(marker.clone(), "0.11.0");
        import
            .run_step(LegacyStep::Credentials, || async move {
                Ok::<_, Infallible>(StepOutcome {
                    retry: true,
                    retry_always,
                    ..StepOutcome::default()
                })
            })
            .await;
        import.is_marked(LegacyStep::Credentials).await
    }

    #[tokio::test]
    async fn should_give_up_a_retrying_step_when_it_retries_too_many_starts_in_a_row() {
        let marker = marker().await;

        for _ in 1..MAX_FAILED_RUNS {
            assert!(!start_with_retrying_step(&marker, false).await);
        }

        assert!(start_with_retrying_step(&marker, false).await);
    }

    #[tokio::test]
    async fn should_never_give_up_a_step_when_it_must_retry_always() {
        let marker = marker().await;

        for _ in 0..=MAX_FAILED_RUNS * 2 {
            assert!(!start_with_retrying_step(&marker, true).await);
        }
    }
}
