//! Which contents of an instance need some of its files: the search for dependencies turned
//! round. What each file that stays requires is asked of its own provider, by the version
//! installed, for all of them at once.
//!
//! Nothing here fails for a provider that does not answer: what could not be checked makes the
//! answer incomplete ([`ContentDependents::is_complete`]).

use std::{
    collections::{BTreeSet, HashMap, HashSet},
    path::Path,
    sync::Arc,
    time::SystemTime,
};

use async_trait::async_trait;
use futures::{StreamExt, future::join_all, stream};
use tokio::time::{Instant, timeout_at};

use super::{
    CONCURRENT_REQUESTS, identified_files::FileIdentifier, installed_contents::is_loaded_by_game,
    requests::stops_install,
};
use crate::{
    features::instance::{
        ContentDependents, ContentFileService, ContentId, ContentMetadataCache, ContentPath,
        ContentProvider, ContentType, ContentVersionDependencyType, ContentVersionId,
        InstanceError, InstanceId, PackFile, PackStorage, PlatformId, ProviderId,
        VersionRequirements,
        app::{
            ports::FindContentDependentsUseCasePort,
            use_cases::content_provider::install_plan_executor::override_key,
        },
    },
    shared::{
        capability::CapabilityRegistry,
        hash::{FileHash, HashAlgorithm},
        limits::DEPENDENTS_TIMEOUT,
    },
};

/// What the ids of a content are of: a platform, or a provider without one.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
enum Namespace {
    Platform(PlatformId),
    Provider(ProviderId),
}

type ContentRef = (Namespace, ContentId);
type VersionRef = (Namespace, ContentVersionId);

impl Installed {
    fn is_mod(&self) -> bool {
        let path = Path::new(self.path.as_str());
        ContentType::get_from_parent_folder(path) == Some(ContentType::Mod)
    }
}

/// A file the game loads, with what is known it is.
struct Installed {
    path: ContentPath,
    disabled: bool,
    removed: bool,
    /// The sha1 it is recorded with.
    sha1: Option<FileHash>,
    contents: HashSet<ContentRef>,
    versions: HashSet<VersionRef>,
    /// Whom to ask what it requires, and by which version.
    version: Option<(ProviderId, ContentVersionId)>,
    /// Whether a record names a source of it, one that cannot be asked included.
    is_recorded: bool,
}

type Providers = HashMap<ProviderId, Arc<dyn ContentProvider>>;

fn namespace(provider: &dyn ContentProvider) -> Namespace {
    provider.metadata().platform.clone().map_or_else(
        || Namespace::Provider(provider.provider_id()),
        Namespace::Platform,
    )
}

pub struct FindContentDependentsUseCase {
    pack_storage: Arc<dyn PackStorage>,
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    content_file_service: Arc<dyn ContentFileService>,
    cache: Arc<dyn ContentMetadataCache>,
}

impl FindContentDependentsUseCase {
    pub fn new(
        pack_storage: Arc<dyn PackStorage>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        content_file_service: Arc<dyn ContentFileService>,
        cache: Arc<dyn ContentMetadataCache>,
    ) -> Self {
        Self {
            pack_storage,
            provider_registry,
            content_file_service,
            cache,
        }
    }

    pub async fn execute(
        &self,
        instance_id: InstanceId,
        content_paths: Vec<ContentPath>,
    ) -> Result<ContentDependents, InstanceError> {
        let providers: Providers = self
            .provider_registry
            .list()
            .await
            .map_err(|_| InstanceError::CapabilityOperationError)?
            .into_iter()
            .map(|entry| (entry.capability.provider_id(), entry.capability))
            .collect();

        let removed: HashSet<String> = content_paths.iter().map(override_key).collect();
        let mut is_complete = true;
        let mut files = self
            .installed(&instance_id, &providers, &removed, &mut is_complete)
            .await?;
        // Nothing stays to need anything, whatever the removed files are.
        if files.iter().all(|file| file.removed) {
            return Ok(ContentDependents {
                content_paths: Vec::new(),
                is_complete,
            });
        }
        // One for all the sources: the question is on screen meanwhile. Telling what the files
        // are has a half of it, so that there is time left to ask what they require.
        let start = Instant::now();
        let deadline = start + DEPENDENTS_TIMEOUT;
        self.identify(
            &instance_id,
            &providers,
            &mut files,
            start + DEPENDENTS_TIMEOUT / 2,
        )
        .await;

        let lost = lost_by_removal(&providers, &files, &mut is_complete);
        if lost.contents.is_empty() {
            return Ok(ContentDependents {
                content_paths: Vec::new(),
                is_complete,
            });
        }

        let content_paths = self
            .dependents(&providers, &files, &lost, deadline, &mut is_complete)
            .await;
        Ok(ContentDependents {
            content_paths: content_paths.into_iter().collect(),
            is_complete,
        })
    }

