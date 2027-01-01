//! Finds out what the files of an instance without a source are, by their bytes, and records it:
//! from then on they are shown and updated as the files installed from a catalog.
//!
//! The files are read and the provider is asked without the instance's lock: gigabytes and the
//! network must not keep the user from enabling a mod or launching the game, and a provider that
//! is a plugin may itself ask for the lock. What was read is checked again under the lock.
//!
//! It is all or nothing: a provider that fails, or a search called off, links no file.

use std::{
    collections::{HashMap, HashSet},
    path::Path,
    sync::Arc,
    time::SystemTime,
};

use async_trait::async_trait;
use futures::{StreamExt, stream};

mod search_progress;

use search_progress::SearchProgress;

use super::{
    content_dependencies::{is_loaded_by_game, type_by_folder},
    install_plan_executor::{CONCURRENT_HASHES, TargetGame, in_content_folder, override_key},
    platform_provider::{find_provider_for_platform, served_platforms},
};
use crate::{
    features::{
        events::{
            EventEmitterExt, InstanceEvent, InstanceEventType, ProgressService, ProgressStage,
            SharedEventEmitter,
        },
        instance::{
            ContentFileService, ContentFileUpdateInfo, ContentId, ContentIdentity, ContentPath,
            ContentProvider, ContentProviderRejection, ContentType, InstallCancellations,
            InstallReason, Instance, InstanceError, InstanceId, InstanceLocks, InstanceStorage,
            PackFile, PackStorage, PlanOrigin, PlatformId, PlatformProviderSelection, ProviderId,
            app::{
                CallOff, LocatedContentFile, PublishedFile, enabled_path,
                ports::LinkContentSourcesUseCasePort,
            },
        },
    },
    shared::{
        capability::CapabilityRegistry,
        error::shared_source,
        hash::{FileHash, infra::sha1_file_hash_checked_async},
        limits::IDENTIFY_FILES_TIMEOUT,
        request_client::RequestError,
    },
};

/// How many files the provider is asked about in one request.
const IDENTIFY_BATCH_SIZE: usize = 100;

pub struct LinkContentSources {
    pub instance_id: InstanceId,
    /// Whom to ask.
    pub provider_id: ProviderId,
    /// The files to look up. Those that have a source are passed over.
    pub content_paths: Vec<ContentPath>,
}

/// What became of each file that had no source.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct LinkedContentSources {
    /// Including those that got a source from elsewhere during the search.
    pub linked: Vec<ContentPath>,
    /// Not known to the provider, or not of a kind the game loads.
    pub not_found: Vec<ContentPath>,
    /// By project.
    pub copies: Vec<ContentCopies>,
    /// Mods made for another loader than the instance's.
    pub other_loader: Vec<ContentPath>,
    /// Could not be read, or changed during the search.
    pub unchecked: Vec<ContentPath>,
}

/// The files of one project that were not linked. Installing another version of it replaces every
/// file linked to it, so only one may be.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ContentCopies {
    /// What is linked to the project, now or before; none when nothing tells which file to link.
    pub linked: Vec<ContentPath>,
    pub files: Vec<ContentPath>,
}

pub struct LinkContentSourcesUseCase {
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    platform_selection: Arc<dyn PlatformProviderSelection>,
    instance_storage: Arc<dyn InstanceStorage>,
    pack_storage: Arc<dyn PackStorage>,
    content_file_service: Arc<dyn ContentFileService>,
    instance_locks: Arc<InstanceLocks>,
    cancellations: Arc<InstallCancellations>,
    progress_service: Arc<dyn ProgressService>,
    event_emitter: SharedEventEmitter,
}

/// A file looked at, without the lock.
struct Looked {
    content_path: ContentPath,
    outcome: Outcome,
}

enum Outcome {
    Read(ReadFile),
    Unreadable,
    /// Not a file the game would load: nobody is asked about it.
    PassedOver,
}

