//! The one message that tells the user what the legacy import could not do.

use std::fmt::Write as _;

use aether_core::features::legacy::infra::import::{LegacyArea, LegacyImportReport, LegacyStep};

/// Records listed per area; the rest are counted.
const SHOWN_PER_AREA: usize = 5;

const AREAS: [LegacyArea; 5] = [
    LegacyArea::Settings,
    LegacyArea::Accounts,
    LegacyArea::Instances,
    LegacyArea::Packs,
    LegacyArea::Other,
];

/// The text of the dialog, or `None` when there is nothing to tell. English, as every dialog
/// shown before the window is.
pub fn message(report: &LegacyImportReport) -> Option<String> {
    if report.is_empty() {
        return None;
    }

    let mut text = String::from(
        "Aether moved your data from an older version to its new storage, but not all of it.\n",
    );
    for area in AREAS {
        let failed: Vec<_> = report
            .failed
            .iter()
            .filter(|failed| failed.step.area() == area)
            .collect();
        let skipped: Vec<_> = report
            .skipped
            .iter()
            .filter(|(step, _)| step.area() == area)
            .map(|(_, item)| item)
            .collect();
        if failed.is_empty() && skipped.is_empty() {
            continue;
        }

        let _ = writeln!(text, "\n{}:", area_title(area));
        for failed in failed {
            let next = if failed.given_up {
                "Aether stopped trying after several starts."
            } else {
                "Aether tries again on the next start."
            };
            let _ = writeln!(
                text,
                "- {} failed: {}. {next}",
                step_title(failed.step),
                failed.error
            );
        }
        if !skipped.is_empty() {
            let _ = writeln!(text, "- {} not moved:", skipped.len());
            for item in skipped.iter().take(SHOWN_PER_AREA) {
                let _ = writeln!(text, "  {}: {}", item.path.display(), item.reason);
            }
            if skipped.len() > SHOWN_PER_AREA {
                let _ = writeln!(text, "  and {} more", skipped.len() - SHOWN_PER_AREA);
            }
        }
    }

    if let Some(dir) = &report.backup_dir {
        let _ = write!(text, "\nA copy of your old files is in {}.", dir.display());
    }
    text.push_str("\nSee the log for details.");
    Some(text)
}

fn area_title(area: LegacyArea) -> &'static str {
    match area {
        LegacyArea::Settings => "Settings",
        LegacyArea::Accounts => "Accounts",
        LegacyArea::Instances => "Instances",
        LegacyArea::Packs => "Installed content of instances",
        LegacyArea::Other => "Other",
    }
}

fn step_title(step: LegacyStep) -> &'static str {
    match step {
        LegacyStep::Relocate => "Moving the instance folders from the old data folder",
        LegacyStep::Backup => "Copying your old files",
        LegacyStep::Settings => "Moving the launcher settings",
        LegacyStep::DefaultInstanceSettings => "Moving the default game settings",
        LegacyStep::AppSettings => "Moving the window settings",
        LegacyStep::Credentials => "Moving the accounts",
        LegacyStep::Instances => "Moving the instances",
        LegacyStep::Packs => "Moving the content records",
        LegacyStep::Java => "Finding the Java installations",
        LegacyStep::MetadataCache => "Removing the old metadata cache",
        LegacyStep::Finish => "Removing your old files",
    }
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use aether_core::features::legacy::infra::import::{FailedStep, SkippedItem};

    use super::*;

    #[test]
    fn should_list_what_was_not_moved_by_area_with_the_backup_and_the_log() {
        let skipped = (0..7).map(|i| {
            (
                LegacyStep::Instances,
                SkippedItem::new(
                    format!("instances/i{i}/.metadata/instance.json"),
                    "unreadable",
                ),
            )
        });
        let report = LegacyImportReport {
            failed: vec![FailedStep {
                step: LegacyStep::Settings,
                error: "database is locked".to_owned(),
                given_up: false,
            }],
            skipped: skipped.collect(),
            backup_dir: Some(PathBuf::from("legacy-backup/20261219T000000Z")),
        };

        let text = message(&report).unwrap();

        assert!(text.contains(
            "Settings:\n- Moving the launcher settings failed: database is locked. \
             Aether tries again on the next start."
        ));
        assert!(text.contains("Instances:\n- 7 not moved:\n"));
        assert!(text.contains("instances/i4/.metadata/instance.json: unreadable"));
        assert!(
            !text.contains("instances/i5/"),
            "only the first ones are listed"
        );
        assert!(text.contains("  and 2 more"));
        assert!(!text.contains("Accounts"));
        assert!(text.contains(&format!(
            "A copy of your old files is in {}.",
            PathBuf::from("legacy-backup/20261219T000000Z").display()
        )));
        assert!(text.ends_with("See the log for details."));
        assert_eq!(message(&LegacyImportReport::default()), None);
    }
}
