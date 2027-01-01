//! What a mod needs installed next to it.
//!
//! The dependencies the files of a plan name are followed level by level, each asked of the
//! provider of the mod itself, down to those that need nothing more. What the instance has is
//! left as it is: not updated, not enabled, and what it needs in turn is not looked at.
//!
//! Which failures stop the install: only those that go away when the user tries again or changes
//! a setting ([`requests::DependencyRequests`]). A dependency that cannot be had for good is
//! reported as missing, and the mod is installed without it.

use std::{collections::HashSet, sync::Arc};

use futures::{StreamExt, TryStreamExt, stream};

use super::install_plan_executor::{TargetGame, file_key, is_selected};
use crate::{
    features::instance::{
        ContentDependency, ContentDependencyStatus, ContentFileService, ContentId, ContentProvider,
        ContentSource, ContentVersionDependency, ContentVersionDependencyType, ContentVersionId,
        InstallFileEntry, InstallPlan, InstallReason, InstallTarget, InstanceError,
        InstanceStorage, PackStorage, PlanOrigin, PlatformId, app::enabled_path,
    },
    shared::{
        capability::CapabilityRegistry,
        limits::{MAX_INSTALL_DEPENDENCIES, MAX_NAMED_DEPENDENCIES},
    },
};

mod dependents;
mod identified_files;
mod installed_contents;
mod requests;

pub use dependents::FindContentDependentsUseCase;
use installed_contents::{AtPath, InstalledContents, Standing};
pub(super) use installed_contents::{is_loaded_by_game, type_by_folder};
use requests::{DependencyRequests, Wanted};

/// How many dependencies are asked about at once.
const CONCURRENT_REQUESTS: usize = 4;

/// Finds what a mod needs and the instance lacks. Shared by the install and its preview, so that
/// both come to the same.
pub struct ContentDependencies {
    pack_storage: Arc<dyn PackStorage>,
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    instance_storage: Arc<dyn InstanceStorage>,
    content_file_service: Arc<dyn ContentFileService>,
}

/// The dependencies of a plan.
#[derive(Debug, Default)]
pub(super) struct ResolvedDependencies {
    /// The files to install before those of the plan, those found last first: mostly a library
    /// before what needs it.
    pub(super) files: Vec<InstallFileEntry>,
    /// Everything found, in the order it was named.
    pub(super) dependencies: Vec<ContentDependency>,
}

/// A content as its platform names it. A provider without a platform has ids of its own, under
/// `None`.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
struct ContentKey {
    platform: Option<PlatformId>,
    content_id: ContentId,
}

/// What a search is for: both find the same files to install.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum SearchPurpose {
    /// The installed contents that clash are left out: the user has decided already, and looking
    /// for them may read every file of the instance while it is locked.
    Install,
    Preview,
}

impl ContentDependencies {
    pub fn new(
        pack_storage: Arc<dyn PackStorage>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        instance_storage: Arc<dyn InstanceStorage>,
        content_file_service: Arc<dyn ContentFileService>,
    ) -> Self {
        Self {
            pack_storage,
            provider_registry,
            instance_storage,
            content_file_service,
        }
    }

    /// What `plan`, which `provider` gave for `requested` and `origin` owns, needs besides its
    /// own files. Nothing for a plan that makes an instance or moves one to another game: that
    /// is a pack, which lists all it needs.
    pub(super) async fn of_plan(
        &self,
        provider: &dyn ContentProvider,
        plan: &InstallPlan,
        origin: &PlanOrigin,
        requested: &ContentId,
        purpose: SearchPurpose,
    ) -> Result<ResolvedDependencies, InstanceError> {
        let InstallTarget::Existing {
            instance_id,
            game: None,
        } = &plan.target
        else {
            return Ok(ResolvedDependencies::default());
        };
        let files: Vec<_> = plan.files.iter().filter(|file| is_selected(file)).collect();
        if files.iter().all(|file| file.dependencies.is_empty()) {
            return Ok(ResolvedDependencies::default());
        }

        let platform = provider.metadata().platform.clone();
        let own_key = |content_id: &ContentId| ContentKey {
            platform: platform.clone(),
            content_id: content_id.clone(),
        };
        let mut seen: HashSet<ContentKey> = files
            .iter()
            .filter_map(|file| content_key(&file.source))
            .collect();
        seen.extend([own_key(requested), own_key(&origin.content_id)]);

        // Not the game the request names: for a resource pack or a shader it has no loader, and
        // what those depend on is a mod.
        let instance = self.instance_storage.get(instance_id).await?;
        let game = TargetGame::new(instance.game_version, instance.loader);
        let installed =
            InstalledContents::load(self, instance_id, provider, origin, &seen, &game).await?;
        let search = DependencySearch {
            requests: DependencyRequests::new(provider, instance_id, &game),
            installed,
            claimed: files
                .iter()
                .map(|file| file_key(file.relative_path.as_str()))
                .collect(),
            platform,
            seen,
            seen_versions: HashSet::new(),
            named: 0,
            asked: 0,
            incompatible: Vec::new(),
            purpose,
            found: ResolvedDependencies::default(),
        };

        search
            .run(files.iter().flat_map(|file| &file.dependencies))
            .await
    }
}