struct ReadFile {
    sha1: FileHash,
    /// As it was before it was read.
    stamp: FileStamp,
}

/// What tells that a file was written to.
#[derive(Debug, PartialEq, Eq)]
struct FileStamp {
    size: u64,
    modified: Option<SystemTime>,
}

/// What the provider told, and how the records name it.
struct Answers {
    published: HashMap<FileHash, PublishedFile>,
    /// The provider to record the contents of each platform under.
    recorded_under: HashMap<PlatformId, ProviderId>,
    /// What each registered provider serves.
    platforms: HashMap<ProviderId, Option<PlatformId>>,
}

/// A file the provider knows, which may be linked unless its project has another one.
struct FoundFile {
    content_path: ContentPath,
    sha1: FileHash,
    identity: ContentIdentity,
    is_disabled: bool,
    record: PackFile,
}

/// What a file turned out to be.
enum Finding {
    /// It has a source already.
    Linked,
    NotFound,
    OtherLoader,
    Unchecked,
    Found(Box<FoundFile>),
}

impl FileStamp {
    async fn of(path: &Path) -> Option<Self> {
        let metadata = tokio::fs::metadata(path).await.ok()?;
        Some(Self {
            size: metadata.len(),
            modified: metadata.modified().ok(),
        })
    }
}

impl Answers {
    /// Whether `record` names `content_id` of `platform`. A provider that is not registered may
    /// serve any platform: the ids of two hardly ever coincide.
    fn is_recorded_as(
        &self,
        record: &PackFile,
        platform: &PlatformId,
        content_id: &ContentId,
    ) -> bool {
        record.update.iter().flatten().any(|(provider_id, info)| {
            info.content_id == *content_id
                && self
                    .platforms
                    .get(provider_id)
                    .is_none_or(|served| served.as_ref() == Some(platform))
        })
    }
}

fn has_source(record: &PackFile) -> bool {
    record.update_provider_id.is_some()
}

