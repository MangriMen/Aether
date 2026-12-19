use std::{collections::HashMap, path::PathBuf, sync::Arc};

use async_trait::async_trait;

use crate::{
    features::{
        instance::{
            ContentId, ContentPath, DISABLED_SUFFIX, InstanceError, InstanceId, Pack, PackEntry,
            PackFile, PackStorage, ProviderId,
        },
        settings::LocationInfo,
    },
    shared::{
        hash::{FileHash, InvalidFileHash},
        io::{
            IoError,
            infra::{
                ensure_read_toml_async, read_async, read_toml_async, remove_dir_all, remove_file,
                rename, write_toml_async,
            },
        },
    },
};

use super::super::quarantine::is_moving_leftover;
use super::pack_file::{PackEntryV2, PackFileV1, PackFileV2, PackV2};
use crate::features::instance::infra::{
    stored_content_path::parse_stored_content_path, stored_hash::parse_stored_hash,
};

const PACK_INDEX_FILE_NAME: &str = "content.toml";
const SET_ASIDE_PACK_DIR_NAME: &str = "pack.migrated";

pub struct FsPackStorage {
    location_info: Arc<LocationInfo>,
}

/// The directory a legacy pack is read from for the import.
pub struct LegacyPackDir {
    dir: PathBuf,
    /// `pack/` itself, as opposed to `pack.migrated/`, where a build since 0.10.5 set it aside
    /// without importing it.
    pub in_place: bool,
}

impl LegacyPackDir {
    pub fn index(&self) -> PathBuf {
        self.dir.join(PACK_INDEX_FILE_NAME)
    }

    /// The record of `content_path`: the path with its extension replaced by `.toml`, built from
    /// the normalized segments, so an entry written with `\` finds its record on any system.
    pub fn record(&self, content_path: &ContentPath) -> PathBuf {
        self.dir
            .join(content_path.to_path_buf())
            .with_extension("toml")
    }

    /// The entries as written: a 0.8 build on Windows wrote them with `\`. A missing index lists
    /// nothing.
    pub async fn read_entries(&self) -> Result<Vec<String>, IoError> {
        let index = self.index();
        if !index.is_file() {
            return Ok(Vec::new());
        }
        let pack: PackV2 = read_toml_async(&index).await?;
        Ok(pack.files.into_iter().map(|entry| entry.file).collect())
    }

    /// Reads the record of `content_path` (at [`Self::record`]) without writing it back: the
    /// import leaves the legacy files as they are.
    pub async fn read_record(
        &self,
        content_path: &ContentPath,
    ) -> Result<LegacyPackRecord, IoError> {
        let bytes = read_async(self.record(content_path)).await?;
        let text = std::str::from_utf8(&bytes)
            .map_err(|e| IoError::DeserializationError(e.to_string()))?;
        let parse_error = |e: toml::de::Error| IoError::DeserializationError(e.to_string());

        let table: toml::Table = toml::from_str(text).map_err(parse_error)?;
        // `PackFileV2` ignores the `update-provider` of a 0.8 record, so without an `update`
        // table for its parse to fail on, the record would lose its provider link.
        if table.contains_key("update-provider") && !table.contains_key("update-provider-id") {
            return toml::from_str(text)
                .map(LegacyPackRecord::V1)
                .map_err(parse_error);
        }
        match toml::from_str(text) {
            Ok(v2) => Ok(LegacyPackRecord::V2(v2)),
            Err(_) => toml::from_str(text)
                .map(LegacyPackRecord::V1)
                .map_err(parse_error),
        }
    }
}

/// A legacy record as written: 0.8 wrote `PackFileV1`; a later build may have rewritten it as
/// `PackFileV2` when it read it.
pub enum LegacyPackRecord {
    V1(PackFileV1),
    V2(PackFileV2),
}

impl LegacyPackRecord {
    pub fn stored_hash(&self) -> &str {
        match self {
            Self::V1(record) => &record.hash,
            Self::V2(record) => &record.hash,
        }
    }

