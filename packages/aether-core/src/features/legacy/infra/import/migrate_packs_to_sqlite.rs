//! Imports the legacy pack records (`.metadata/pack/`) of the instance folders into SQLite.
//!
//! A legacy entry only adds what SQLite lacks: a path SQLite has is left as it is, and an entry
//! is taken in only while its file is on disk and is still the file its record describes.

use std::{collections::HashSet, path::PathBuf};

use tracing::{debug, info, warn};

use crate::{
    core::domain::error_chain,
    features::instance::{
        ContentPath, InstanceError, InstanceId, InstanceStorage, InvalidRelativePath, PackFile,
        PackStorage, folder_key, infra::SqlitePackStorage, parse_file_hash,
    },
    shared::{
        hash::infra::{hash_file_hex_async, sha1_file_hash_async},
        io::IoError,
    },
};

use super::fs_pack_storage::{FsPackStorage, LegacyPackDir};

/// What the pack import did.
#[derive(Debug, Default)]
pub struct LegacyPacksOutcome {
    /// Entries written to SQLite.
    pub imported: usize,
    pub skipped: Vec<SkippedPackEntry>,
}

impl LegacyPacksOutcome {
    fn skip(&mut self, path: PathBuf, entry: Option<String>, reason: PackSkipReason) {
        self.skipped.push(SkippedPackEntry {
            path,
            entry,
            reason,
        });
    }
}

/// A legacy entry, or a whole pack when `entry` is `None`, that was not imported.
#[derive(Debug)]
pub struct SkippedPackEntry {
    /// The legacy file to look at: the pack index, the record of the entry or its content file.
    pub path: PathBuf,
    /// The entry as the index spells it.
    pub entry: Option<String>,
    pub reason: PackSkipReason,
}

