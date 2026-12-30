//! What the provider of a mod is asked about its dependencies, and which answers are taken.

use crate::{
    features::{
        instance::{
            ContentId, ContentIdentity, ContentProvider, ContentProviderRejection, ContentSource,
            ContentType, ContentVersion, ContentVersionDependency, ContentVersionId,
            InstallFileEntry, InstallPlan, InstallTarget, InstanceError, InstanceId,
            ResolveInstallPlanParams, ResolveTarget,
            app::use_cases::content_provider::install_plan_executor::{TargetGame, is_selected},
        },
        minecraft::ModLoader,
    },
    shared::request_client::RequestError,
};

/// Asks one provider for contents that run in one instance.
///
/// A method fails only when the install should ([`stops_install`]); `None` is a dependency that
/// cannot be had.
pub(super) struct DependencyRequests<'a> {
    provider: &'a dyn ContentProvider,
    instance_id: &'a InstanceId,
    game: &'a TargetGame,
}

/// A dependency with what the provider is to be asked for.
#[derive(Debug)]
pub(super) struct Wanted {
    pub(super) content_id: ContentId,
    /// `None`: the version the provider picks for the instance.
    pub(super) version: Option<ContentVersionId>,
    /// `version` is for no loader known here.
    has_no_loader: bool,
    /// As it was named, with its content filled in.
    pub(super) dependency: ContentVersionDependency,
}

impl<'a> DependencyRequests<'a> {
    pub(super) fn new(
        provider: &'a dyn ContentProvider,
        instance_id: &'a InstanceId,
        game: &'a TargetGame,
    ) -> Self {
        Self {
            provider,
            instance_id,
            game,
        }
    }

    /// Which content `dependency` is of, and whether to take the version it names: authors name
    /// the one they built with, which may be for another game.
    pub(super) async fn pin(
        &self,
        dependency: &ContentVersionDependency,
    ) -> Result<Option<Wanted>, InstanceError> {
        let mut content_id = dependency.content_id.clone();
        let mut version = None;
        let mut has_no_loader = false;

        if let Some(version_id) = &dependency.version_id {
            match self.provider.get_version(version_id).await {
                // Nobody to ask whether it fits.
                Err(InstanceError::UnsupportedOperation { .. }) => {
                    version = Some(version_id.clone());
                }
                answer => {
                    if let Some(named) = found(answer, "version", version_id)? {
                        version = self.fits(&named).then(|| version_id.clone());
                        has_no_loader = named.loaders.is_empty();
                        content_id = content_id.or(Some(named.content_id));
                    }
                }
            }
        }

        Ok(content_id.map(|content_id| Wanted {
            dependency: ContentVersionDependency {
                content_id: Some(content_id.clone()),
                ..dependency.clone()
            },
            content_id,
            version,
            has_no_loader,
        }))
    }

    /// Whether the version runs in the instance. Without any loader it is no mod (a datapack, a
    /// shader), and runs with every one; or a mod for a loader not known here, which only its
    /// file tells ([`Self::file_of`]).
    fn fits(&self, version: &ContentVersion) -> bool {
        version.game_versions.contains(&self.game.game_version)
            && (version.loaders.is_empty()
                || self
                    .game
                    .loader
                    .is_some_and(|loader| version.loaders.contains(&loader)))
    }

    /// The file to install for `wanted`. A named version that cannot be had is passed over for
    /// the one the provider picks.
    pub(super) async fn file_of(
        &self,
        wanted: &Wanted,
    ) -> Result<Option<InstallFileEntry>, InstanceError> {
        if let Some(version) = &wanted.version
            && let Some(file) = self
                .resolve(&wanted.content_id, Some(version.clone()))
                .await?
            // A build for a server, say, next to the one for the loader of the instance.
            && !(wanted.has_no_loader && file.content_type == ContentType::Mod)
        {
            return Ok(Some(file));
        }
        self.resolve(&wanted.content_id, None).await
    }

