//! Which contents an instance has already, whoever put them there.

use std::{
    collections::{HashMap, HashSet},
    path::Path,
};

use tokio::sync::OnceCell;

use super::{
    ContentDependencies, ContentKey,
    identified_files::{FileIdentifier, IdentifiedFile},
};
use crate::{
    features::instance::{
        ContentDependency, ContentDependencyStatus, ContentFileService, ContentFileUpdateInfo,
        ContentId, ContentPath, ContentProvider, ContentType, ContentVersionDependency,
        ContentVersionId, InstanceError, InstanceId, PackFile, PlanOrigin, PlatformId, ProviderId,
        app::{
            PublishedFile, enabled_path,
            use_cases::content_provider::install_plan_executor::{
                TargetGame, is_installed_by, override_key,
            },
        },
    },
    shared::hash::{FileHash, HashAlgorithm},
};

/// The files of an instance, as the search for the dependencies of a mod sees them: by their
/// records first, and by their bytes where no record tells what they are.
///
/// The files of the mod itself (of its plan's origin, or of a content the plan has a file of) do
/// not count: the plan replaces or removes them.
pub(super) struct InstalledContents<'a> {
    instance_id: &'a InstanceId,
    records: HashMap<ContentPath, PackFile>,
    /// The records of the mod's own files.
    own: HashSet<ContentPath>,
    origin: &'a PlanOrigin,
    provider_id: ProviderId,
    platform: Option<PlatformId>,
    /// What each registered provider serves.
    platforms: HashMap<ProviderId, Option<PlatformId>>,
    content_file_service: &'a dyn ContentFileService,
    identifier: FileIdentifier<'a>,
    /// What the instance runs: a build for another loader does not stand in for a mod.
    game: &'a TargetGame,
    /// The files no record tells the content of, by their folder. Looked at once something is not
    /// found by the records: it takes a request, and reading the files that have no record at all.
    identified: HashMap<&'static str, OnceCell<Vec<IdentifiedFile>>>,
}

/// A content that is in the instance, with its file on disk.
#[derive(Debug)]
pub(super) struct Standing {
    /// Of the enabled state of the file, whichever it is in: what enabling it is asked by.
    pub(super) content_path: ContentPath,
    /// As its record or its bytes name it, when they do.
    pub(super) content_id: Option<ContentId>,
    pub(super) version: Option<ContentVersionId>,
    pub(super) disabled: bool,
}

impl Standing {
    pub(super) fn described(
        self,
        dependency: &ContentVersionDependency,
        status: ContentDependencyStatus,
    ) -> ContentDependency {
        ContentDependency {
            content_id: dependency.content_id.clone().or(self.content_id),
            version_id: self.version,
            file_name: Some(self.content_path.file_name().to_owned()),
            content_path: Some(self.content_path),
            status,
        }
    }
}

fn type_by_folder(path: &ContentPath) -> Option<ContentType> {
    ContentType::get_from_parent_folder(Path::new(path.as_str()))
}

/// Whether the game would load a file of this name: a library kept as `lib.jar.old` is not there
/// for the mods that need it.
pub(super) fn is_loaded_by_game(path: &ContentPath) -> bool {
    let is_mod = type_by_folder(path) == Some(ContentType::Mod);
    let loaded = if is_mod { "jar" } else { "zip" };
    Path::new(path.file_name())
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case(loaded))
}

/// What is at the path a new dependency would be written to.
pub(super) enum AtPath {
    /// Nothing, or a file of the mod itself: the dependency goes to this path.
    Free(ContentPath),
    /// The dependency by its bytes, or a file nobody knows the content of, taken for it by its
    /// name.
    Standing(Standing),
    /// A file of another content, or one that cannot be looked at.
    OtherContent,
}

