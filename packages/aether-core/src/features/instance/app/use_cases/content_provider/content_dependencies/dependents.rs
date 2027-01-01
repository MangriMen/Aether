//! Which contents of an instance need some of its files: the search for dependencies turned
//! round. What each file that stays requires is asked of its own provider, by the version
//! installed, for all of them at once. The whole chain is told: what needs a file that needs a
//! removed one needs the removed one too.
//!
//! Nothing here fails for a provider that does not answer: what could not be checked makes the
//! answer incomplete ([`ContentDependents::is_complete`]).

mod chain;

use std::{
    collections::{BTreeSet, HashMap, HashSet},
    path::Path,
    sync::Arc,
    time::SystemTime,
};

use async_trait::async_trait;
use futures::{StreamExt, future::join_all, stream};
use tokio::time::{Instant, timeout_at};

use self::chain::Needs;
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

        let asked = asked_namespaces(&providers, &files);
        chain::check_named(
            files.iter().filter(|file| file.removed),
            &asked,
            &mut is_complete,
        );
        // With nothing lost at the start there is nothing to ask about.
        let removed: Vec<_> = files.iter().map(|file| file.removed).collect();
        if chain::lost_with(&files, &removed).contents.is_empty() {
            return Ok(ContentDependents {
                content_paths: Vec::new(),
                is_complete,
            });
        }

        let needs = self
            .needs(&providers, &files, deadline, &mut is_complete)
            .await;
        let content_paths = chain::dependents(&files, &needs, &asked, &mut is_complete);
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
    /// files being removed whose records do not name them on the platform asked. A mod that stays
    /// and is not named there is told by its recorded hash alone, reading nothing: it may be
    /// another copy of what is removed, or a link of the chain.
    async fn identify(
        &self,
        instance_id: &InstanceId,
        providers: &Providers,
        files: &mut [Installed],
        deadline: Instant,
    ) {
        let named_by = asked_namespaces(providers, files);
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
                    let is_named = file.contents.iter().any(|(of, _)| *of == asked);
                    if file.removed {
                        !is_named
                    } else {
                        let is_known_elsewhere =
                            !is_named && named_by.contains(&asked) && file.sha1.is_some();
                        file.is_mod() && (file.version.is_none() || is_known_elsewhere)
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

    /// What each file that stays requires.
    async fn needs(
        &self,
        providers: &Providers,
        files: &[Installed],
        deadline: Instant,
        is_complete: &mut bool,
    ) -> Vec<Needs> {
        let mut asked: HashMap<&ProviderId, Vec<(usize, &ContentVersionId)>> = HashMap::new();
        for (index, file) in files.iter().enumerate().filter(|(_, file)| !file.removed) {
            match &file.version {
                Some((provider_id, version)) => {
                    asked.entry(provider_id).or_default().push((index, version));
                }
                // What a resource pack or a shader nobody knows needs is not guessed at. One
                // with a source is known to declare it, and could not be asked.
                None => *is_complete &= !file.is_mod() && !file.is_recorded,
            }
        }

        // At once: a source that keeps silent must not take the time of the others.
        let searches: Vec<_> = asked
            .into_iter()
            .map(|(provider_id, asked)| {
                let provider = providers[provider_id].as_ref();
                self.needs_of_provider(provider, asked, files, deadline)
            })
            .collect();
        let mut needs = Vec::new();
        for (found, is_all) in join_all(searches).await {
            needs.extend(found);
            *is_complete &= is_all;
        }
        needs
    }

    /// [`Self::needs`] of the files of one provider, and whether all of them were told.
    async fn needs_of_provider(
        &self,
        provider: &dyn ContentProvider,
        asked: Vec<(usize, &ContentVersionId)>,
        files: &[Installed],
        deadline: Instant,
    ) -> (Vec<Needs>, bool) {
        let mut is_complete = true;
        let namespace = namespace(provider);
        let versions = asked.iter().map(|(_, version)| (*version).clone());
        let requirements = self
            .requirements(provider, versions, deadline, &mut is_complete)
            .await;
        let mut needs = Vec::with_capacity(asked.len());
        for (file, version) in asked {
            let Some(requirements) = requirements.get(version) else {
                is_complete = false;
                continue;
            };
            let mut need = Needs::of(file);
            for dependency in &requirements.required {
                match (&dependency.content_id, &dependency.version_id) {
                    (Some(content), _) => {
                        need.contents.insert((namespace.clone(), content.clone()));
                    }
                    (None, Some(version)) => {
                        need.versions.insert((namespace.clone(), version.clone()));
                    }
                    (None, None) => is_complete = false,
                }
            }
            needs.push(need);
        }

        // A version named without its content: an installed file tells it, or else the provider.
        let mut unknown = HashSet::new();
        for need in &mut needs {
            for named in &need.versions {
                let mut installed = files
                    .iter()
                    .filter(|file| file.versions.contains(named))
                    .flat_map(|file| &file.contents)
                    .filter(|(of, _)| *of == namespace)
                    .peekable();
                if installed.peek().is_none() {
                    unknown.insert(named.1.clone());
                }
                need.contents.extend(installed.cloned());
            }
        }
        if unknown.is_empty() {
            return (needs, is_complete);
        }
        let told = self
            .requirements(
                provider,
                unknown.iter().cloned(),
                deadline,
                &mut is_complete,
            )
            .await;
        for need in &mut needs {
            for (_, version) in need.versions.iter().filter(|(_, v)| unknown.contains(v)) {
                match told.get(version) {
                    Some(told) => {
                        let content = (namespace.clone(), told.content_id.clone());
                        need.contents.insert(content);
                    }
                    None => need.is_partly_unknown = true,
                }
            }
        }
        (needs, is_complete)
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

/// What the files that stay name their dependencies by.
fn asked_namespaces(providers: &Providers, files: &[Installed]) -> HashSet<Namespace> {
    files
        .iter()
        .filter(|file| !file.removed)
        .filter_map(|file| file.version.as_ref())
        .map(|(provider_id, _)| namespace(providers[provider_id].as_ref()))
        .collect()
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
