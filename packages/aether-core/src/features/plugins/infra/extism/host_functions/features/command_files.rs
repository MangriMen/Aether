//! The files a plugin's command may load code from, as far as the launcher can tell: the jar it
//! starts, the files its arguments name, and the jars and libraries right in its working folder
//! (a tool looks for a jar of its own there, and Java on Windows and macOS for libraries).
//!
//! Everything here reads the disk and belongs on the blocking pool.
use std::{
    collections::BTreeMap,
    fs::File,
    io::{BufReader, ErrorKind, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};

use serde::Serialize;

use super::java_text::reaches_java_unchanged;
use crate::features::plugins::{
    ArgumentName, OnceOnlyReason, manifest_names_other_jars, names_in_argument, path_name,
};
use crate::shared::{
    archive::infra::zip_entries::declared_entries,
    hash::{HashAlgorithm, infra::hash_reader_hex},
    limits::{
        MAX_APPROVED_COMMAND_BYTES, MAX_APPROVED_COMMAND_FILES, MAX_ARCHIVE_ENTRIES,
        MAX_JAR_MANIFEST_BYTES,
    },
};

/// What a program loads from its working folder on its own, in any case. Other files there are
/// not looked at: settings and logs change with every run.
const LOADED_FROM_FOLDER: [&str; 4] = [".jar", ".dll", ".dylib", ".jnilib"];

/// An argument as the program gets it.
pub(super) struct HostArgument {
    pub value: String,
    /// The part below the mount, when the core resolved the argument in one.
    pub below_mount: Option<String>,
}

/// A file as it was read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct ReadFile {
    pub path: PathBuf,
    pub sha256: String,
    pub size: u64,
}

/// A file the command may load: its hash, or `None` when there is no file by that name. One that
/// appears later is a change too.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub(super) struct CheckedFile {
    path: String,
    sha256: Option<String>,
}

/// What was found out about the files besides the jar.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct CheckedFiles {
    /// Every file that could be told and read, also when `once_only` says there are others. None
    /// when they are over the limit: then the question says they were not checked.
    pub files: Vec<CheckedFile>,
    pub once_only: Option<OnceOnlyReason>,
}

/// Reads the jar the command starts.
pub(super) fn read_jar(path: PathBuf) -> Result<ReadFile, OnceOnlyReason> {
    let size = match std::fs::metadata(&path) {
        Ok(meta) if meta.is_file() => meta.len(),
        _ => return Err(OnceOnlyReason::JarUnreadable),
    };
    if size > MAX_APPROVED_COMMAND_BYTES {
        return Err(OnceOnlyReason::JarTooLarge);
    }
    match hash_of(&path, size) {
        Ok(sha256) => Ok(ReadFile { path, sha256, size }),
        Err(_) => Err(OnceOnlyReason::JarUnreadable),
    }
}

/// Why the jar the command starts cannot be vouched for, when it cannot.
pub(super) fn doubt_about_jar(path: &Path) -> Option<OnceOnlyReason> {
    match archive_names_other_jars(path, ManifestRule::Required) {
        Ok(false) => None,
        Ok(true) => Some(OnceOnlyReason::JarHasClassPath),
        Err(Unreadable) => Some(OnceOnlyReason::JarUnreadable),
    }
}

/// Reads what the command may load besides `jar`, which is read already.
pub(super) fn check_files(
    jar: &ReadFile,
    arguments: &[HostArgument],
    current_dir: &Path,
) -> CheckedFiles {
    let mut search = Search::default();
    for argument in arguments {
        search.look_for_argument(argument, current_dir);
    }
    search.look_in_folder(current_dir);
    search.read(jar)
}

#[derive(Default)]
struct Search {
    /// The size of the file by each name that was looked for, `None` when there is none.
    found: BTreeMap<PathBuf, Option<u64>>,
    once_only: Option<OnceOnlyReason>,
}

