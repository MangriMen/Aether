//! Which contents an instance has already, whoever put them there.

use std::collections::{HashMap, HashSet};

use super::{ContentDependencies, ContentKey};
use crate::features::instance::{
    ContentDependency, ContentDependencyStatus, ContentFileService, ContentFileUpdateInfo,
    ContentId, ContentPath, ContentProvider, ContentVersionDependency, ContentVersionId,
    InstanceError, InstanceId, PackFile, PlanOrigin, PlatformId, ProviderId,
    app::{
        enabled_path,
        use_cases::content_provider::install_plan_executor::{is_installed_by, override_key},
    },
};

/// The recorded files of an instance, as the search for the dependencies of a mod sees them.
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
}

/// A content that is in the instance: recorded, and with its file on disk.
#[derive(Debug)]
pub(super) struct Standing {
    /// Of the enabled state of the file, whichever it is in: what enabling it is asked by.
    pub(super) content_path: ContentPath,
    /// As its record names it, when it does.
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

/// What is at the path a new dependency would be written to.
pub(super) enum AtPath {
    /// Nothing, or a file of the mod itself: the dependency goes to this path.
    Free(ContentPath),
    /// A file nobody knows the content of, taken for the dependency by its name.
    Standing(Standing),
    /// A file of another content, or one that cannot be looked at.
    OtherContent,
}

impl<'a> InstalledContents<'a> {
    /// `planned` are the contents the mod's plan has files of.
    pub(super) async fn load(
        services: &'a ContentDependencies,
        instance_id: &'a InstanceId,
        provider: &dyn ContentProvider,
        origin: &'a PlanOrigin,
        planned: &HashSet<ContentKey>,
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

    pub(super) async fn find(&self, key: &ContentKey) -> Option<Standing> {
        let platform = key.platform.as_ref();
        self.standing(
            platform,
            |info| info.content_id == key.content_id,
            |record| self.is_of(record, key),
        )
        .await
    }

    /// The content of the provider asked whose version `version_id` is recorded.
    pub(super) async fn find_version(&self, version_id: &ContentVersionId) -> Option<Standing> {
        let platform = self.platform.as_ref();
        let is_named = |info: &ContentFileUpdateInfo| info.version.as_ref() == Some(version_id);
        self.standing(platform, is_named, |record| {
            self.infos_on(record, platform).any(is_named)
        })
        .await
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
        match self.is_disabled(&content_path).await {
            Ok(None) => AtPath::Free(spelled.clone()),
            Ok(Some(_)) if names_content => {
                tracing::warn!("\"{content_path}\" is taken by another content");
                AtPath::OtherContent
            }
            Ok(Some(disabled)) => AtPath::Standing(Standing {
                content_path,
                content_id: None,
                version: None,
                disabled,
            }),
            Err(err) => {
                tracing::warn!("Nothing can be installed at \"{content_path}\": {err}");
                AtPath::OtherContent
            }
        }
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
        installed_as_it
            && !record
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