    async fn resolve(
        &self,
        content_id: &ContentId,
        version: Option<ContentVersionId>,
    ) -> Result<Option<InstallFileEntry>, InstanceError> {
        let params = ResolveInstallPlanParams {
            content_id: content_id.clone(),
            version,
            installed_version: None,
            // Any single file will do; it only keeps the provider from downloading a modpack.
            content_type: Some(ContentType::Mod),
            target: ResolveTarget::Existing {
                instance_id: self.instance_id.clone(),
                game_version: self.game.game_version.clone(),
                loader: self.game.loader,
            },
        };
        let answer = self.provider.resolve_install_plan(params, &|_| {}).await;
        let Some(plan) = found(answer, "dependency", content_id)? else {
            return Ok(None);
        };
        let Some(file) = self.single_file(plan) else {
            tracing::warn!("Dependency {content_id} left out: its plan is not one file to install");
            return Ok(None);
        };
        self.with_url(file).await
    }

    /// The file of a plan that is that file alone, into the instance as it is.
    fn single_file(&self, plan: InstallPlan) -> Option<InstallFileEntry> {
        let InstallTarget::Existing {
            instance_id,
            game: None,
        } = plan.target
        else {
            return None;
        };
        let [file] = <[_; 1]>::try_from(plan.files).ok()?;
        (instance_id == *self.instance_id && plan.overrides.is_empty() && is_selected(&file))
            .then_some(file)
    }

    /// `file` with a URL to download. A ref is resolved here and not with the plan of the mod:
    /// there a file that cannot be had would fail the mod too. Only one of the provider's own
    /// platform: another's file is not its word to give.
    async fn with_url(
        &self,
        file: InstallFileEntry,
    ) -> Result<Option<InstallFileEntry>, InstanceError> {
        let (platform, content_id, version) = match &file.source {
            ContentSource::Direct { .. } => return Ok(Some(file)),
            ContentSource::ProviderRef {
                platform,
                content_id,
                version: Some(version),
            } if self.provider.metadata().platform.as_ref() == Some(platform) => {
                (platform.clone(), content_id.clone(), version.clone())
            }
            ContentSource::ProviderRef { .. } => {
                tracing::warn!(
                    "Dependency at \"{}\" left out: it is a reference its provider does not serve",
                    file.relative_path
                );
                return Ok(None);
            }
        };

        let answer = self
            .provider
            .resolve_file(
                &content_id,
                Some(&version),
                &self.game.game_version,
                self.game.loader.as_ref().map(ModLoader::as_str),
            )
            .await;
        let resolved = found(answer, "file of dependency", &content_id)?;
        Ok(resolved.map(|resolved| InstallFileEntry {
            source: ContentSource::Direct {
                url: resolved.url,
                hash: resolved.hash,
                identity: Some(ContentIdentity {
                    platform,
                    content_id,
                    version: resolved.version,
                }),
            },
            size: resolved.size.or(file.size),
            name: file.name.or(resolved.name),
            ..file
        }))
    }
}

/// `answer`, or `None` when what was asked for cannot be had and the install goes on without it.
fn found<T>(
    answer: Result<T, InstanceError>,
    kind: &str,
    id: &str,
) -> Result<Option<T>, InstanceError> {
    match answer {
        Ok(answer) => Ok(Some(answer)),
        Err(err) if stops_install(&err) => Err(err),
        Err(err) => {
            tracing::warn!("Could not find {kind} {id}: {err}");
            Ok(None)
        }
    }
}

/// Whether a dependency that could not be looked up ends the install: when trying again may help,
/// or the user has something to change. Anything else would keep the mod from ever installing.
pub(super) fn stops_install(err: &InstanceError) -> bool {
    match err {
        InstanceError::PluginNotRunning { .. }
        | InstanceError::PluginHostNotAllowed { .. }
        | InstanceError::PluginAddressBlocked { .. }
        | InstanceError::PluginCommandNotApproved { .. }
        | InstanceError::Storage(_)
        | InstanceError::Cancelled => true,
        InstanceError::ContentProviderError {
            reason: ContentProviderRejection::Request(source),
        } => is_unavailable(source.as_ref()),
        _ => false,
    }
}

/// Whether the server could not be reached or would not answer now.
fn is_unavailable(err: &(dyn std::error::Error + 'static)) -> bool {
    std::iter::successors(Some(err), |err| err.source())
        .find_map(|err| err.downcast_ref::<RequestError>())
        .is_some_and(|err| match err {
            RequestError::Acquire(_)
            | RequestError::RequestSend(_)
            | RequestError::Middleware(_)
            | RequestError::Unanswered { .. } => true,
            RequestError::Status { status, .. } => {
                matches!(status, 408 | 429 | 500..=599)
            }
            _ => false,
        })
}
