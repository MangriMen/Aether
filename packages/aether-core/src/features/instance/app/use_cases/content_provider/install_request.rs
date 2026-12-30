//! What an install and its preview ask the provider, and whose content its answer is.

use std::sync::Arc;

use crate::{
    features::{
        instance::{
            AtomicInstallParams, ContentId, ContentIdentity, ContentInstallParams, ContentProvider,
            ContentProviderRejection, ContentSource, ContentType, ContentVersionId,
            InstallFileEntry, InstallPlan, InstallTarget, InstanceError, InstanceId,
            ModpackInstallParams, PackStorage, PlanOrigin, ProviderId, ResolveInstallPlanParams,
            ResolveTarget,
        },
        minecraft::ModLoader,
    },
    shared::capability::CapabilityRegistry,
};

/// The provider an install goes to, with what to ask it for.
pub(super) struct InstallRequest {
    pub(super) provider: Arc<dyn ContentProvider>,
    pub(super) params: ResolveInstallPlanParams,
    /// The id the caller named, which owns the installed files unless the plan tells another.
    pub(super) content_id: ContentId,
}

impl InstallRequest {
    pub(super) async fn of(
        install_params: &ContentInstallParams,
        provider_registry: &dyn CapabilityRegistry<Arc<dyn ContentProvider>>,
        pack_storage: &dyn PackStorage,
    ) -> Result<Self, InstanceError> {
        let provider_id = install_params.provider();

        let provider = provider_registry
            .find_by_plugin_and_capability_id(&provider_id.plugin_id, &provider_id.capability_id)
            .await
            .map_err(|_| InstanceError::ContentProviderNotFound {
                plugin_id: provider_id.plugin_id.to_string(),
                capability_id: provider_id.capability_id.to_string(),
            })?
            .capability;

        if let ContentInstallParams::Atomic(params) = install_params
            && params.content_type == ContentType::Modpack
        {
            return Err(InstanceError::UnsupportedContentType {
                content_type: params.content_type,
            });
        }

        let (mut params, content_id) = resolve_params_of(install_params);
        if let ResolveTarget::Existing { instance_id, .. } = &params.target {
            params.installed_version =
                installed_version(pack_storage, instance_id, provider_id, &content_id).await?;
        }

        Ok(Self {
            provider,
            params,
            content_id,
        })
    }
}

/// The version of `content_id` from `provider_id`'s platform recorded in the instance's pack
/// file, whichever plan or path installed it: the provider picks the next version from it
/// instead of rolling a beta back to an older release.
async fn installed_version(
    pack_storage: &dyn PackStorage,
    instance_id: &InstanceId,
    provider_id: &ProviderId,
    content_id: &ContentId,
) -> Result<Option<ContentVersionId>, InstanceError> {
    Ok(pack_storage
        .find_by_provider_id(instance_id, provider_id, content_id)
        .await?
        .and_then(|record| record.update?.remove(provider_id))
        .and_then(|info| info.version))
}

/// Whose files those of `plan` are, which `provider` answered `requested` with. Refuses a plan
/// that is no answer to it.
pub(super) fn origin_of(
    provider: &dyn ContentProvider,
    plan: &InstallPlan,
    requested: &ResolveTarget,
    content_id: &ContentId,
) -> Result<PlanOrigin, InstanceError> {
    let provider_id = provider.provider_id();

    // The plugin proxy checks this for plugins; a built-in provider is not behind it, and
    // a plan for another instance than the one asked about would install into it.
    if !requested.is_answered_by(&plan.target) {
        return Err(InstanceError::ContentProviderError {
            reason: ContentProviderRejection::WrongTarget { provider_id },
        });
    }

    // The content owns its files under the id the provider gives it, whichever spelling of
    // it the caller used: a slug resolves to the same project, but would not match on the
    // next update. A pack records its id; a single file names its content in its identity.
    let content_id = match &plan.target {
        InstallTarget::New(instance) => match &instance.pack_info {
            Some(pack_info) => {
                // The new instance is recorded as the pack of that provider, but its files
                // are owned by this one: updates would look for them under the wrong one.
                if pack_info.provider_id != provider_id {
                    return Err(InstanceError::ContentProviderError {
                        reason: ContentProviderRejection::ForeignPack {
                            provider_id,
                            pack_provider_id: pack_info.provider_id.clone(),
                        },
                    });
                }
                &pack_info.modpack_id
            }
            None => content_id,
        },
        InstallTarget::Existing { .. } => {
            own_identity(provider, plan).map_or(content_id, |identity| &identity.content_id)
        }
    };

    Ok(PlanOrigin {
        provider_id,
        content_id: content_id.clone(),
    })
}

/// What `provider` itself calls the content of a plan of one file: the identity of that file,
/// when it is on the provider's own platform. A plan of several files, or with overrides, is a
/// pack's, whose files are not the content asked for.
pub(super) fn own_identity<'a>(
    provider: &dyn ContentProvider,
    plan: &'a InstallPlan,
) -> Option<&'a ContentIdentity> {
    let platform = provider.metadata().platform.as_ref()?;

    match plan.files.as_slice() {
        [
            InstallFileEntry {
                source:
                    ContentSource::Direct {
                        identity: Some(identity),
                        ..
                    },
                ..
            },
        ] if plan.overrides.is_empty() && &identity.platform == platform => Some(identity),
        _ => None,
    }
}

/// What to ask the provider for: an atomic install goes into the instance the caller chose, a
/// modpack into a new one; the installed version is looked up by the caller. Also the content id
/// the caller named, which owns the installed files.
fn resolve_params_of(params: &ContentInstallParams) -> (ResolveInstallPlanParams, ContentId) {
    match params {
        ContentInstallParams::Atomic(AtomicInstallParams {
            base,
            instance_id,
            game_version,
            loader,
            content_type,
            skip_dependencies: _,
        }) => (
            ResolveInstallPlanParams {
                content_id: base.content_id.clone(),
                version: base.content_version.clone(),
                installed_version: None,
                content_type: Some(*content_type),
                target: ResolveTarget::Existing {
                    instance_id: instance_id.clone(),
                    game_version: game_version.clone(),
                    // A vanilla instance has no loader to match.
                    loader: loader.filter(|loader| *loader != ModLoader::Vanilla),
                },
            },
            base.content_id.clone(),
        ),
        ContentInstallParams::Modpack(ModpackInstallParams { base }) => (
            ResolveInstallPlanParams {
                content_id: base.content_id.clone(),
                version: base.content_version.clone(),
                installed_version: None,
                content_type: None,
                target: ResolveTarget::New,
            },
            base.content_id.clone(),
        ),
    }
}