impl<'a> InstalledContents<'a> {
    /// `planned` are the contents the mod's plan has files of.
    pub(super) async fn load(
        services: &'a ContentDependencies,
        instance_id: &'a InstanceId,
        provider: &'a dyn ContentProvider,
        origin: &'a PlanOrigin,
        planned: &HashSet<ContentKey>,
        game: &'a TargetGame,
    ) -> Result<Self, InstanceError> {
        let platforms = services
            .provider_registry
            .list()
            .await
            .map_err(|_| InstanceError::CapabilityOperationError)?
            .into_iter()
            .map(|entry| {
                let provider = entry.capability;
                (provider.provider_id(), provider.metadata().platform.clone())
            })
            .collect();
        let mut installed = Self {
            instance_id,
            records: services.pack_storage.get_pack_files(instance_id).await?,
            own: HashSet::new(),
            origin,
            provider_id: provider.provider_id(),
            platform: provider.metadata().platform.clone(),
            platforms,
            content_file_service: services.content_file_service.as_ref(),
            identifier: FileIdentifier::new(
                instance_id,
                provider,
                services.content_file_service.as_ref(),
            ),
            game,
            identified: ContentType::iterator()
                .map(|content_type| (content_type.get_folder(), OnceCell::new()))
                .collect(),
        };
        installed.own = installed
            .records
            .iter()
            .filter(|(_, record)| {
                is_installed_by(record, origin)
                    || planned.iter().any(|key| installed.is_of(record, key))
            })
            .map(|(path, _)| path.clone())
            .collect();
        Ok(installed)
    }

    /// By the records whatever it is; by the bytes a mod only, which is what mods depend on:
    /// reading gigabytes of resource packs for each of them is not worth it. What turns out to be
    /// something else is looked for by [`Self::find_beside`].
    pub(super) async fn find(&self, key: &ContentKey) -> Option<Standing> {
        let platform = key.platform.as_ref();
        let recorded = self
            .standing(
                platform,
                |info| info.content_id == key.content_id,
                |record| self.is_of(record, key),
            )
            .await;
        let is_it = |file: &PublishedFile| self.stands_for(file, key, None);
        self.or_identified(recorded, ContentType::Mod, is_it).await
    }

    /// The content of `key`, which [`Self::find`] does not find, among the files in the folder it
    /// is to be written to: at `path`, with the hash `served`.
    pub(super) async fn find_beside(
        &self,
        path: &ContentPath,
        key: &ContentKey,
        served: Option<&FileHash>,
    ) -> Option<Standing> {
        let is_it = |file: &PublishedFile| self.stands_for(file, key, served);
        self.or_identified(None, type_by_folder(path)?, is_it).await
    }

    /// Whether an installed `file` spares installing the content of `key`. The very file `served`
    /// for it does whatever its loaders: one jar may be published anew for each loader, and the
    /// provider tells of one of them.
    fn stands_for(
        &self,
        file: &PublishedFile,
        key: &ContentKey,
        served: Option<&FileHash>,
    ) -> bool {
        Some(&file.identity.platform) == key.platform.as_ref()
            && file.identity.content_id == key.content_id
            && (self.game.loads_mod_for(&file.loaders)
                || served.is_some_and(|hash| file.hashes.contains(hash)))
    }

    /// The content of the provider asked that is there in the version `version_id`.
    pub(super) async fn find_version(&self, version_id: &ContentVersionId) -> Option<Standing> {
        let platform = self.platform.as_ref();
        let is_named = |info: &ContentFileUpdateInfo| info.version.as_ref() == Some(version_id);
        let recorded = self
            .standing(platform, is_named, |record| {
                self.infos_on(record, platform).any(is_named)
            })
            .await;
        self.or_identified(recorded, ContentType::Mod, |file| {
            Some(&file.identity.platform) == platform
                && file.identity.version == *version_id
                && self.game.loads_mod_for(&file.loaders)
        })
        .await
    }

    /// `recorded`, unless there is none, or a disabled one and an enabled file of `content_type`
    /// that `matches` by its bytes.
    async fn or_identified(
        &self,
        recorded: Option<Standing>,
        content_type: ContentType,
        matches: impl Fn(&PublishedFile) -> bool,
    ) -> Option<Standing> {
        if recorded.as_ref().is_some_and(|standing| !standing.disabled) {
            return recorded;
        }

        let mut disabled = recorded;
        for file in self.identified_in(content_type).await {
            if !matches(&file.published) {
                continue;
            }
            let on_disk = self.identifier.on_disk(file).await;
            let Some(PublishedFile { identity, .. }) = on_disk.filter(|file| matches(file)) else {
                continue;
            };
            let is_disabled = match self.is_disabled(&file.content_path).await {
                Ok(Some(is_disabled)) => is_disabled,
                Ok(None) => continue,
                // A link out of the instance, recorded with its hash: the game follows it.
                Err(err) => {
                    tracing::warn!("\"{}\" is taken for installed: {err}", file.content_path);
                    false
                }
            };

            let standing = Standing {
                content_path: file.content_path.clone(),
                content_id: Some(identity.content_id.clone()),
                version: Some(identity.version.clone()),
                disabled: is_disabled,
            };
            if !is_disabled {
                return Some(standing);
            }
            disabled.get_or_insert(standing);
        }
        disabled
    }