    pub fn into_pack_file(self, hash: FileHash) -> PackFile {
        match self {
            Self::V1(record) => record.into_pack_file(hash),
            Self::V2(record) => record.into_pack_file(hash),
        }
    }
}

impl FsPackStorage {
    pub fn new(location_info: Arc<LocationInfo>) -> Self {
        Self { location_info }
    }

    /// The folders under `instances/` whose names are instance ids, whether or not they still
    /// have an `instance.json`: the import of that file sets it aside.
    pub async fn instance_folders(&self) -> Result<Vec<InstanceId>, IoError> {
        let dir = self.location_info.instances_dir();
        let mut entries = match tokio::fs::read_dir(&dir).await {
            Ok(entries) => entries,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(err) => return Err(IoError::with_path(err, &dir)),
        };
        let mut folders = Vec::new();
        while let Some(entry) = entries
            .next_entry()
            .await
            .map_err(|err| IoError::with_path(err, &dir))?
        {
            if is_moving_leftover(&entry.file_name()) {
                continue;
            }
            // A name that is not a valid id names no instance.
            if let Some(id) = entry
                .file_name()
                .to_str()
                .and_then(|name| InstanceId::try_from(name).ok())
            {
                folders.push(id);
            }
        }
        folders.sort();
        Ok(folders)
    }

    /// The legacy pack of an instance folder: `pack/`, or `pack.migrated/` when there is no
    /// `pack/`.
    pub fn find_legacy_pack(&self, folder: &InstanceId) -> Option<LegacyPackDir> {
        let dir = self.location_info.instance_pack_dir(folder);
        if dir.is_dir() {
            return Some(LegacyPackDir {
                dir,
                in_place: true,
            });
        }
        let set_aside = dir.with_file_name(SET_ASIDE_PACK_DIR_NAME);
        set_aside.is_dir().then_some(LegacyPackDir {
            dir: set_aside,
            in_place: false,
        })
    }

    /// The content file of a legacy entry on disk: the path itself, else its disabled copy.
    pub async fn find_content_file(
        &self,
        folder: &InstanceId,
        content_path: &ContentPath,
    ) -> Option<PathBuf> {
        let enabled = self
            .location_info
            .instance_dir(folder)
            .join(content_path.to_path_buf());
        let mut disabled = enabled.clone().into_os_string();
        disabled.push(DISABLED_SUFFIX);

        for path in [enabled, PathBuf::from(disabled)] {
            if tokio::fs::metadata(&path)
                .await
                .is_ok_and(|meta| meta.is_file())
            {
                return Some(path);
            }
        }
        None
    }

    /// Sets the legacy pack directory aside as `pack.migrated`. An existing `pack.migrated` is
    /// never replaced: a build since 0.10.5 set it aside without importing it, so it may hold
    /// records found nowhere else. `pack/` then stays where it is.
    pub async fn mark_migrated(&self, folder: &InstanceId) -> Result<(), InstanceError> {
        let dir = self.location_info.instance_pack_dir(folder);
        let target = dir.with_file_name(SET_ASIDE_PACK_DIR_NAME);
        if !dir.exists() {
            return Ok(());
        }
        if target.exists() {
            tracing::debug!(
                "Kept the legacy pack of {folder} in place: {} is already there",
                target.display()
            );
            return Ok(());
        }
        rename(&dir, &target).await.map_err(InstanceError::storage)
    }

    /// The record, or why its hash is not one.
    async fn read_pack_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Result<Result<PackFile, InvalidFileHash>, InstanceError> {
        let path = self.get_pack_file_path(instance_id, content_path);

        let v2: Result<PackFileV2, _> = read_toml_async(&path).await;
        let (file_name, stored_hash) = if let Ok(dto) = &v2 {
            (dto.file_name.clone(), dto.hash.clone())
        } else {
            let v1: PackFileV1 = read_toml_async(&path)
                .await
                .map_err(InstanceError::storage)?;
            (v1.file_name, v1.hash)
        };

        let hash = match parse_stored_hash(&file_name, &stored_hash) {
            Ok(hash) => hash,
            Err(err) => return Ok(Err(err)),
        };

        if let Ok(dto) = v2 {
            return Ok(Ok(dto.into_pack_file(hash)));
        }

        let v1: PackFileV1 = read_toml_async(&path)
            .await
            .map_err(InstanceError::storage)?;
        let migrated = v1.into_pack_file(hash);
        let _ = self
            .update_pack_file(instance_id, content_path, &migrated)
            .await;
        Ok(Ok(migrated))
    }

