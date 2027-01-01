//! What the removal takes from the instance, and who is left without it, link by link.

use std::collections::{BTreeSet, HashSet};

use super::{ContentRef, Installed, Namespace, VersionRef};
use crate::features::instance::ContentPath;

/// What one file that stays cannot run without.
pub(super) struct Needs {
    /// Its place among the files.
    file: usize,
    pub(super) contents: HashSet<ContentRef>,
    /// The dependencies that name a version alone.
    pub(super) versions: HashSet<VersionRef>,
    /// Whether nothing tells what one of those versions is of.
    pub(super) is_partly_unknown: bool,
}

impl Needs {
    pub(super) fn of(file: usize) -> Self {
        Self {
            file,
            contents: HashSet::new(),
            versions: HashSet::new(),
            is_partly_unknown: false,
        }
    }

    fn is_met_by(&self, lost: &Lost) -> bool {
        !self.contents.is_disjoint(&lost.contents) || !self.versions.is_disjoint(&lost.versions)
    }
}

/// What the instance no longer has.
pub(super) struct Lost {
    pub(super) contents: HashSet<ContentRef>,
    versions: HashSet<VersionRef>,
}

/// What is lost without the files that are `gone`. One with a content that an enabled file that
/// stays has too takes nothing with it.
pub(super) fn lost_with(files: &[Installed], gone: &[bool]) -> Lost {
    let kept: HashSet<&ContentRef> = files
        .iter()
        .zip(gone)
        .filter(|(file, gone)| !**gone && !file.disabled)
        .flat_map(|(file, _)| &file.contents)
        .collect();
    let mut lost = Lost {
        contents: HashSet::new(),
        versions: HashSet::new(),
    };
    for (file, _) in files.iter().zip(gone).filter(|(_, gone)| **gone) {
        if file.contents.iter().any(|content| kept.contains(content)) {
            continue;
        }
        lost.contents.extend(file.contents.iter().cloned());
        lost.versions.extend(file.versions.iter().cloned());
    }
    lost
}

/// The answer is incomplete when a file that goes is not named where some file may ask for it.
pub(super) fn check_named<'a>(
    going: impl Iterator<Item = &'a Installed>,
    asked: &HashSet<Namespace>,
    is_complete: &mut bool,
) {
    for file in going {
        let is_named = |namespace| file.contents.iter().any(|(of, _)| of == namespace);
        if file.contents.is_empty() || !asked.iter().all(is_named) {
            *is_complete = false;
        }
    }
}

/// The paths of the files that stay and require a removed one, or one that requires it, and so
/// on. A disabled one is named and ends its chain: what needs it is without it already.
pub(super) fn dependents(
    files: &[Installed],
    needs: &[Needs],
    asked: &HashSet<Namespace>,
    is_complete: &mut bool,
) -> BTreeSet<ContentPath> {
    let mut gone: Vec<_> = files.iter().map(|file| file.removed).collect();
    let mut is_dependent = vec![false; files.len()];
    // Each round adds a file or is the last one, so a cycle ends too.
    loop {
        let lost = lost_with(files, &gone);
        let found: Vec<_> = needs
            .iter()
            .filter(|need| !is_dependent[need.file] && need.is_met_by(&lost))
            .map(|need| need.file)
            .collect();
        if found.is_empty() {
            break;
        }
        for index in found {
            is_dependent[index] = true;
            gone[index] = !files[index].disabled;
        }
    }

    let links = files.iter().zip(&gone);
    check_named(
        links
            .filter(|(file, gone)| **gone && !file.removed)
            .map(|(file, _)| file),
        asked,
        is_complete,
    );
    if needs
        .iter()
        .any(|need| need.is_partly_unknown && !is_dependent[need.file])
    {
        *is_complete = false;
    }

    files
        .iter()
        .zip(is_dependent)
        .filter(|(_, is_dependent)| *is_dependent)
        .map(|(file, _)| file.path.clone())
        .collect()
}