    async fn identified_in(&self, content_type: ContentType) -> &[IdentifiedFile] {
        let Some(identified) = self.identified.get(content_type.get_folder()) else {
            return &[];
        };
        let identify = || async {
            if !self.identifier.is_supported() {
                return Vec::new();
            }
            let files = self.unnamed_files(content_type).await;
            self.identifier.identify(files).await
        };
        identified.get_or_init(identify).await
    }

    /// The files of `content_type` whose records, if any, do not name a content of the provider
    /// asked, each with the sha1 it is recorded with. None when they cannot be listed.
    async fn unnamed_files(
        &self,
        content_type: ContentType,
    ) -> Vec<(ContentPath, Option<FileHash>)> {
        let listed = self
            .content_file_service
            .list_content_files(self.instance_id, content_type)
            .await
            .unwrap_or_else(|err| {
                let folder = content_type.get_folder();
                tracing::warn!(
                    "Could not list \"{folder}\" of \"{}\": {err}",
                    self.instance_id
                );
                Vec::new()
            });

        let mut records: HashMap<String, Vec<(&ContentPath, &PackFile)>> = HashMap::new();
        for (path, record) in &self.records {
            let of_file = records.entry(override_key(path)).or_default();
            of_file.push((path, record));
        }

        let platform = self.platform.as_ref();
        listed
            .into_iter()
            .filter(is_loaded_by_game)
            .filter_map(|path| {
                let records = records.remove(&override_key(&path)).unwrap_or_default();
                let is_settled = records.iter().any(|(path, record)| {
                    self.own.contains(*path) || self.names_content(record, platform)
                });
                let recorded = match records.as_slice() {
                    [(_, record)] if record.hash.algorithm() == HashAlgorithm::Sha1 => {
                        Some(record.hash.clone())
                    }
                    _ => None,
                };
                (!is_settled).then_some((path, recorded))
            })
            .collect()
    }

    /// The file of a record that `matches`; one that is enabled, when there are several. A record
    /// without its file is of a content the user deleted.
    ///
    /// A record may say what it is more than once: it is described by what `is_named`.
    async fn standing(
        &self,
        platform: Option<&PlatformId>,
        is_named: impl Fn(&ContentFileUpdateInfo) -> bool,
        matches: impl Fn(&PackFile) -> bool,
    ) -> Option<Standing> {
        let mut matching: Vec<_> = self
            .records
            .iter()
            .filter(|(path, record)| !self.own.contains(*path) && matches(record))
            .collect();
        matching.sort_by_key(|(path, _)| *path);

        let mut disabled = None;
        for (path, record) in matching {
            // A pack may have recorded the file disabled, and the user turned it on.
            let content_path = enabled_path(path);
            let is_disabled = match self.is_disabled(&content_path).await {
                Ok(Some(is_disabled)) => is_disabled,
                Ok(None) => continue,
                Err(err) => {
                    tracing::warn!("\"{content_path}\" is taken for installed: {err}");
                    false
                }
            };

            let info = self
                .infos_on(record, platform)
                .find(|info| is_named(info))
                .or_else(|| self.infos_on(record, platform).next());
            let standing = Standing {
                content_path,
                content_id: info.map(|info| info.content_id.clone()),
                version: info.and_then(|info| info.version.clone()),
                disabled: is_disabled,
            };
            if !is_disabled {
                return Some(standing);
            }
            disabled.get_or_insert(standing);
        }
        disabled
    }

    /// The file of the mod itself that `content`, to be written at `path`, takes the place of,
    /// when the user has disabled it: the executor writes the new one disabled then.
    pub(super) async fn own_disabled(
        &self,
        path: &ContentPath,
        content: &ContentKey,
    ) -> Option<Standing> {
        let path_key = override_key(path);
        for recorded in &self.own {
            let record = &self.records[recorded];
            if override_key(recorded) != path_key && !self.is_of(record, content) {
                continue;
            }
            let content_path = enabled_path(recorded);
            if matches!(self.is_disabled(&content_path).await, Ok(Some(true))) {
                return Some(Standing {
                    content_path,
                    content_id: Some(content.content_id.clone()),
                    version: self
                        .infos_on(record, content.platform.as_ref())
                        .find(|info| info.content_id == content.content_id)
                        .and_then(|info| info.version.clone()),
                    disabled: true,
                });
            }
        }
        None
    }