/// The content a planned file is of, when its source tells.
fn content_key(source: &ContentSource) -> Option<ContentKey> {
    let (platform, content_id) = match source {
        ContentSource::Direct { identity, .. } => {
            let identity = identity.as_ref()?;
            (&identity.platform, &identity.content_id)
        }
        ContentSource::ProviderRef {
            platform,
            content_id,
            ..
        } => (platform, content_id),
    };
    Some(ContentKey {
        platform: Some(platform.clone()),
        content_id: content_id.clone(),
    })
}

/// One search for the dependencies of a plan, and what it has come across so far.
struct DependencySearch<'a> {
    requests: DependencyRequests<'a>,
    installed: InstalledContents<'a>,
    /// The platform of the provider asked: what the ids of the dependencies are of.
    platform: Option<PlatformId>,
    /// The contents that are settled: a second one asking for them gets what the first did.
    seen: HashSet<ContentKey>,
    /// The same for the dependencies that name a version and not its content.
    seen_versions: HashSet<ContentVersionId>,
    /// The paths taken by the files of the plan and of the dependencies ([`file_key`]).
    claimed: HashSet<String>,
    /// How many dependencies were looked at.
    named: usize,
    /// How many of them the provider was asked about.
    asked: usize,
    incompatible: Vec<ContentVersionDependency>,
    purpose: SearchPurpose,
    found: ResolvedDependencies,
}