    /// The files of the instance the game loads or would load once enabled, each with what its
    /// record says it is.
    async fn installed(
        &self,
        instance_id: &InstanceId,
        providers: &Providers,
        removed: &HashSet<String>,
        is_complete: &mut bool,
    ) -> Result<Vec<Installed>, InstanceError> {
        let mut records: HashMap<String, Vec<PackFile>> = HashMap::new();
        for (path, record) in self.pack_storage.get_pack_files(instance_id).await? {
            records.entry(override_key(&path)).or_default().push(record);
        }

        let mut paths = BTreeSet::new();
        for content_type in ContentType::iterator() {
            let listed = self
                .content_file_service
                .list_content_files(instance_id, content_type)
                .await;
            match listed {
                Ok(listed) => paths.extend(listed.into_iter().filter(is_loaded_by_game)),
                Err(err) => {
                    let folder = content_type.get_folder();
                    tracing::warn!("Could not list \"{folder}\" of \"{instance_id}\": {err}");
                    *is_complete = false;
                }
            }
        }

        let mut files = Vec::with_capacity(paths.len());
        for path in paths {
            let located = self
                .content_file_service
                .locate_content_file(instance_id, &path)
                .await;
            let disabled = match located {
                Ok(Some(located)) => located.disabled,
                Ok(None) => continue,
                // A link out of the instance: the game follows it.
                Err(err) => {
                    tracing::warn!("\"{path}\" is taken for enabled: {err}");
                    false
                }
            };

            let key = override_key(&path);
            let mut file = Installed {
                disabled,
                removed: removed.contains(&key),
                sha1: None,
                contents: HashSet::new(),
                versions: HashSet::new(),
                version: None,
                is_recorded: false,
                path,
            };
            let of_file = records.remove(&key).unwrap_or_default();
            if let [record] = of_file.as_slice()
                && record.hash.algorithm() == HashAlgorithm::Sha1
            {
                file.sha1 = Some(record.hash.clone());
            }
            // Not by `installed_by`: that is what was installed, the pack for each of its files,
            // and not what a file is.
            for record in &of_file {
                for (provider_id, info) in record.update.iter().flatten() {
                    file.is_recorded = true;
                    let Some(provider) = providers.get(provider_id) else {
                        continue;
                    };
                    let namespace = namespace(provider.as_ref());
                    file.contents
                        .insert((namespace.clone(), info.content_id.clone()));
                    let Some(version) = &info.version else {
                        continue;
                    };
                    file.versions.insert((namespace, version.clone()));
                    if file.version.is_none()
                        || record.update_provider_id.as_ref() == Some(provider_id)
                    {
                        file.version = Some((provider_id.clone(), version.clone()));
                    }
                }
            }
            files.push(file);
        }
        Ok(files)
    }

    /// Tell by their bytes, as the install does, the mods whose records name no version, and the
    /// files being removed whose records do not name them on the platform asked.
    async fn identify(
        &self,
        instance_id: &InstanceId,
        providers: &Providers,
        files: &mut [Installed],
        deadline: Instant,
    ) {
        let mut ids: Vec<_> = providers.keys().collect();
        ids.sort_by_key(ToString::to_string);
        for id in ids {
            let provider = providers[id].as_ref();
            let identifier =
                FileIdentifier::new(instance_id, provider, self.content_file_service.as_ref());
            if !identifier.is_supported() {
                continue;
            }
            let asked = namespace(provider);
            let unnamed: Vec<_> = files
                .iter()
                .filter(|file| {
                    if file.removed {
                        !file.contents.iter().any(|(of, _)| *of == asked)
                    } else {
                        file.version.is_none() && file.is_mod()
                    }
                })
                // The file being removed is read anew: it may have been replaced by hand.
                .map(|file| {
                    let sha1 = file.sha1.clone().filter(|_| !file.removed);
                    (file.path.clone(), sha1)
                })
                .collect();
            if unnamed.is_empty() {
                continue;
            }

            let answer = timeout_at(deadline, identifier.identify(unnamed)).await;
            for identified in answer.unwrap_or_default() {
                let identity = identified.published.identity;
                let Some(file) = files
                    .iter_mut()
                    .find(|file| file.path == identified.content_path)
                else {
                    continue;
                };
                let namespace = Namespace::Platform(identity.platform);
                file.contents
                    .insert((namespace.clone(), identity.content_id));
                file.versions.insert((namespace, identity.version.clone()));
                file.version
                    .get_or_insert_with(|| (id.clone(), identity.version));
            }
        }
    }