impl LinkContentSourcesUseCase {
    #[expect(
        clippy::too_many_arguments,
        reason = "one collaborator per argument, wired once in the DI container"
    )]
    pub fn new(
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        platform_selection: Arc<dyn PlatformProviderSelection>,
        instance_storage: Arc<dyn InstanceStorage>,
        pack_storage: Arc<dyn PackStorage>,
        content_file_service: Arc<dyn ContentFileService>,
        instance_locks: Arc<InstanceLocks>,
        cancellations: Arc<InstallCancellations>,
        progress_service: Arc<dyn ProgressService>,
        event_emitter: SharedEventEmitter,
    ) -> Self {
        Self {
            provider_registry,
            platform_selection,
            instance_storage,
            pack_storage,
            content_file_service,
            instance_locks,
            cancellations,
            progress_service,
            event_emitter,
        }
    }

    pub async fn execute(
        &self,
        input: LinkContentSources,
    ) -> Result<LinkedContentSources, InstanceError> {
        let LinkContentSources {
            instance_id,
            provider_id,
            content_paths,
        } = input;

        let provider = self
            .provider_registry
            .find_by_plugin_and_capability_id(&provider_id.plugin_id, &provider_id.capability_id)
            .await
            .map_err(|_| InstanceError::ContentProviderNotFound {
                plugin_id: provider_id.plugin_id.to_string(),
                capability_id: provider_id.capability_id.to_string(),
            })?
            .capability;
        if !provider.identifies_files() {
            return Err(provider.unsupported("identify_files"));
        }

        // Held until the search is over: the removal of the instance calls it off, and waits for
        // the files being read to be closed.
        let registered = self.cancellations.register(&instance_id);
        let instance = self.instance_storage.get(&instance_id).await?;
        let files = self.without_source(&instance_id, content_paths).await?;
        if files.is_empty() {
            return Ok(LinkedContentSources::default());
        }

        let progress = SearchProgress::start(
            self.progress_service.clone(),
            &instance,
            files.len(),
            &registered,
        )
        .await;
        let result = self
            .search(&instance_id, provider.as_ref(), files, &progress)
            .await;
        progress.end(&result).await;

        let sources = result?;
        if !sources.linked.is_empty() {
            self.event_emitter
                .emit_safe(InstanceEvent {
                    event: InstanceEventType::Edited,
                    instance_id,
                })
                .await;
        }
        Ok(sources)
    }

    /// Those of `content_paths` no record tells the source of, each file once.
    async fn without_source(
        &self,
        instance_id: &InstanceId,
        content_paths: Vec<ContentPath>,
    ) -> Result<Vec<ContentPath>, InstanceError> {
        let records = self.pack_storage.get_pack_files(instance_id).await?;
        let mut seen = HashSet::new();
        Ok(content_paths
            .into_iter()
            .filter(|path| !records.get(path).is_some_and(has_source))
            .filter(|path| seen.insert(path.file_system_key()))
            .collect())
    }

    async fn search(
        &self,
        instance_id: &InstanceId,
        provider: &dyn ContentProvider,
        files: Vec<ContentPath>,
        progress: &SearchProgress,
    ) -> Result<LinkedContentSources, InstanceError> {
        let looked = self.look_at(instance_id, files, progress).await?;
        progress.set_stage(ProgressStage::Identifying).await;
        let answers = self.ask(provider, &looked, &progress.call_off).await?;

        let _lock = progress
            .call_off
            .unless_called_off(async { Ok(self.instance_locks.lock(instance_id).await) })
            .await?;
        progress.commit().await?;
        self.link(instance_id, looked, &answers).await
    }

    /// Read `files`, several at once. Called off, it still waits for the reads begun, which stop
    /// at their next chunk: a removal must not come upon an open file.
    async fn look_at(
        &self,
        instance_id: &InstanceId,
        files: Vec<ContentPath>,
        progress: &SearchProgress,
    ) -> Result<Vec<Looked>, InstanceError> {
        // Collected first: a stream over the borrowing iterator is not `Send`.
        let looking: Vec<_> = files
            .into_iter()
            .map(|content_path| async move {
                let outcome = self
                    .read(instance_id, &content_path, &progress.call_off)
                    .await;
                // Called off, the files left are passed over, and were not checked.
                if !progress.call_off.is_called_off() {
                    progress.step().await;
                }
                Looked {
                    content_path,
                    outcome,
                }
            })
            .collect();
        let looked = stream::iter(looking)
            .buffered(CONCURRENT_HASHES)
            .collect()
            .await;

        if progress.call_off.is_called_off() {
            return Err(InstanceError::Cancelled);
        }
        Ok(looked)
    }

    /// The recorded hash is not trusted: the user may have replaced the file, and what is found
    /// by it is recorded for good.
    async fn read(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
        call_off: &CallOff,
    ) -> Outcome {
        if !in_content_folder(content_path) || !is_loaded_by_game(content_path) {
            return Outcome::PassedOver;
        }
        if call_off.is_called_off() {
            return Outcome::Unreadable;
        }
        let Some((located, stamp)) = self.locate(instance_id, content_path).await else {
            return Outcome::Unreadable;
        };

        let check = {
            let call_off = call_off.clone();
            move || {
                if call_off.is_called_off() {
                    Err(std::io::ErrorKind::Interrupted.into())
                } else {
                    Ok(())
                }
            }
        };
        match sha1_file_hash_checked_async(located.path, check).await {
            Ok(sha1) => Outcome::Read(ReadFile { sha1, stamp }),
            Err(err) => {
                if !call_off.is_called_off() {
                    tracing::warn!("Could not read \"{content_path}\": {err}");
                }
                Outcome::Unreadable
            }
        }
    }

    /// The file of `content_path` and its stamp; `None` when there is none to read.
    async fn locate(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Option<(LocatedContentFile, FileStamp)> {
        let located = self
            .content_file_service
            .locate_content_file(instance_id, content_path)
            .await
            .unwrap_or_else(|err| {
                tracing::warn!("\"{content_path}\" is not read: {err}");
                None
            })?;
        let stamp = FileStamp::of(&located.path).await?;
        Some((located, stamp))
    }

    async fn ask(
        &self,
        provider: &dyn ContentProvider,
        looked: &[Looked],
        call_off: &CallOff,
    ) -> Result<Answers, InstanceError> {
        let sha1s: Vec<FileHash> = looked
            .iter()
            .filter_map(|file| match &file.outcome {
                Outcome::Read(read) => Some(read.sha1.clone()),
                Outcome::Unreadable | Outcome::PassedOver => None,
            })
            .collect::<HashSet<_>>()
            .into_iter()
            .collect();

        let mut published = HashMap::new();
        for batch in sha1s.chunks(IDENTIFY_BATCH_SIZE) {
            let answer = async {
                tokio::time::timeout(IDENTIFY_FILES_TIMEOUT, provider.identify_files(batch))
                    .await
                    .unwrap_or_else(|_| Err(unanswered(provider)))
            };
            published.extend(call_off.unless_called_off(answer).await?);
        }

        let platforms: HashSet<&PlatformId> = published
            .values()
            .map(|file: &PublishedFile| &file.identity.platform)
            .collect();
        let mut recorded_under = HashMap::new();
        for platform in platforms {
            // The one an install of the content is recorded under: it would not recognise the file
            // otherwise, and put a second copy next to it.
            let chosen = find_provider_for_platform(
                self.provider_registry.as_ref(),
                self.platform_selection.as_ref(),
                platform,
            )
            .await?;
            let recorder = chosen.as_deref().unwrap_or(provider);
            recorded_under.insert(platform.clone(), recorder.provider_id());
        }

        Ok(Answers {
            recorded_under,
            platforms: served_platforms(self.provider_registry.as_ref()).await?,
            published,
        })
    }

    /// Record the sources of the files looked at, under the instance's lock.
    async fn link(
        &self,
        instance_id: &InstanceId,
        looked: Vec<Looked>,
        answers: &Answers,
    ) -> Result<LinkedContentSources, InstanceError> {
        let instance = self.instance_storage.get(instance_id).await?;
        let game = TargetGame::new(instance.game_version.clone(), instance.loader);
        let mut records = self.pack_storage.get_pack_files(instance_id).await?;
        let mut sources = LinkedContentSources::default();

        let mut projects: HashMap<(PlatformId, ContentId), Vec<FoundFile>> = HashMap::new();
        for file in looked {
            let content_path = file.content_path.clone();
            match self
                .compare(instance_id, file, answers, &game, &mut records)
                .await?
            {
                Finding::Linked => sources.linked.push(content_path),
                Finding::NotFound => sources.not_found.push(content_path),
                Finding::OtherLoader => sources.other_loader.push(content_path),
                Finding::Unchecked => sources.unchecked.push(content_path),
                Finding::Found(found) => {
                    let project = (
                        found.identity.platform.clone(),
                        found.identity.content_id.clone(),
                    );
                    projects.entry(project).or_default().push(*found);
                }
            }
        }

        let mut to_link = Vec::new();
        for ((platform, content_id), files) in projects {
            let recorded = self
                .recorded_files(instance_id, &records, |record| {
                    answers.is_recorded_as(record, &platform, &content_id)
                })
                .await;
            let (chosen, copies) = choose_one(files, recorded);
            to_link.extend(chosen);
            sources.copies.extend(copies);
        }
        sources.copies.sort_by(|a, b| a.files.cmp(&b.files));
        to_link.sort_by(|a, b| a.content_path.cmp(&b.content_path));

        let pack = PackFiles::of(&instance, &records);
        let (paths, files): (Vec<_>, Vec<_>) = to_link
            .into_iter()
            .map(|file| {
                let provider_id = &answers.recorded_under[&file.identity.platform];
                let is_users = !pack.may_include(&file.content_path);
                (
                    file.content_path.clone(),
                    linked_record(file, provider_id, is_users),
                )
            })
            .unzip();
        if !paths.is_empty() {
            self.pack_storage
                .update_pack_file_many(instance_id, &paths, &files)
                .await?;
        }
        sources.linked.extend(paths);
        Ok(sources)
    }

    /// What the file turned out to be, by its record and the disk as they are now. A source its
    /// record got from elsewhere is put into `records`.
    async fn compare(
        &self,
        instance_id: &InstanceId,
        file: Looked,
        answers: &Answers,
        game: &TargetGame,
        records: &mut HashMap<ContentPath, PackFile>,
    ) -> Result<Finding, InstanceError> {
        let Looked {
            content_path,
            outcome,
        } = file;
        if records.get(&content_path).is_some_and(has_source) {
            return Ok(Finding::Linked);
        }
        let read = match outcome {
            Outcome::Read(read) => read,
            Outcome::Unreadable => return Ok(Finding::Unchecked),
            Outcome::PassedOver => return Ok(Finding::NotFound),
        };
        let unchanged = self
            .locate(instance_id, &content_path)
            .await
            .filter(|(_, stamp)| *stamp == read.stamp);
        let Some((located, _)) = unchanged else {
            return Ok(Finding::Unchecked);
        };
        let Some(published) = answers.published.get(&read.sha1) else {
            return Ok(Finding::NotFound);
        };
        // The search for the mods another one needs trusts a record without looking at its loader:
        // linked, the file would keep the right build from being installed.
        if type_by_folder(&content_path) == Some(ContentType::Mod)
            && !game.loads_mod_for(&published.loaders)
        {
            return Ok(Finding::OtherLoader);
        }

        let record = self
            .record_of(instance_id, &content_path, &located, &read.sha1, records)
            .await?;
        if has_source(&record) {
            records.insert(content_path, record);
            return Ok(Finding::Linked);
        }
        Ok(Finding::Found(Box::new(FoundFile {
            content_path,
            sha1: read.sha1,
            identity: published.identity.clone(),
            is_disabled: located.disabled,
            record,
        })))
    }

    /// The record of the file, made when it has none. One that is there with an unusable hash, and
    /// so is not among `records`, may have a source all the same.
    async fn record_of(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
        located: &LocatedContentFile,
        sha1: &FileHash,
        records: &HashMap<ContentPath, PackFile>,
    ) -> Result<PackFile, InstanceError> {
        if let Some(record) = records.get(content_path) {
            return Ok(record.clone());
        }
        let file_name = located.path.file_name().map_or_else(
            || content_path.file_name().to_owned(),
            |name| name.to_string_lossy().into_owned(),
        );
        self.pack_storage
            .insert_pack_file_if_absent(
                instance_id,
                content_path,
                &PackFile::from_hash(file_name, sha1.clone()),
            )
            .await
    }

    /// The files on disk whose records match, each once, sorted. A record without its file is not
    /// in the way: the user deletes the old jar and puts in a new one.
    async fn recorded_files(
        &self,
        instance_id: &InstanceId,
        records: &HashMap<ContentPath, PackFile>,
        matches: impl Fn(&PackFile) -> bool,
    ) -> Vec<ContentPath> {
        let mut paths: Vec<ContentPath> = records
            .iter()
            .filter(|(_, record)| matches(record))
            .map(|(path, _)| enabled_path(path))
            .collect();
        paths.sort();
        let mut seen = HashSet::new();
        paths.retain(|path| seen.insert(override_key(path)));

        let mut on_disk = Vec::with_capacity(paths.len());
        for path in paths {
            let located = self
                .content_file_service
                .locate_content_file(instance_id, &path)
                .await;
            // One that leads out of the instance is there: the game follows it.
            if !matches!(located, Ok(None)) {
                on_disk.push(path);
            }
        }
        on_disk
    }
}