    /// What is at `path`, where `content`, which [`Self::find`] does not find, is to be written.
    pub(super) async fn at_path(&self, path: &ContentPath, content: &ContentKey) -> AtPath {
        let platform = content.platform.as_ref();
        let key = override_key(path);
        let mut is_own = false;
        let mut names_content = false;
        let mut spelled = path;
        for (recorded, record) in &self.records {
            if override_key(recorded) != key {
                continue;
            }
            if is_installed_by(record, self.origin) {
                is_own = true;
            } else {
                names_content |= self.infos_on(record, platform).next().is_some();
            }
            // As a record spells it, one without its file included: otherwise the old record would
            // stay next to the new one, and whoever installed it would remove the file by it.
            if recorded.file_system_key() == path.file_system_key() {
                spelled = recorded;
            }
        }

        if is_own {
            return AtPath::Free(spelled.clone());
        }

        let content_path = enabled_path(path);
        let disabled = match self.is_disabled(&content_path).await {
            Ok(Some(disabled)) => disabled,
            Ok(None) => return AtPath::Free(spelled.clone()),
            Err(err) => {
                tracing::warn!("Nothing can be installed at \"{content_path}\": {err}");
                return AtPath::OtherContent;
            }
        };
        // `find` passes over a file recorded as another content than it is now, and over one said
        // to be for another loader. The latter is not sure, and nothing else can go here anyway.
        let identified = self.identified_at(path).await;
        let is_other = identified.is_some_and(|file| {
            Some(&file.identity.platform) != platform
                || file.identity.content_id != content.content_id
        });
        if names_content || is_other {
            tracing::warn!("\"{content_path}\" is taken by another content");
            return AtPath::OtherContent;
        }
        AtPath::Standing(Standing {
            content_path,
            content_id: identified.map(|file| file.identity.content_id.clone()),
            version: identified.map(|file| file.identity.version.clone()),
            disabled,
        })
    }

    /// What the bytes of the file at `path` tell it is.
    async fn identified_at(&self, path: &ContentPath) -> Option<&PublishedFile> {
        let key = override_key(path);
        let mut files = self.identified_in(type_by_folder(path)?).await.iter();
        let file = files.find(|file| override_key(&file.content_path) == key)?;
        self.identifier.on_disk(file).await
    }

    /// Whether the file of `content_path` is disabled; `None` when there is none.
    async fn is_disabled(&self, content_path: &ContentPath) -> Result<Option<bool>, InstanceError> {
        let located = self
            .content_file_service
            .locate_content_file(self.instance_id, content_path)
            .await?;
        Ok(located.map(|file| file.disabled))
    }

    /// Whether `record` is the content of `key`: by its update info, or as what was installed.
    /// The latter also marks the files a content brings along, which name their own content.
    fn is_of(&self, record: &PackFile, key: &ContentKey) -> bool {
        let platform = key.platform.as_ref();
        if self
            .infos_on(record, platform)
            .any(|info| info.content_id == key.content_id)
        {
            return true;
        }

        let installed_as_it = record.installed_by.as_ref().is_some_and(|owner| {
            owner.content_id == key.content_id
                && self.serves(&owner.provider_id, platform) != Some(false)
        });
        installed_as_it && !self.names_content(record, platform)
    }

    /// Whether `record` surely says which content of `platform` it is of.
    fn names_content(&self, record: &PackFile, platform: Option<&PlatformId>) -> bool {
        record
            .update
            .iter()
            .flatten()
            .any(|(provider_id, _)| self.serves(provider_id, platform) == Some(true))
    }

    /// What `record` says it is on `platform`. A provider that is not registered may serve any:
    /// the ids of two platforms hardly ever coincide, and a second copy of a library is worse.
    fn infos_on<'r>(
        &'r self,
        record: &'r PackFile,
        platform: Option<&'r PlatformId>,
    ) -> impl Iterator<Item = &'r ContentFileUpdateInfo> {
        record
            .update
            .iter()
            .flatten()
            .filter(move |(provider_id, _)| self.serves(provider_id, platform) != Some(false))
            .map(|(_, info)| info)
    }

    /// Whether the ids of `provider_id` are those of `platform` (`None`: the ids the provider
    /// asked has of its own). `None` when the provider is not registered any more.
    fn serves(&self, provider_id: &ProviderId, platform: Option<&PlatformId>) -> Option<bool> {
        if *provider_id == self.provider_id {
            return Some(self.platform.as_ref() == platform);
        }
        let Some(platform) = platform else {
            return Some(false);
        };
        self.platforms
            .get(provider_id)
            .map(|served| served.as_ref() == Some(platform))
    }
}
