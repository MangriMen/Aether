//! What a plan changes in an instance: which files it takes, which recorded files it drops, and
//! the diff against what is installed.

use std::collections::{HashMap, HashSet};

use super::{
    DownloadEntry, DroppedFile, InstallDiff, InstalledFile, InstalledState, PlannedFile,
    PlannedOnDisk,
};
pub(in super::super) use crate::features::instance::app::{enabled_path, install_path};
use crate::features::instance::{
    ContentPath, ContentType, FileSide, InstallFileEntry, Instance, PackFile, PlanOrigin,
    app::DISABLED_SUFFIX,
};

/// The files an instance gets when nobody chose otherwise ([`is_selected`]).
pub(super) fn select_files(files: Vec<InstallFileEntry>) -> Vec<InstallFileEntry> {
    files.into_iter().filter(is_selected).collect()
}

/// Whether an instance gets the file when nobody chose otherwise.
///
/// Providers never leave files out; the core does: a server-only file is skipped, as every
/// instance here is a client, and an optional file is taken when it is on by default.
pub(in super::super) fn is_selected(file: &InstallFileEntry) -> bool {
    file.side != FileSide::Server
        && file
            .optional
            .as_ref()
            .is_none_or(|optional| optional.default_enabled)
}

/// Whether `instance` was installed from the pack `origin` is a plan of: the same content of the
/// same provider.
pub(in super::super) fn is_pack_of(instance: &Instance, origin: &PlanOrigin) -> bool {
    instance.pack_info.as_ref().is_some_and(|pack_info| {
        pack_info.provider_id == origin.provider_id && pack_info.modpack_id == origin.content_id
    })
}

/// Whether a plan of `origin` may replace or remove the recorded file.
///
/// A file recorded with an owner belongs to that owner only. One without belongs to nobody,
/// except a file whose update info names the plan's provider and content: otherwise an update of
/// a mod recorded without an owner would leave its old version next to the new one.
pub(in super::super) fn is_installed_by(record: &PackFile, origin: &PlanOrigin) -> bool {
    match &record.installed_by {
        Some(installed_by) => installed_by == origin,
        None => record
            .update
            .as_ref()
            .and_then(|update| update.get(&origin.provider_id))
            .is_some_and(|info| info.content_id == origin.content_id),
    }
}

/// Whether the recorded file belongs to another plan than `origin`'s.
pub(super) fn is_of_another_plan(record: &PackFile, origin: &PlanOrigin) -> bool {
    record
        .installed_by
        .as_ref()
        .is_some_and(|installed_by| installed_by != origin)
}

/// The entries a plan of `origin` installs, without its files of a content the user installed
/// on its own: the user's version stays, neither rolled back nor joined by the plan's. A plan of
/// that content itself is the user's choice of a version, and keeps its file. So does a file with
/// an owner: it was planned because the instance lacks it, whatever a record without a file says.
///
/// A file in `chosen` is the user's just as well, whoever its record names as the owner.
///
/// With them, the paths of the user's files the plan's are left out for.
pub(super) fn without_separate_installs(
    entries: Vec<DownloadEntry>,
    records: &HashMap<ContentPath, PackFile>,
    origin: &PlanOrigin,
    chosen: &HashSet<ContentPath>,
) -> (Vec<DownloadEntry>, Vec<ContentPath>) {
    let mut left_out_for = Vec::new();
    let entries = entries
        .into_iter()
        .filter(|entry| {
            let Some(resolved) = &entry.resolved else {
                return true;
            };
            if entry.owner.is_some() || resolved.content_id == origin.content_id {
                return true;
            }

            // More than one when a run was cut short before it removed the old version.
            let before = left_out_for.len();
            for (content_path, _) in records.iter().filter(|(content_path, record)| {
                resolved.is_separate_install(record)
                    || (chosen.contains(*content_path) && resolved.is_content_of(record))
            }) {
                tracing::info!(
                    "\"{}\" left out: \"{content_path}\" is that content, chosen by the user",
                    entry.relative_path
                );
                left_out_for.push(content_path.clone());
            }
            left_out_for.len() == before
        })
        .collect();
    (entries, left_out_for)
}

/// The recorded files the plan removes, sorted: those of `origin` the plan no longer has, and
/// the other versions of the contents it installs, whoever installed them — an instance holds
/// one version of a content.
///
/// A path that differs from a planned one only in case is left alone where the file system
/// ignores case (Windows, macOS): there it is the planned file. So is a path an override
/// writes (`overridden`, as [`override_key`] gives them) while the record is `origin`'s or has no
/// owner: the override puts the file there anew. A record of another plan is not the override's
/// to take (it is left out), so a version of a content it holds is still replaced.
pub(super) fn dropped_paths(
    records: &HashMap<ContentPath, PackFile>,
    origin: &PlanOrigin,
    entries: &[DownloadEntry],
    overridden: &HashSet<String>,
) -> Vec<ContentPath> {
    let planned: HashSet<String> = entries
        .iter()
        .map(|entry| entry.relative_path.file_system_key())
        .collect();
    let replaced = |record: &PackFile| {
        entries.iter().any(|entry| {
            entry
                .resolved
                .as_ref()
                .is_some_and(|resolved| resolved.is_content_of(record))
        })
    };

    let mut dropped: Vec<ContentPath> = records
        .iter()
        .filter(|(content_path, record)| {
            (is_installed_by(record, origin) || replaced(record))
                && !planned.contains(&content_path.file_system_key())
                && !is_overwritten(content_path, record, origin, overridden)
        })
        .map(|(content_path, _)| content_path.clone())
        .collect();

    dropped.sort();
    dropped
}