    /// The paths of the files that stay and require something `lost`.
    async fn dependents(
        &self,
        providers: &Providers,
        files: &[Installed],
        lost: &Lost,
        deadline: Instant,
        is_complete: &mut bool,
    ) -> BTreeSet<ContentPath> {
        let mut asked: HashMap<&ProviderId, Vec<(&Installed, &ContentVersionId)>> = HashMap::new();
        for file in files.iter().filter(|file| !file.removed) {
            match &file.version {
                Some((provider_id, version)) => {
                    asked.entry(provider_id).or_default().push((file, version));
                }
                // What a resource pack or a shader nobody knows needs is not guessed at. One
                // with a source is known to declare it, and could not be asked.
                None => *is_complete &= !file.is_mod() && !file.is_recorded,
            }
        }

        // At once: a source that keeps silent must not take the time of the others.
        let searches: Vec<_> = asked
            .into_iter()
            .map(|(provider_id, files)| {
                let provider = providers[provider_id].as_ref();
                self.dependents_of_provider(provider, files, lost, deadline)
            })
            .collect();
        let mut dependents = BTreeSet::new();
        for (found, is_all) in join_all(searches).await {
            dependents.extend(found);
            *is_complete &= is_all;
        }
        dependents
    }

    /// [`Self::dependents`] among the files of one provider, and whether all of them were
    /// checked.
    async fn dependents_of_provider(
        &self,
        provider: &dyn ContentProvider,
        files: Vec<(&Installed, &ContentVersionId)>,
        lost: &Lost,
        deadline: Instant,
    ) -> (BTreeSet<ContentPath>, bool) {
        let mut is_complete = true;
        let mut dependents = BTreeSet::new();
        let namespace = namespace(provider);
        let versions = files.iter().map(|(_, version)| (*version).clone());
        let requirements = self
            .requirements(provider, versions, deadline, &mut is_complete)
            .await;
        // Dependencies that name a version and not its content.
        let mut by_version = Vec::new();
        for (file, version) in files {
            let Some(requirements) = requirements.get(version) else {
                is_complete = false;
                continue;
            };
            for dependency in &requirements.required {
                let is_lost = match (&dependency.content_id, &dependency.version_id) {
                    (Some(content), _) => lost
                        .contents
                        .contains(&(namespace.clone(), content.clone())),
                    (None, Some(version)) => {
                        let named = (namespace.clone(), version.clone());
                        let is_lost = lost.versions.contains(&named);
                        if !is_lost {
                            by_version.push((file, named.1));
                        }
                        is_lost
                    }
                    (None, None) => {
                        is_complete = false;
                        false
                    }
                };
                if is_lost {
                    dependents.insert(file.path.clone());
                }
            }
        }

        by_version.retain(|(file, _)| !dependents.contains(&file.path));
        if by_version.is_empty() {
            return (dependents, is_complete);
        }
        let versions = by_version.iter().map(|(_, version)| version.clone());
        let named = self
            .requirements(provider, versions, deadline, &mut is_complete)
            .await;
        for (file, version) in by_version {
            let Some(named) = named.get(&version) else {
                is_complete = false;
                continue;
            };
            if lost
                .contents
                .contains(&(namespace.clone(), named.content_id.clone()))
            {
                dependents.insert(file.path.clone());
            }
        }
        (dependents, is_complete)
    }