fn unanswered(provider: &dyn ContentProvider) -> InstanceError {
    ContentProviderRejection::Request(shared_source(RequestError::Unanswered {
        url: provider.provider_id().to_string(),
    }))
    .into()
}

/// Which of the `files` of one project to link, and the copies left, when its files `recorded`
/// before are these.
fn choose_one(
    files: Vec<FoundFile>,
    recorded: Vec<ContentPath>,
) -> (Option<FoundFile>, Option<ContentCopies>) {
    let chosen = if recorded.is_empty() && files.len() == 1 {
        Some(0)
    } else if recorded.is_empty() {
        let mut enabled = files
            .iter()
            .enumerate()
            .filter(|(_, file)| !file.is_disabled)
            .map(|(index, _)| index);
        enabled.next().filter(|_| enabled.next().is_none())
    } else {
        // A file may be recorded twice, as a pack lists it disabled: it is no copy of itself.
        files.iter().position(|file| {
            let key = override_key(&file.content_path);
            recorded.iter().all(|path| override_key(path) == key)
        })
    };

    let mut copies = files;
    let chosen = chosen.map(|index| copies.remove(index));
    if copies.is_empty() {
        return (chosen, None);
    }

    let mut files: Vec<_> = copies.into_iter().map(|file| file.content_path).collect();
    files.sort();
    let mut keys: HashSet<String> = files.iter().map(override_key).collect();
    let linked = chosen
        .iter()
        .map(|file| file.content_path.clone())
        .chain(recorded)
        .filter(|path| keys.insert(override_key(path)))
        .collect();
    (chosen, Some(ContentCopies { linked, files }))
}