/// Whether an override of `origin`'s plan (`overridden`, as [`override_key`] gives their paths)
/// writes over the recorded file. One over a file of another plan is left out.
pub(super) fn is_overwritten(
    content_path: &ContentPath,
    record: &PackFile,
    origin: &PlanOrigin,
    overridden: &HashSet<String>,
) -> bool {
    overridden.contains(&override_key(content_path)) && !is_of_another_plan(record, origin)
}

/// The key an override's path is compared under with the recorded ones: as the file system tells
/// paths apart, and for the enabled file when the override is the disabled one.
pub(in super::super) fn override_key(path: &ContentPath) -> String {
    let key = path.file_system_key();
    match key.strip_suffix(DISABLED_SUFFIX) {
        Some(enabled) => enabled.to_owned(),
        None => key,
    }
}

/// Whether the plan's `origin` installed the file of `content_path` disabled.
pub(super) fn is_listed_disabled(
    records: &HashMap<ContentPath, PackFile>,
    origin: &PlanOrigin,
    content_path: &ContentPath,
) -> bool {
    let key = override_key(content_path);
    records.iter().any(|(path, record)| {
        path.file_system_key().ends_with(DISABLED_SUFFIX)
            && override_key(path) == key
            && record.installed_by.as_ref() == Some(origin)
    })
}

/// The key two paths on disk ([`install_path`]) are compared under: as the file system tells paths
/// apart.
fn disk_key(install_path: &str) -> String {
    ContentPath::parse(install_path)
        .map_or_else(|_| install_path.to_owned(), |path| path.file_system_key())
}

/// Whether the file an override writes is recorded as its plan's: a file of a content folder
/// (`mods/x.jar`, not deeper), which is what `list_content` lists and a plan replaces by name.
/// Any other override (a config, a file in a subfolder) is the user's from then on, and so is a
/// disabled one, which stays as the pack shipped it.
pub(super) fn is_recorded_override(path: &ContentPath) -> bool {
    !path.file_system_key().ends_with(DISABLED_SUFFIX) && in_content_folder(path)
}

/// Whether the file is right in a content folder (`mods/x.jar`), not deeper.
pub(in super::super) fn in_content_folder(path: &ContentPath) -> bool {
    let key = path.file_system_key();
    let mut segments = key.split('/');
    let (Some(folder), Some(_), None) = (segments.next(), segments.next(), segments.next()) else {
        return false;
    };

    ContentType::iterator().any(|content_type| content_type.get_folder() == folder)
}

/// What to download, keep and remove for the plan's `entries` given what the instance has.
pub(super) fn diff_against_installed(
    entries: Vec<DownloadEntry>,
    installed: &InstalledState,
) -> InstallDiff {
    // Written over in place, even when recorded as another version of a planned content.
    let enabled_by_user: HashSet<&ContentPath> = installed
        .planned
        .values()
        .filter_map(|on_disk| on_disk.enabled_by_user.as_ref())
        .collect();
    // Dropped by name only: the pack lists the file disabled now, or no longer so, and the planned
    // one is what is there. Or the user has put their file where the pack's was, under a path that
    // differs in case or in the suffix.
    let in_place: HashSet<String> = installed
        .planned
        .values()
        .map(|on_disk| &on_disk.install_path)
        .chain(&installed.separate)
        .map(|install_path| disk_key(install_path))
        .collect();
    let (to_forget, to_remove) = installed
        .dropped
        .iter()
        .filter(|dropped| !enabled_by_user.contains(&dropped.content_path))
        .partition::<Vec<_>, _>(|dropped| {
            in_place.contains(&disk_key(&install_path(
                &dropped.content_path,
                dropped.disabled,
            )))
        });
    let paths = |dropped: Vec<&DroppedFile>| -> Vec<ContentPath> {
        dropped
            .into_iter()
            .map(|dropped| dropped.content_path.clone())
            .collect()
    };
    let mut diff = InstallDiff {
        to_remove: paths(to_remove),
        to_forget: paths(to_forget),
        ..InstallDiff::default()
    };

    for entry in entries {
        match installed.planned.get(&entry.relative_path) {
            Some(PlannedOnDisk {
                planned_sha1: Some(sha1),
                enabled_by_user,
                ..
            }) => {
                // Of other bytes: a run cut short had written the file, and not got to its record.
                diff.to_forget.extend(
                    enabled_by_user
                        .iter()
                        .filter(|path| {
                            installed
                                .records
                                .get(*path)
                                .is_some_and(|record| record.hash != *sha1)
                        })
                        .cloned(),
                );
                diff.unchanged.push(InstalledFile {
                    entry,
                    sha1: sha1.clone(),
                });
            }
            // Other bytes at the path: replaced in place, in the state the user left it.
            Some(on_disk) => {
                diff.to_forget.extend(
                    on_disk
                        .enabled_by_user
                        .iter()
                        .filter(|path| installed.records.contains_key(*path))
                        .cloned(),
                );
                diff.to_download.push(PlannedFile {
                    entry,
                    install_path: on_disk.install_path.clone(),
                });
            }
            None => {
                // A new version of a file is in the state the user left the one before.
                let replaces = |is_so: fn(&DroppedFile) -> bool| {
                    entry.resolved.as_ref().is_some_and(|resolved| {
                        installed.dropped.iter().any(|dropped| {
                            is_so(dropped) && resolved.is_content_of(&dropped.record)
                        })
                    })
                };
                let enabled = enabled_path(&entry.relative_path);
                let disabled = if enabled == entry.relative_path {
                    replaces(|dropped| dropped.disabled)
                } else {
                    !replaces(|dropped| dropped.enabled_by_user)
                };

                diff.to_download.push(PlannedFile {
                    install_path: install_path(&enabled, disabled),
                    entry,
                });
            }
        }
    }

    diff
}