impl DependencySearch<'_> {
    async fn run(
        mut self,
        dependencies: impl Iterator<Item = &ContentVersionDependency>,
    ) -> Result<ResolvedDependencies, InstanceError> {
        let mut level = self.required(dependencies.cloned());

        while !level.is_empty() {
            let lacking = self.lacking(level).await;
            let named = in_order(lacking.iter().map(|named| self.requests.pin(named))).await?;
            let wanted = self.identified(lacking, named).await;
            let files = in_order(wanted.iter().map(|wanted| self.requests.file_of(wanted))).await?;

            level = Vec::new();
            for (wanted, file) in wanted.into_iter().zip(files) {
                let needed = self.add(wanted, file).await;
                level.extend(self.required(needed));
            }
        }

        if self.purpose == SearchPurpose::Preview {
            self.report_incompatible().await;
        }
        // A run killed while it writes then rather leaves a library nobody uses than a mod without
        // its library. Not exact for a library that several need.
        self.found.files.reverse();
        Ok(self.found)
    }

    /// The required ones of `dependencies`; the incompatible are kept for the end of the search.
    fn required(
        &mut self,
        dependencies: impl IntoIterator<Item = ContentVersionDependency>,
    ) -> Vec<ContentVersionDependency> {
        let mut required = Vec::new();
        for dependency in dependencies {
            let list = match dependency.dependency_type {
                ContentVersionDependencyType::Required => &mut required,
                ContentVersionDependencyType::Incompatible => &mut self.incompatible,
                ContentVersionDependencyType::Optional | ContentVersionDependencyType::Embedded => {
                    continue;
                }
            };
            if self.named == MAX_NAMED_DEPENDENCIES {
                tracing::warn!(
                    "More than {MAX_NAMED_DEPENDENCIES} dependencies named, the rest is not looked at"
                );
                break;
            }
            self.named += 1;
            list.push(dependency);
        }
        required
    }

    /// The dependencies the provider has to be asked about. What is installed is told before any
    /// request, so that a mod whose libraries are there installs whatever their server says.
    async fn lacking(
        &mut self,
        level: Vec<ContentVersionDependency>,
    ) -> Vec<ContentVersionDependency> {
        let mut lacking = Vec::new();
        let mut left_out = 0_usize;
        for dependency in level {
            match (&dependency.content_id, &dependency.version_id) {
                (Some(content_id), _) => {
                    let key = self.key(content_id);
                    if !self.is_lacking(key, &dependency).await {
                        continue;
                    }
                }
                (None, Some(version_id)) => {
                    if !self.seen_versions.insert(version_id.clone()) {
                        continue;
                    }
                    if let Some(standing) = self.installed.find_version(version_id).await {
                        self.report_standing(&dependency, standing);
                        continue;
                    }
                }
                (None, None) => {
                    // Without any name there is nothing to tell the user either.
                    if dependency.file_name.is_some() {
                        self.report_missing(&dependency);
                    }
                    continue;
                }
            }

            if self.asked == MAX_INSTALL_DEPENDENCIES {
                left_out += 1;
                self.report_missing(&dependency);
            } else {
                self.asked += 1;
                lacking.push(dependency);
            }
        }
        if left_out > 0 {
            tracing::warn!(
                "More than {MAX_INSTALL_DEPENDENCIES} dependencies to resolve, {left_out} left out"
            );
        }
        lacking
    }

    /// Whether `key` is still to be had: neither settled before nor in the instance.
    async fn is_lacking(&mut self, key: ContentKey, dependency: &ContentVersionDependency) -> bool {
        if !self.seen.insert(key.clone()) {
            return false;
        }
        let Some(standing) = self.installed.find(&key).await else {
            return true;
        };
        self.report_standing(dependency, standing);
        false
    }

    /// What to ask for, by what the versions named turned out to be. A dependency that names a
    /// version alone is known as a content only now.
    async fn identified(
        &mut self,
        lacking: Vec<ContentVersionDependency>,
        named: Vec<Option<Wanted>>,
    ) -> Vec<Wanted> {
        let mut identified = Vec::new();
        for (dependency, wanted) in lacking.into_iter().zip(named) {
            let Some(wanted) = wanted else {
                self.report_missing(&dependency);
                continue;
            };
            let key = self.key(&wanted.content_id);
            if dependency.content_id.is_some() || self.is_lacking(key, &wanted.dependency).await {
                identified.push(wanted);
            }
        }
        identified
    }

    /// Take the file the provider answered with into the plan, unless the instance or the plan
    /// has it by what the answer says it is. What it depends on, when it is taken.
    async fn add(
        &mut self,
        wanted: Wanted,
        file: Option<InstallFileEntry>,
    ) -> Vec<ContentVersionDependency> {
        let Wanted {
            content_id: requested,
            mut dependency,
            ..
        } = wanted;
        let Some(mut file) = file else {
            self.report_missing(&dependency);
            return Vec::new();
        };

        let requested = self.key(&requested);
        let answered = content_key(&file.source).unwrap_or_else(|| requested.clone());
        // The same content may be asked for by a slug, or be on another platform than the
        // provider's: only then is its id not one of the provider's.
        let owner = if answered.platform == self.platform {
            answered.content_id.clone()
        } else {
            requested.content_id.clone()
        };
        dependency.content_id = Some(owner.clone());

        if answered != requested && !self.is_lacking(answered.clone(), &dependency).await {
            return Vec::new();
        }
        let served = match &file.source {
            ContentSource::Direct { hash, .. } => hash.clone(),
            ContentSource::ProviderRef { .. } => None,
        };
        let beside = self
            .installed
            .find_beside(&file.relative_path, &answered, served.as_ref())
            .await;
        if let Some(standing) = beside {
            self.report_standing(&dependency, standing);
            return Vec::new();
        }

        let path_key = file_key(file.relative_path.as_str());
        if self.claimed.contains(&path_key) {
            tracing::warn!(
                "Dependency {owner} left out: another file of the plan goes to \"{}\"",
                file.relative_path
            );
            self.report_missing(&dependency);
            return Vec::new();
        }
        match self.installed.at_path(&file.relative_path, &answered).await {
            AtPath::Free(path) => file.relative_path = path,
            AtPath::Standing(standing) => {
                self.report_standing(&dependency, standing);
                return Vec::new();
            }
            AtPath::OtherContent => {
                self.report_missing(&dependency);
                return Vec::new();
            }
        }

        self.claimed.insert(path_key);
        let kept_disabled = self
            .installed
            .own_disabled(&file.relative_path, &answered)
            .await;
        self.report(match kept_disabled {
            Some(standing) if self.purpose == SearchPurpose::Preview => {
                standing.described(&dependency, ContentDependencyStatus::Disabled)
            }
            // The file planned takes the place of the disabled one, and is told as it will be there.
            kept_disabled => ContentDependency {
                content_id: Some(owner.clone()),
                version_id: match &file.source {
                    ContentSource::Direct { identity, .. } => {
                        identity.as_ref().map(|identity| identity.version.clone())
                    }
                    // `DependencyRequests::file_of` leaves none.
                    ContentSource::ProviderRef { .. } => None,
                },
                file_name: Some(file.relative_path.file_name().to_owned()),
                content_path: kept_disabled
                    .is_some()
                    .then(|| enabled_path(&file.relative_path)),
                status: if kept_disabled.is_some() {
                    ContentDependencyStatus::Disabled
                } else {
                    ContentDependencyStatus::Install
                },
            },
        });
        file.owner = Some(owner);
        file.reason = Some(InstallReason::Dependency);
        let needed = std::mem::take(&mut file.dependencies);
        self.found.files.push(file);
        needed
    }

    /// Report the contents of the instance that the files to be installed do not work with. A
    /// disabled one is not loaded, so it is no conflict.
    async fn report_incompatible(&mut self) {
        for dependency in std::mem::take(&mut self.incompatible) {
            let standing = match (&dependency.content_id, &dependency.version_id) {
                (Some(content_id), version_id) => self
                    .installed
                    .find(&self.key(content_id))
                    .await
                    .filter(|standing| version_id.is_none() || standing.version == *version_id),
                (None, Some(version_id)) => self.installed.find_version(version_id).await,
                (None, None) => None,
            };
            let Some(standing) = standing.filter(|standing| !standing.disabled) else {
                continue;
            };

            tracing::info!(
                "\"{}\" is named as incompatible with what is being installed",
                standing.content_path
            );
            self.report(standing.described(&dependency, ContentDependencyStatus::Incompatible));
        }
    }

    fn report_standing(&mut self, dependency: &ContentVersionDependency, standing: Standing) {
        let other_version = matches!(
            (&dependency.version_id, &standing.version),
            (Some(named), Some(installed)) if named != installed
        );
        let status = if standing.disabled {
            ContentDependencyStatus::Disabled
        } else if other_version {
            ContentDependencyStatus::OtherVersion
        } else {
            ContentDependencyStatus::Installed
        };
        self.report(standing.described(dependency, status));
    }

    fn report_missing(&mut self, dependency: &ContentVersionDependency) {
        self.report(ContentDependency {
            content_id: dependency.content_id.clone(),
            version_id: dependency.version_id.clone(),
            file_name: dependency.file_name.clone(),
            content_path: None,
            status: ContentDependencyStatus::Missing,
        });
    }

    /// Two mods may name the same thing.
    fn report(&mut self, dependency: ContentDependency) {
        if !self.found.dependencies.contains(&dependency) {
            self.found.dependencies.push(dependency);
        }
    }

    fn key(&self, content_id: &ContentId) -> ContentKey {
        ContentKey {
            platform: self.platform.clone(),
            content_id: content_id.clone(),
        }
    }
}

/// The answers of `requests`, a few at once, in the order asked. The first failure ends them all.
async fn in_order<T>(
    requests: impl Iterator<Item = impl Future<Output = Result<T, InstanceError>>>,
) -> Result<Vec<T>, InstanceError> {
    // Collected first: a stream over the borrowing iterator is not `Send`.
    let requests: Vec<_> = requests.collect();
    stream::iter(requests)
        .buffered(CONCURRENT_REQUESTS)
        .try_collect()
        .await
}