impl Search {
    /// The first reason is the one the user is told.
    fn doubt(&mut self, reason: OnceOnlyReason) {
        self.once_only.get_or_insert(reason);
    }

    fn add(&mut self, path: PathBuf, size: Option<u64>) {
        let known = self.found.entry(path).or_default();
        // `x.jar` and `x.jar/` are one path here, but only the first opens the file: a file that
        // was found stays found.
        *known = (*known).max(size);
    }

    fn look_for_argument(&mut self, argument: &HostArgument, current_dir: &Path) {
        let names = match &argument.below_mount {
            // Looked for by its whole path, but judged by the part below the mount: what is above
            // it is the user's data folder, and its name says nothing about the plugin.
            Some(below) => path_name(below).map(|name| {
                vec![ArgumentName {
                    text: &argument.value,
                    ..name
                }]
            }),
            None => names_in_argument(&argument.value),
        };

        let Some(names) = names.filter(|_| reaches_java_unchanged(&argument.value)) else {
            return self.doubt(OnceOnlyReason::UncheckedArgument);
        };

        for name in names {
            let path = current_dir.join(name.text);
            let size = match std::fs::metadata(&path) {
                Ok(meta) if meta.is_file() => Some(meta.len()),
                // `InvalidFilename` is what Windows answers to a URL, and Linux to one with a part
                // over 255 bytes.
                Err(err)
                    if name.can_be_missing
                        && matches!(
                            err.kind(),
                            ErrorKind::NotFound | ErrorKind::InvalidFilename
                        ) =>
                {
                    None
                }
                // A folder too: Java loads classes from one, and what is in it changes.
                _ => {
                    self.doubt(OnceOnlyReason::UncheckedArgument);
                    continue;
                }
            };
            self.add(path, size);
        }
    }

    fn look_in_folder(&mut self, folder: &Path) {
        let Ok(entries) = std::fs::read_dir(folder) else {
            return self.doubt(OnceOnlyReason::UncheckedFiles);
        };

        for entry in entries {
            let Ok(entry) = entry else {
                return self.doubt(OnceOnlyReason::UncheckedFiles);
            };
            let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
            if !LOADED_FROM_FOLDER.iter().any(|end| name.ends_with(end)) {
                continue;
            }

            let path = entry.path();
            match std::fs::metadata(&path) {
                Ok(meta) if meta.is_file() => self.add(path, Some(meta.len())),
                // A folder named like a jar holds classes Java loads as if it were one.
                _ => self.doubt(OnceOnlyReason::UncheckedFiles),
            }
        }
    }

    fn read(mut self, jar: &ReadFile) -> CheckedFiles {
        let mut files = Vec::with_capacity(self.found.len());

        if self.is_over_limit(jar) {
            self.doubt(OnceOnlyReason::UncheckedFiles);
            return CheckedFiles {
                files,
                once_only: self.once_only,
            };
        }

        for (path, size) in std::mem::take(&mut self.found) {
            // A name that is not text would be written as another one.
            let Some(name) = path.to_str().map(str::to_owned) else {
                self.doubt(OnceOnlyReason::UncheckedFiles);
                continue;
            };
            let sha256 = match size {
                None => None,
                Some(_) if path == jar.path => Some(jar.sha256.clone()),
                Some(size) => {
                    let Ok(sha256) = hash_of(&path, size) else {
                        self.doubt(OnceOnlyReason::UncheckedFiles);
                        continue;
                    };
                    match is_archive(&path).and_then(|is_archive| {
                        Ok(is_archive && archive_names_other_jars(&path, ManifestRule::Optional)?)
                    }) {
                        Ok(false) => {}
                        Ok(true) => self.doubt(OnceOnlyReason::JarHasClassPath),
                        Err(Unreadable) => self.doubt(OnceOnlyReason::UncheckedFiles),
                    }
                    Some(sha256)
                }
            };
            files.push(CheckedFile { path: name, sha256 });
        }

        CheckedFiles {
            files,
            once_only: self.once_only,
        }
    }