#[derive(Debug, thiserror::Error)]
pub enum PackSkipReason {
    #[error("no instance in the database has this folder")]
    NoInstance,
    #[error("not a path inside an instance")]
    InvalidPath(#[source] InvalidRelativePath),
    #[error("the file cannot be read")]
    Unreadable(#[source] IoError),
    #[error("the file changed after its record was written")]
    ChangedOnDisk,
    #[error("the database could not be read or written")]
    Storage(#[source] Box<InstanceError>),
}

impl PackSkipReason {
    /// Whether the legacy pack stays in place for it. A file that changed since its record was
    /// written is left out on purpose; anything else may be data the import could not take.
    fn keeps_legacy_pack(&self) -> bool {
        !matches!(self, Self::ChangedOnDisk)
    }
}

/// Imports the legacy pack of every instance folder, whether or not the folder still has its
/// `instance.json`: the instance import sets that file aside earlier in the same run.
///
/// The entries of an instance go in as one transaction, and a row SQLite has is never
/// overwritten. `pack/` is set aside only when the instance has a row and nothing in the pack
/// was skipped, so what was not taken stays where it is.
pub async fn migrate_packs_to_sqlite(
    instance_storage: &dyn InstanceStorage,
    fs_storage: &FsPackStorage,
    sqlite_storage: &SqlitePackStorage,
) -> crate::Result<LegacyPacksOutcome> {
    // A stored id that is not a valid id names no folder.
    let stored: Vec<InstanceId> = instance_storage
        .stored_ids()
        .await?
        .into_iter()
        .filter_map(|id| InstanceId::try_from(id).ok())
        .collect();
    let folders = fs_storage
        .instance_folders()
        .await
        .map_err(InstanceError::storage)?;

    let mut outcome = LegacyPacksOutcome::default();
    // Legacy packs live only in folders: a stored id without one has nothing to import.
    for folder in &folders {
        let Some(pack) = fs_storage.find_legacy_pack(folder) else {
            continue;
        };
        let owner = owner_of(folder, &stored);
        import_pack(
            fs_storage,
            sqlite_storage,
            folder,
            owner,
            &pack,
            &mut outcome,
        )
        .await;
    }

    if !outcome.skipped.is_empty() {
        warn!(
            "Legacy pack entries not imported: {}; their files are kept",
            outcome.skipped.len()
        );
    }
    Ok(outcome)
}

/// The stored instance whose folder `folder` is: the same name, or, where the file system takes
/// no notice of case, the same [`folder_key`]. Elsewhere a folder spelled otherwise is another
/// folder, and its records would describe files the instance does not have.
pub(super) fn owner_of<'a>(
    folder: &InstanceId,
    stored: &'a [InstanceId],
) -> Option<&'a InstanceId> {
    if let Some(exact) = stored.iter().find(|id| *id == folder) {
        return Some(exact);
    }
    if !cfg!(any(windows, target_os = "macos")) {
        return None;
    }
    let key = folder_key(folder.as_str());
    let mut same = stored.iter().filter(|id| folder_key(id.as_str()) == key);
    // Two records for one folder: which of them the pack belongs to cannot be told.
    match (same.next(), same.next()) {
        (Some(id), None) => Some(id),
        _ => None,
    }
}

async fn import_pack(
    fs_storage: &FsPackStorage,
    sqlite_storage: &SqlitePackStorage,
    folder: &InstanceId,
    owner: Option<&InstanceId>,
    pack: &LegacyPackDir,
    outcome: &mut LegacyPacksOutcome,
) {
    let index = pack.index();
    let entries = match pack.read_entries().await {
        Ok(entries) => entries,
        Err(err) => {
            warn!(path = %index.display(), "Skipped legacy pack: {}", error_chain(&err));
            outcome.skip(index, None, PackSkipReason::Unreadable(err));
            return;
        }
    };
    // 0.9 and later left an empty index in every instance they opened: not data.
    if entries.is_empty() {
        return;
    }
    let Some(instance_id) = owner else {
        warn!(
            path = %index.display(),
            "Skipped legacy pack: no instance in the database has the folder {folder}"
        );
        for entry in entries {
            outcome.skip(index.clone(), Some(entry), PackSkipReason::NoInstance);
        }
        return;
    };

    // Compared as the file system tells paths apart, so one file never gets a second row.
    let kept: HashSet<String> = match sqlite_storage.get_pack(instance_id).await {
        Ok(stored) => stored
            .files
            .iter()
            .map(|entry| entry.file.file_system_key())
            .collect(),
        Err(err) => {
            warn!(path = %index.display(), "Skipped legacy pack: {}", error_chain(&err));
            outcome.skip(index, None, PackSkipReason::Storage(Box::new(err)));
            return;
        }
    };

    let mut seen = HashSet::new();
    let mut paths = Vec::new();
    let mut files = Vec::new();
    let mut keep_pack = false;
    for entry in entries {
        // Parsing takes `\` for a separator too: a 0.8 build on Windows wrote entries with it.
        let content_path = match ContentPath::parse(&entry) {
            Ok(path) => path,
            Err(err) => {
                warn!(
                    path = %index.display(),
                    "Skipped legacy pack entry \"{entry}\": {}",
                    error_chain(&err)
                );
                outcome.skip(index.clone(), Some(entry), PackSkipReason::InvalidPath(err));
                keep_pack = true;
                continue;
            }
        };
        let key = content_path.file_system_key();
        if kept.contains(&key) || !seen.insert(key) {
            continue;
        }
        match read_entry(fs_storage, folder, pack, &content_path).await {
            Ok(Some(file)) => {
                paths.push(content_path);
                files.push(file);
            }
            Ok(None) => {}
            Err((path, reason)) => {
                keep_pack |= reason.keeps_legacy_pack();
                outcome.skip(path, Some(entry), reason);
            }
        }
    }

    if !paths.is_empty() {
        // Nothing else writes packs this early in the start, so the paths read above are still
        // the ones SQLite has.
        if let Err(err) = sqlite_storage
            .update_pack_file_many(instance_id, &paths, &files)
            .await
        {
            warn!(path = %index.display(), "Skipped legacy pack: {}", error_chain(&err));
            outcome.skip(index, None, PackSkipReason::Storage(Box::new(err)));
            return;
        }
        info!(
            "Imported {} legacy pack entries of instance {instance_id}",
            paths.len()
        );
        outcome.imported += paths.len();
    }

    if pack.in_place
        && !keep_pack
        && let Err(err) = fs_storage.mark_migrated(folder).await
    {
        warn!(
            "Failed to set aside the legacy pack of {folder}: {}",
            error_chain(&err)
        );
    }
}

/// The record of an entry to import. `None` when its file is gone: the content was removed, and
/// its record describes nothing. `Err` names the file to look at.
async fn read_entry(
    fs_storage: &FsPackStorage,
    folder: &InstanceId,
    pack: &LegacyPackDir,
    content_path: &ContentPath,
) -> Result<Option<PackFile>, (PathBuf, PackSkipReason)> {
    let Some(on_disk) = fs_storage.find_content_file(folder, content_path).await else {
        debug!("Skipped legacy pack entry \"{content_path}\" of {folder}: its file is gone");
        return Ok(None);
    };
    let record_path = pack.record(content_path);
    let record = pack.read_record(content_path).await.map_err(|err| {
        warn!(path = %record_path.display(), "Skipped legacy pack: {}", error_chain(&err));
        (record_path.clone(), PackSkipReason::Unreadable(err))
    })?;
    let unreadable = |err: std::io::Error| {
        let err = IoError::with_path(err, &on_disk);
        warn!(path = %on_disk.display(), "Skipped legacy pack entry: {}", error_chain(&err));
        (on_disk.clone(), PackSkipReason::Unreadable(err))
    };

    let hash = if let Ok(stored) = parse_file_hash(record.stored_hash()) {
        let actual = hash_file_hex_async(stored.algorithm(), &on_disk)
            .await
            .map_err(unreadable)?;
        if !stored.matches(&actual) {
            info!(
                path = %on_disk.display(),
                "Skipped legacy pack entry \"{content_path}\" of {folder}: the file changed after its record was written"
            );
            return Err((record_path, PackSkipReason::ChangedOnDisk));
        }
        stored
    } else {
        // The rest of the record, the provider link above all, still describes the file.
        let hash = sha1_file_hash_async(&on_disk).await.map_err(unreadable)?;
        warn!("Rehashed \"{content_path}\" of {folder}: its stored hash is invalid");
        hash
    };
    Ok(Some(record.into_pack_file(hash)))
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use tempfile::TempDir;

    use super::super::{
        fs_instance_storage::FsInstanceStorage,
        migrate_instances_to_sqlite::migrate_instances_to_sqlite,
    };
    use super::*;
    use crate::{
        features::{
            instance::{
                Instance, InstanceBuilder, InstanceName, Pack, PackEntry,
                infra::SqliteInstanceStorage,
            },
            minecraft::{GameVersion, ModLoader},
            settings::LocationInfo,
        },
        shared::hash::{FileHash, HashAlgorithm},
    };

    /// The sha1 of `b"jar"`, the content of every content file the tests put on disk.
    const JAR_SHA1: &str = "f92e777f4341930bad9b2422283c4680d00dbc06";

    fn jar_hash() -> FileHash {
        FileHash::new(HashAlgorithm::Sha1, JAR_SHA1).unwrap()
    }

    fn sha1_hash(c: char) -> FileHash {
        FileHash::new(HashAlgorithm::Sha1, c.to_string().repeat(40)).unwrap()
    }

    fn cp(path: &str) -> ContentPath {
        ContentPath::parse(path).unwrap()
    }

    fn instance(id: &InstanceId) -> Instance {
        InstanceBuilder::new(
            id.clone(),
            InstanceName::parse("Inst").unwrap(),
            GameVersion::from_static("1.21.1"),
            ModLoader::Fabric,
        )
        .build()
    }

    /// A data directory and a database on one pool, so that pack rows need an instance row.
    struct Setup {
        _temp: TempDir,
        location: Arc<LocationInfo>,
        instances: SqliteInstanceStorage,
        packs: SqlitePackStorage,
        fs: FsPackStorage,
        id: InstanceId,
    }

    impl Setup {
        /// No instance row yet.
        async fn empty() -> Self {
            let temp = TempDir::new().unwrap();
            let location = Arc::new(LocationInfo::new(
                temp.path().join("settings"),
                temp.path().to_path_buf(),
            ));
            let instances = SqliteInstanceStorage::in_memory().await;
            let packs = SqlitePackStorage::new(instances.pool().clone());
            Self {
                _temp: temp,
                fs: FsPackStorage::new(location.clone()),
                location,
                instances,
                packs,
                id: InstanceId::try_from("inst").unwrap(),
            }
        }

        async fn with_instance() -> Self {
            let setup = Self::empty().await;
            setup.instances.upsert(&instance(&setup.id)).await.unwrap();
            setup
        }

        async fn run(&self) -> LegacyPacksOutcome {
            migrate_packs_to_sqlite(&self.instances, &self.fs, &self.packs)
                .await
                .unwrap()
        }

        /// Puts `b"jar"` at `path` of the instance.
        async fn content_file(&self, path: &str) {
            let file = self.location.instance_dir(&self.id).join(path);
            tokio::fs::create_dir_all(file.parent().unwrap())
                .await
                .unwrap();
            tokio::fs::write(file, b"jar").await.unwrap();
        }

        /// A legacy entry for `path` with its record, as a later build wrote them.
        async fn legacy_entry(&self, path: &str, hash: FileHash) {
            self.fs
                .update_pack_file(
                    &self.id,
                    &cp(path),
                    &PackFile::from_hash("a.jar".into(), hash),
                )
                .await
                .unwrap();
        }

        /// Writes a legacy file of the pack as 0.8 wrote it; `relative` is under `pack/`.
        async fn legacy_file(&self, relative: &str, text: &str) {
            let file = self.location.instance_pack_dir(&self.id).join(relative);
            tokio::fs::create_dir_all(file.parent().unwrap())
                .await
                .unwrap();
            tokio::fs::write(file, text).await.unwrap();
        }

        fn pack_in_place(&self) -> bool {
            self.location.instance_pack_dir(&self.id).exists()
        }
    }

    /// A record as 0.8 wrote it for a mod installed from Modrinth without update info.
    const V0_8_RECORD: &str = r#"
file-name = "a.jar"
hash = "f92e777f4341930bad9b2422283c4680d00dbc06"
update-provider = "modrinth"
"#;

    #[tokio::test]
    async fn should_import_packs_of_instances_imported_in_the_same_run() {
        let setup = Setup::empty().await;
        let fs_instances = FsInstanceStorage::new(setup.location.clone());
        fs_instances.upsert(&instance(&setup.id)).await.unwrap();
        setup
            .legacy_file("content.toml", "[[files]]\nfile = \"mods/a.jar\"\n")
            .await;
        setup.legacy_file("mods/a.toml", V0_8_RECORD).await;
        setup.content_file("mods/a.jar").await;

        migrate_instances_to_sqlite(&fs_instances, &setup.instances)
            .await
            .unwrap();
        let outcome = setup.run().await;

        assert!(
            fs_instances.list().await.unwrap().is_empty(),
            "the instance file is set aside first"
        );
        let imported = setup
            .packs
            .get_pack_file(&setup.id, &cp("mods/a.jar"))
            .await
            .unwrap();
        assert_eq!(imported.hash, jar_hash());
        assert_eq!(
            imported.update_provider_id,
            Some("aether#modrinth".parse().unwrap())
        );
        assert_eq!(outcome.imported, 1);
        assert!(outcome.skipped.is_empty(), "{:?}", outcome.skipped);
        assert!(!setup.pack_in_place());
    }

    #[tokio::test]
    async fn should_merge_legacy_pack_when_sqlite_pack_row_exists() {
        let setup = Setup::with_instance().await;
        setup
            .packs
            .update_pack_file(
                &setup.id,
                &cp("mods/kept.jar"),
                &PackFile::from_hash("kept.jar".into(), sha1_hash('c')),
            )
            .await
            .unwrap();
        for path in ["mods/kept.jar", "mods/new.jar", "mods/changed.jar"] {
            setup.content_file(path).await;
        }
        setup.legacy_entry("mods/kept.jar", jar_hash()).await;
        setup.legacy_entry("mods/new.jar", jar_hash()).await;
        setup.legacy_entry("mods/changed.jar", sha1_hash('e')).await;

        let outcome = setup.run().await;

        let kept = setup
            .packs
            .get_pack_file(&setup.id, &cp("mods/kept.jar"))
            .await
            .unwrap();
        assert_eq!(kept.hash, sha1_hash('c'), "the stored row is not changed");
        assert_eq!(kept.file_name, "kept.jar");
        let new = setup
            .packs
            .get_pack_file(&setup.id, &cp("mods/new.jar"))
            .await
            .unwrap();
        assert_eq!(new.hash, jar_hash());
        assert!(
            setup
                .packs
                .get_pack_file(&setup.id, &cp("mods/changed.jar"))
                .await
                .is_err(),
            "a record of another file is not taken"
        );
        assert_eq!(outcome.imported, 1);
        assert_eq!(outcome.skipped.len(), 1);
        assert_eq!(
            outcome.skipped[0].entry.as_deref(),
            Some("mods/changed.jar")
        );
        assert!(matches!(
            outcome.skipped[0].reason,
            PackSkipReason::ChangedOnDisk
        ));
    }

    #[tokio::test]
    async fn should_import_a_pack_entry_written_with_backslashes() {
        let setup = Setup::with_instance().await;
        setup
            .legacy_file("content.toml", "[[files]]\nfile = 'mods\\a.jar'\n")
            .await;
        setup.legacy_file("mods/a.toml", V0_8_RECORD).await;
        setup.content_file("mods/a.jar").await;

        let outcome = setup.run().await;

        let pack = setup.packs.get_pack(&setup.id).await.unwrap();
        assert_eq!(pack.files.len(), 1);
        assert_eq!(pack.files[0].file, cp("mods/a.jar"));
        let imported = setup
            .packs
            .get_pack_file(&setup.id, &cp("mods/a.jar"))
            .await
            .unwrap();
        assert_eq!(imported.hash, jar_hash());
        assert_eq!(outcome.imported, 1);
        assert!(outcome.skipped.is_empty(), "{:?}", outcome.skipped);
        assert!(!setup.pack_in_place());
    }

    #[tokio::test]
    async fn should_migrate_legacy_pack_when_sqlite_is_empty() {
        let setup = Setup::with_instance().await;
        setup.content_file("mods/a.jar").await;
        setup.legacy_entry("mods/a.jar", jar_hash()).await;

        setup.run().await;

        let migrated = setup
            .packs
            .get_pack_file(&setup.id, &cp("mods/a.jar"))
            .await
            .unwrap();
        assert_eq!(migrated.hash, jar_hash());
    }

    #[tokio::test]
    async fn should_set_the_legacy_pack_aside_when_it_was_migrated() {
        let setup = Setup::with_instance().await;
        setup.content_file("mods/a.jar").await;
        setup.legacy_entry("mods/a.jar", jar_hash()).await;

        setup.run().await;

        assert!(!setup.pack_in_place());
    }

    #[tokio::test]
    async fn should_import_readable_records_and_keep_the_legacy_pack_when_one_record_is_missing() {
        let setup = Setup::with_instance().await;
        setup.content_file("mods/a.jar").await;
        setup.content_file("mods/missing.jar").await;
        setup.legacy_entry("mods/a.jar", jar_hash()).await;
        setup
            .fs
            .update_pack(
                &setup.id,
                &Pack {
                    files: vec![
                        PackEntry {
                            file: cp("mods/missing.jar"),
                        },
                        PackEntry {
                            file: cp("mods/a.jar"),
                        },
                    ],
                },
            )
            .await
            .unwrap();

        let outcome = setup.run().await;

        let migrated = setup.packs.get_pack(&setup.id).await.unwrap();
        assert_eq!(migrated.files.len(), 1);
        assert_eq!(migrated.files[0].file, cp("mods/a.jar"));
        assert_eq!(outcome.skipped.len(), 1);
        assert!(matches!(
            outcome.skipped[0].reason,
            PackSkipReason::Unreadable(_)
        ));
        assert!(setup.pack_in_place(), "kept to be looked at");
    }

    #[tokio::test]
    async fn should_not_bring_legacy_files_back_when_every_migrated_file_was_removed() {
        let setup = Setup::with_instance().await;
        setup.content_file("mods/a.jar").await;
        setup.legacy_entry("mods/a.jar", jar_hash()).await;
        setup.run().await;
        // Removing content removes its file along with its row.
        setup
            .packs
            .remove_pack_file(&setup.id, &cp("mods/a.jar"))
            .await
            .unwrap();
        tokio::fs::remove_file(setup.location.instance_dir(&setup.id).join("mods/a.jar"))
            .await
            .unwrap();

        setup.run().await;

        assert!(
            setup
                .packs
                .get_pack(&setup.id)
                .await
                .unwrap()
                .files
                .is_empty()
        );
    }

    /// A legacy pack with one record, `mods/a.jar`, whose stored hash is invalid and which links
    /// to a provider. `on_disk` is where the jar is put (relative to the instance), if anywhere.
    async fn legacy_pack_with_invalid_hash(on_disk: Option<&str>) -> Setup {
        let setup = Setup::with_instance().await;
        let provider: crate::features::instance::ProviderId = "aether#modrinth".parse().unwrap();
        let mut record = PackFile::from_hash("a.jar".into(), sha1_hash('e'));
        record.update_provider_id = Some(provider);
        setup
            .fs
            .update_pack_file(&setup.id, &cp("mods/a.jar"), &record)
            .await
            .unwrap();
        let record_path = setup
            .location
            .instance_pack_dir(&setup.id)
            .join("mods")
            .join("a.toml");
        let stored = tokio::fs::read_to_string(&record_path).await.unwrap();
        tokio::fs::write(&record_path, stored.replace(&"e".repeat(40), "bad"))
            .await
            .unwrap();
        if let Some(file) = on_disk {
            setup.content_file(file).await;
        }
        setup.run().await;
        setup
    }

    #[tokio::test]
    async fn should_keep_the_provider_link_and_rehash_when_a_legacy_record_has_an_invalid_hash() {
        let setup = legacy_pack_with_invalid_hash(Some("mods/a.jar")).await;

        let migrated = setup
            .packs
            .get_pack_file(&setup.id, &cp("mods/a.jar"))
            .await
            .unwrap();
        assert_eq!(
            migrated.update_provider_id,
            Some("aether#modrinth".parse().unwrap())
        );
        assert_eq!(migrated.hash.hex(), JAR_SHA1);
    }

    #[tokio::test]
    async fn should_rehash_the_disabled_copy_when_a_legacy_record_has_an_invalid_hash() {
        let setup = legacy_pack_with_invalid_hash(Some("mods/a.jar.disabled")).await;

        let migrated = setup
            .packs
            .get_pack_file(&setup.id, &cp("mods/a.jar"))
            .await
            .unwrap();
        assert_eq!(migrated.hash.hex(), JAR_SHA1);
    }

    #[tokio::test]
    async fn should_skip_the_record_when_a_legacy_record_has_an_invalid_hash_and_no_file() {
        let setup = legacy_pack_with_invalid_hash(None).await;

        assert!(
            setup
                .packs
                .get_pack_file(&setup.id, &cp("mods/a.jar"))
                .await
                .is_err()
        );
    }
}