    fn get_pack_path(&self, instance_id: &InstanceId) -> PathBuf {
        self.location_info.instance_pack(instance_id)
    }

    fn get_pack_file_path(&self, instance_id: &InstanceId, content_path: &ContentPath) -> PathBuf {
        self.location_info
            .instance_pack_dir(instance_id)
            .join(content_path.to_path_buf())
            .with_extension("toml")
    }
}

#[async_trait]
impl PackStorage for FsPackStorage {
    async fn get_pack(&self, instance_id: &InstanceId) -> Result<Pack, InstanceError> {
        let dto: PackV2 = ensure_read_toml_async(&self.get_pack_path(instance_id))
            .await
            .map_err(InstanceError::storage)?;

        // An entry that fails the check can never name a file of an instance: it is dropped
        // rather than failing the read of the whole pack.
        Ok(Pack {
            files: dto
                .files
                .into_iter()
                .filter_map(|e| {
                    parse_stored_content_path(instance_id, &e.file).map(|file| PackEntry { file })
                })
                .collect(),
        })
    }

    async fn update_pack(
        &self,
        instance_id: &InstanceId,
        pack: &Pack,
    ) -> Result<(), InstanceError> {
        let dto = PackV2 {
            files: pack
                .files
                .iter()
                .map(|e| PackEntryV2 {
                    file: e.file.as_str().to_owned(),
                })
                .collect(),
        };
        write_toml_async(&self.get_pack_path(instance_id), &dto)
            .await
            .map_err(InstanceError::storage)?;
        Ok(())
    }

    async fn get_pack_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Result<PackFile, InstanceError> {
        self.read_pack_file(instance_id, content_path)
            .await?
            .map_err(InstanceError::storage)
    }