/// The files the pack of an instance is recorded to have brought.
struct PackFiles {
    /// As [`override_key`] gives them; `None` for an instance without a pack.
    keys: Option<HashSet<String>>,
}

impl PackFiles {
    fn of(instance: &Instance, records: &HashMap<ContentPath, PackFile>) -> Self {
        let keys = instance.pack_info.as_ref().map(|pack_info| {
            let pack = PlanOrigin {
                provider_id: pack_info.provider_id.clone(),
                content_id: pack_info.modpack_id.clone(),
            };
            records
                .iter()
                .filter(|(_, record)| record.installed_by.as_ref() == Some(&pack))
                .map(|(path, _)| override_key(path))
                .collect()
        });
        Self { keys }
    }

    /// Whether the file, recorded without an owner, may be the pack's: it is when the pack lists
    /// it disabled and so has another record of it, and cannot be told when the pack was installed
    /// by a launcher that recorded no owners.
    fn may_include(&self, content_path: &ContentPath) -> bool {
        self.keys
            .as_ref()
            .is_some_and(|keys| keys.is_empty() || keys.contains(&override_key(content_path)))
    }
}

/// The record of `file` with its source. `is_users`: should it have no owner, it is a file the
/// user chose, which an update of the pack leaves alone.
fn linked_record(file: FoundFile, provider_id: &ProviderId, is_users: bool) -> PackFile {
    let FoundFile {
        sha1,
        identity,
        record,
        ..
    } = file;
    let install_reason = match record.install_reason {
        _ if is_users && record.installed_by.is_none() => Some(InstallReason::Requested),
        // Told of the bytes that were there before.
        Some(InstallReason::Dependency) if record.hash != sha1 => None,
        reason => reason,
    };
    let source = ContentFileUpdateInfo {
        content_id: identity.content_id,
        version: Some(identity.version),
    };

    PackFile {
        hash: sha1,
        update_provider_id: Some(provider_id.clone()),
        update: Some(HashMap::from([(provider_id.clone(), source)])),
        install_reason,
        ..record
    }
}

#[async_trait]
impl LinkContentSourcesUseCasePort for LinkContentSourcesUseCase {
    async fn execute(
        &self,
        input: LinkContentSources,
    ) -> Result<LinkedContentSources, InstanceError> {
        self.execute(input).await
    }
}