    /// Looked at before anything is hashed.
    fn is_over_limit(&self, jar: &ReadFile) -> bool {
        let (count, bytes) = self
            .found
            .iter()
            .filter(|(path, _)| **path != jar.path)
            .filter_map(|(_, size)| *size)
            .fold((1, jar.size), |(count, bytes), size| {
                (count + 1, bytes.saturating_add(size))
            });

        count > MAX_APPROVED_COMMAND_FILES || bytes > MAX_APPROVED_COMMAND_BYTES
    }
}

/// Hash of the file, which has to hold exactly `size` bytes: one that grows, or has no size of its
/// own (`/proc`), could be read for ever.
fn hash_of(path: &Path, size: u64) -> std::io::Result<String> {
    let mut reader = File::open(path)?.take(size.saturating_add(1));
    let sha256 = hash_reader_hex(HashAlgorithm::Sha256, &mut reader)?;
    if reader.limit() == 1 {
        Ok(sha256)
    } else {
        Err(ErrorKind::InvalidData.into())
    }
}

/// The file could not be read as what it should be.
#[derive(Debug, PartialEq, Eq)]
struct Unreadable;

/// Whether Java may open the file as a jar, whatever its name: it starts like an archive, or ends
/// with the record an archive is found by, where Java looks for it.
fn is_archive(path: &Path) -> Result<bool, Unreadable> {
    const END_RECORD: &[u8] = b"PK\x05\x06";
    /// The record without its comment, and the longest comment.
    const LONGEST_END: u64 = 22 + 65_535;

    let read = || -> std::io::Result<bool> {
        let mut file = File::open(path)?;
        let size = file.metadata()?.len();

        let mut start = Vec::new();
        file.by_ref().take(2).read_to_end(&mut start)?;
        if start == b"PK" {
            return Ok(true);
        }

        file.seek(SeekFrom::Start(size.saturating_sub(LONGEST_END)))?;
        let mut end = Vec::new();
        file.take(LONGEST_END).read_to_end(&mut end)?;
        Ok(end
            .windows(END_RECORD.len())
            .any(|bytes| bytes == END_RECORD))
    };
    read().map_err(|_| Unreadable)
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ManifestRule {
    /// `java -jar` wants one (`Main-Class`), so a jar without it is not what it says it is.
    Required,
    Optional,
}

/// Whether the jar makes Java load other jars.
fn archive_names_other_jars(path: &Path, rule: ManifestRule) -> Result<bool, Unreadable> {
    let mut file = File::open(path).map_err(|_| Unreadable)?;
    // Before the list of entries is read whole, which costs memory for each.
    if declared_entries(&mut file).is_some_and(|entries| entries > MAX_ARCHIVE_ENTRIES) {
        return Err(Unreadable);
    }
    let mut archive = zip::ZipArchive::new(BufReader::new(file)).map_err(|_| Unreadable)?;
    // Parsers disagree about a jar that spells the manifest's name another way or holds two
    // entries by one name, so only a plain one is vouched for.
    if archive.has_duplicate_names() {
        return Err(Unreadable);
    }

    let mut manifests = 0;
    let mut has_index = false;
    for name in archive.file_names() {
        let name = name.map_err(|_| Unreadable)?;
        if name.eq_ignore_ascii_case("META-INF/MANIFEST.MF") {
            manifests += 1;
        }
        // Java 8 opens the jars this list names.
        has_index |= name.eq_ignore_ascii_case("META-INF/INDEX.LIST");
    }
    match (manifests, rule) {
        (1, _) => {}
        (0, ManifestRule::Optional) => return Ok(has_index),
        _ => return Err(Unreadable),
    }

    let entry = archive
        .by_name("META-INF/MANIFEST.MF")
        .map_err(|_| Unreadable)?;
    let mut manifest = String::new();
    entry
        .take(MAX_JAR_MANIFEST_BYTES + 1)
        .read_to_string(&mut manifest)
        .map_err(|_| Unreadable)?;
    if manifest.len() as u64 > MAX_JAR_MANIFEST_BYTES {
        return Err(Unreadable);
    }
    Ok(has_index || manifest_names_other_jars(&manifest))
}

#[cfg(test)]
pub(super) fn write_archive(path: &Path, entries: &[(&str, &str)]) {
    use std::io::Write;

    let mut writer = zip::ZipWriter::new(File::create(path).unwrap());
    for (name, body) in entries {
        writer
            .start_file(*name, zip::write::SimpleFileOptions::default())
            .unwrap();
        writer.write_all(body.as_bytes()).unwrap();
    }
    writer.finish().unwrap();
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use super::*;

    fn jar_with(entries: &[(&str, &str)]) -> tempfile::NamedTempFile {
        let file = tempfile::NamedTempFile::new().unwrap();
        write_archive(file.path(), entries);
        file
    }

    fn required(jar: &tempfile::NamedTempFile) -> Result<bool, Unreadable> {
        archive_names_other_jars(jar.path(), ManifestRule::Required)
    }

    #[test]
    fn should_keep_the_file_when_another_spelling_of_its_path_finds_none() {
        for sizes in [[Some(1), None], [None, Some(1)]] {
            let mut search = Search::default();
            search.add("x.jar".into(), sizes[0]);
            search.add("x.jar/".into(), sizes[1]);

            assert_eq!(search.found.into_values().collect::<Vec<_>>(), [Some(1)]);
        }
    }

    #[test]
    fn should_report_unreadable_when_the_jar_holds_too_many_entries() {
        let names: Vec<_> = (0..=MAX_ARCHIVE_ENTRIES).map(|i| i.to_string()).collect();
        let mut entries: Vec<_> = names.iter().map(|name| (name.as_str(), "")).collect();
        entries[0] = ("META-INF/MANIFEST.MF", "Manifest-Version: 1.0\r\n\r\n");

        assert_eq!(required(&jar_with(&entries)), Err(Unreadable));
    }

    #[test]
    fn should_report_unreadable_when_the_jar_to_start_has_no_manifest() {
        let jar = jar_with(&[("a/B.class", "x")]);

        assert_eq!(required(&jar), Err(Unreadable));
        assert_eq!(
            archive_names_other_jars(jar.path(), ManifestRule::Optional),
            Ok(false)
        );
    }

    #[test]
    fn should_report_unreadable_when_the_manifest_is_spelled_in_another_case() {
        let jar = jar_with(&[(
            "META-INF/manifest.mf",
            "Manifest-Version: 1.0\nClass-Path: evil.jar\n\n",
        )]);

        assert_eq!(required(&jar), Err(Unreadable));
    }

    #[test]
    fn should_report_unreadable_when_the_file_is_not_a_jar() {
        let mut file = tempfile::NamedTempFile::new().unwrap();
        file.write_all(b"not a zip").unwrap();

        assert_eq!(required(&file), Err(Unreadable));
        assert_eq!(is_archive(file.path()), Ok(false));
    }

    #[test]
    fn should_tell_an_archive_when_something_is_put_before_it() {
        let jar = jar_with(&[("a/B.class", "x")]);
        let mut file = tempfile::NamedTempFile::new().unwrap();
        file.write_all(b"#!/bin/sh\n").unwrap();
        file.write_all(&std::fs::read(jar.path()).unwrap()).unwrap();

        assert_eq!(is_archive(file.path()), Ok(true));
    }

    #[test]
    fn should_not_hash_a_file_when_it_is_not_as_long_as_it_says() {
        let mut file = tempfile::NamedTempFile::new().unwrap();
        file.write_all(b"abc").unwrap();

        assert!(hash_of(file.path(), 3).is_ok());
        assert!(hash_of(file.path(), 2).is_err());
        assert!(hash_of(file.path(), 4).is_err());
    }
}