    async fn rehash_pack_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
        hash: &FileHash,
    ) -> Result<Option<PackFile>, InstanceError> {
        let path = self.get_pack_file_path(instance_id, content_path);
        if !tokio::fs::try_exists(&path)
            .await
            .map_err(InstanceError::storage)?
        {
            return Ok(None);
        }

        let v2: Result<PackFileV2, _> = read_toml_async(&path).await;
        let pack_file = if let Ok(dto) = v2 {
            dto.into_pack_file(hash.clone())
        } else {
            let v1: PackFileV1 = read_toml_async(&path)
                .await
                .map_err(InstanceError::storage)?;
            v1.into_pack_file(hash.clone())
        };
        self.update_pack_file(instance_id, content_path, &pack_file)
            .await?;
        Ok(Some(pack_file))
    }

    async fn find_pack_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Result<Option<PackFile>, InstanceError> {
        Ok(self.read_pack_file(instance_id, content_path).await?.ok())
    }

    async fn get_pack_files(
        &self,
        instance_id: &InstanceId,
    ) -> Result<HashMap<ContentPath, PackFile>, InstanceError> {
        let mut files = HashMap::new();

        for entry in self.get_pack(instance_id).await?.files {
            // A record with an invalid hash is left out, like a file nothing recorded.
            if let Ok(pack_file) = self.read_pack_file(instance_id, &entry.file).await? {
                files.insert(entry.file, pack_file);
            }
        }

        Ok(files)
    }

    async fn find_by_provider_id(
        &self,
        instance_id: &InstanceId,
        provider_id: &ProviderId,
        content_id: &ContentId,
    ) -> Result<Option<PackFile>, InstanceError> {
        let pack = self.get_pack(instance_id).await?;

        for entry in pack.files {
            if let Ok(pack_file) = self.get_pack_file(instance_id, &entry.file).await
                && let Some(update_map) = &pack_file.update
                && let Some(info) = update_map.get(provider_id)
                && &info.content_id == content_id
            {
                return Ok(Some(pack_file));
            }
        }

        Ok(None)
    }

    async fn update_pack_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
        pack_file: &PackFile,
    ) -> Result<(), InstanceError> {
        self.update_pack_file_many(
            instance_id,
            std::slice::from_ref(content_path),
            std::slice::from_ref(pack_file),
        )
        .await
    }

    async fn update_pack_file_many(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
        pack_files: &[PackFile],
    ) -> Result<(), InstanceError> {
        for (content_path, pack_file) in content_paths.iter().zip(pack_files) {
            let pack_file_path = self.get_pack_file_path(instance_id, content_path);
            let dto: PackFileV2 = pack_file.clone().into();
            write_toml_async(&pack_file_path, &dto)
                .await
                .map_err(InstanceError::storage)?;
        }

        let mut pack = self.get_pack(instance_id).await?;
        let mut changed = false;

        for path in content_paths {
            if !pack.files.iter().any(|entry| &entry.file == path) {
                pack.files.push(PackEntry { file: path.clone() });
                changed = true;
            }
        }

        if changed {
            pack.files.sort_by(|a, b| a.file.cmp(&b.file));
            pack.files.dedup_by_key(|item| item.file.clone());

            self.update_pack(instance_id, &pack).await?;
        }

        Ok(())
    }

    async fn remove_pack_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Result<(), InstanceError> {
        self.remove_pack_file_many(instance_id, std::slice::from_ref(content_path))
            .await
    }

    async fn remove_pack_file_many(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError> {
        let instance_dir = self.location_info.instance_dir(instance_id);
        let mut success_deleted = Vec::new();

        for content_path in content_paths {
            let mut file_path = instance_dir.join(content_path.to_path_buf());

            if !file_path.exists() {
                file_path =
                    PathBuf::from(format!("{}{DISABLED_SUFFIX}", file_path.to_string_lossy()));
            }

            let _ = remove_file(file_path).await;

            let pack_file_path = self.get_pack_file_path(instance_id, content_path);

            if remove_file(&pack_file_path).await.is_ok() {
                success_deleted.push(content_path);
            }
        }

        let mut pack = self.get_pack(instance_id).await?;
        pack.files.retain(|e| !success_deleted.contains(&&e.file));
        pack.files.dedup_by_key(|item| item.file.clone());
        self.update_pack(instance_id, &pack).await
    }

    async fn remove_all_for_instance(&self, instance_id: &InstanceId) -> Result<(), InstanceError> {
        let pack_dir = self.location_info.instance_pack_dir(instance_id);

        if pack_dir.exists() {
            remove_dir_all(&pack_dir)
                .await
                .map_err(InstanceError::storage)?;
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    fn sha1_hash(c: char) -> crate::shared::hash::FileHash {
        crate::shared::hash::FileHash::new(
            crate::shared::hash::HashAlgorithm::Sha1,
            c.to_string().repeat(40),
        )
        .unwrap()
    }

    use super::*;

    #[tokio::test]
    async fn should_drop_an_index_entry_that_is_not_a_content_path_when_reading() {
        let temp = TempDir::new().unwrap();
        let storage = FsPackStorage::new(Arc::new(LocationInfo::new(
            temp.path().join("settings"),
            temp.path().to_path_buf(),
        )));
        let id = InstanceId::try_from("inst").unwrap();
        let good = ContentPath::parse("mods/a.jar").unwrap();
        storage
            .update_pack_file(
                &id,
                &good,
                &PackFile::from_hash("a.jar".into(), sha1_hash('a')),
            )
            .await
            .unwrap();
        tokio::fs::write(
            storage.get_pack_path(&id),
            "[[files]]\nfile = \"../x.jar\"\n\n[[files]]\nfile = \"mods/a.jar\"\n\n\
             [[files]]\nfile = \".metadata/instance.json\"\n",
        )
        .await
        .unwrap();

        let pack = storage.get_pack(&id).await.unwrap();
        let files = storage.get_pack_files(&id).await.unwrap();

        assert_eq!(pack.files.len(), 1);
        assert_eq!(pack.files[0].file, good);
        assert_eq!(files.len(), 1);
        assert_eq!(files[&good].hash, sha1_hash('a'));
    }

    #[tokio::test]
    async fn should_drop_an_index_entry_that_changes_when_normalized() {
        let temp = TempDir::new().unwrap();
        let storage = FsPackStorage::new(Arc::new(LocationInfo::new(
            temp.path().join("settings"),
            temp.path().to_path_buf(),
        )));
        let id = InstanceId::try_from("inst").unwrap();
        let good = ContentPath::parse("mods/a.jar").unwrap();
        storage
            .update_pack_file(
                &id,
                &good,
                &PackFile::from_hash("a.jar".into(), sha1_hash('a')),
            )
            .await
            .unwrap();
        tokio::fs::write(
            storage.get_pack_path(&id),
            r#"[[files]]
file = 'mods\a.jar'

[[files]]
file = "mods/a.jar"
"#,
        )
        .await
        .unwrap();

        let pack = storage.get_pack(&id).await.unwrap();

        assert_eq!(pack.files.len(), 1);
        assert_eq!(pack.files[0].file, good);
    }

    const V2_RECORD: &str = r#"
file-name = "sodium.jar"
hash = "bad"
update-provider-id = "aether#modrinth"

[update."aether#modrinth"]
content-id = "AANobbMI"
version = "v1"
"#;

    const V1_RECORD: &str = r#"
file-name = "sodium.jar"
hash = "bad"
update-provider = "modrinth"

[update.modrinth]
project_id = "AANobbMI"
version = "v1"
"#;

    async fn rehash_stored(
        temp: &TempDir,
        record: &str,
    ) -> (FsPackStorage, InstanceId, ContentPath, PackFile) {
        let storage = FsPackStorage::new(Arc::new(LocationInfo::new(
            temp.path().join("settings"),
            temp.path().to_path_buf(),
        )));
        let id = InstanceId::try_from("inst").unwrap();
        let path = ContentPath::parse("mods/sodium.jar").unwrap();
        let file = storage.get_pack_file_path(&id, &path);
        tokio::fs::create_dir_all(file.parent().unwrap())
            .await
            .unwrap();
        tokio::fs::write(&file, record).await.unwrap();

        let rehashed = storage
            .rehash_pack_file(&id, &path, &sha1_hash('c'))
            .await
            .unwrap()
            .expect("the record exists");
        (storage, id, path, rehashed)
    }

    #[rstest::rstest]
    #[case::v2(V2_RECORD)]
    #[case::v1(V1_RECORD)]
    #[tokio::test]
    async fn should_replace_only_the_hash_when_rehashing_a_stored_record(#[case] record: &str) {
        let temp = TempDir::new().unwrap();
        let (storage, id, path, rehashed) = rehash_stored(&temp, record).await;

        let provider: ProviderId = "aether#modrinth".parse().unwrap();
        assert_eq!(rehashed.hash, sha1_hash('c'));
        assert_eq!(rehashed.update_provider_id, Some(provider.clone()));
        assert_eq!(
            rehashed.update.as_ref().unwrap()[&provider].content_id,
            ContentId::try_from("AANobbMI").unwrap()
        );
        let written = storage.get_pack_file(&id, &path).await.unwrap();
        assert_eq!(written.hash, sha1_hash('c'));
        assert_eq!(written.update_provider_id, Some(provider));
        let text = tokio::fs::read_to_string(storage.get_pack_file_path(&id, &path))
            .await
            .unwrap();
        assert!(text.contains("update-provider-id"), "{text}");
    }

    #[tokio::test]
    async fn should_return_none_when_rehashing_a_file_with_no_record() {
        let temp = TempDir::new().unwrap();
        let storage = FsPackStorage::new(Arc::new(LocationInfo::new(
            temp.path().join("settings"),
            temp.path().to_path_buf(),
        )));

        let rehashed = storage
            .rehash_pack_file(
                &InstanceId::try_from("inst").unwrap(),
                &ContentPath::parse("mods/a.jar").unwrap(),
                &sha1_hash('c'),
            )
            .await
            .unwrap();

        assert!(rehashed.is_none());
    }
}