    /// What each of `versions` requires, from the cache while it is fresh, and when the provider
    /// does not answer, which leaves the search incomplete. One that cannot be had is left out.
    async fn requirements(
        &self,
        provider: &dyn ContentProvider,
        versions: impl Iterator<Item = ContentVersionId>,
        deadline: Instant,
        is_complete: &mut bool,
    ) -> HashMap<ContentVersionId, VersionRequirements> {
        let provider_id = provider.provider_id();
        let mut seen = HashSet::new();
        let versions: Vec<_> = versions
            .filter(|version| seen.insert(version.clone()))
            .collect();
        let mut cached = self.cache.get_requirements(&provider_id, &versions).await;

        let now = SystemTime::now();
        let wanted: Vec<_> = versions
            .iter()
            .filter(|version| cached.get(*version).is_none_or(|item| item.is_stale(now)))
            .cloned()
            .collect();
        let mut requirements = HashMap::new();
        if !wanted.is_empty() {
            // Outside the future: what was told one by one before the deadline is kept.
            let mut answered = Vec::new();
            let fetch = fetch_requirements(provider, &wanted, &mut answered);
            if timeout_at(deadline, fetch).await.is_err() {
                tracing::warn!("Asking what the installed versions require took too long");
            }
            if !answered.is_empty() {
                self.cache.put_requirements(&provider_id, &answered).await;
            }
            requirements.extend(
                answered
                    .into_iter()
                    .map(|item| (item.version_id.clone(), item)),
            );
        }
        for version in versions {
            if let Some(item) = cached.remove(&version)
                && !requirements.contains_key(&version)
            {
                *is_complete &= !item.is_stale(now);
                requirements.insert(version, item.metadata);
            }
        }
        requirements
    }
}

/// What the provider says `versions` require: in one request, or one by one without such a
/// method, until it turns out not to answer at all.
async fn fetch_requirements(
    provider: &dyn ContentProvider,
    versions: &[ContentVersionId],
    answered: &mut Vec<VersionRequirements>,
) {
    match provider.get_version_requirements(versions).await {
        Ok(requirements) => {
            answered.extend(requirements);
            return;
        }
        Err(InstanceError::UnsupportedOperation { .. }) => {}
        Err(err) => {
            tracing::warn!("Could not ask what the installed versions require: {err}");
            return;
        }
    }

    // Collected first: a stream over the borrowing iterator is not `Send`.
    let requests: Vec<_> = versions
        .iter()
        .map(|id| async move { (id, provider.get_version(id).await) })
        .collect();
    let mut answers = stream::iter(requests).buffered(CONCURRENT_REQUESTS);
    while let Some((asked, answer)) = answers.next().await {
        match answer {
            // One of another version is not this one's word.
            Ok(version) if version.id == *asked => {
                answered.push(VersionRequirements {
                    version_id: version.id,
                    content_id: version.content_id,
                    required: version
                        .dependencies
                        .into_iter()
                        .filter(|dependency| {
                            dependency.dependency_type == ContentVersionDependencyType::Required
                        })
                        .collect(),
                });
            }
            Ok(_) => tracing::warn!("Asked about version {asked}, told about another"),
            Err(err) => {
                tracing::warn!("Could not ask what version {asked} requires: {err}");
                if stops_install(&err) || matches!(err, InstanceError::UnsupportedOperation { .. })
                {
                    break;
                }
            }
        }
    }
}

/// What the instance no longer has once the files are removed.
struct Lost {
    contents: HashSet<ContentRef>,
    versions: HashSet<VersionRef>,
}

/// A content that another enabled file has too is not lost.
fn lost_by_removal(providers: &Providers, files: &[Installed], is_complete: &mut bool) -> Lost {
    // What the files that stay name their dependencies by.
    let asked: HashSet<Namespace> = files
        .iter()
        .filter(|file| !file.removed)
        .filter_map(|file| file.version.as_ref())
        .map(|(provider_id, _)| namespace(providers[provider_id].as_ref()))
        .collect();
    let kept: HashSet<&ContentRef> = files
        .iter()
        .filter(|file| !file.removed && !file.disabled)
        .flat_map(|file| &file.contents)
        .collect();
    let mut lost = Lost {
        contents: HashSet::new(),
        versions: HashSet::new(),
    };
    for file in files.iter().filter(|file| file.removed) {
        let is_named = |namespace| file.contents.iter().any(|(of, _)| of == namespace);
        if file.contents.is_empty() || !asked.iter().all(is_named) {
            *is_complete = false;
        }
        if file.contents.iter().any(|content| kept.contains(content)) {
            continue;
        }
        lost.contents.extend(file.contents.iter().cloned());
        lost.versions.extend(file.versions.iter().cloned());
    }
    lost
}

#[async_trait]
impl FindContentDependentsUseCasePort for FindContentDependentsUseCase {
    async fn execute(
        &self,
        instance_id: InstanceId,
        content_paths: Vec<ContentPath>,
    ) -> Result<ContentDependents, InstanceError> {
        self.execute(instance_id, content_paths).await
    }
}
