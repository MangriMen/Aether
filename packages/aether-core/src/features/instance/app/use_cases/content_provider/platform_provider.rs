//! Which provider the core asks about a platform, and records the contents of that platform under.

use std::{collections::HashMap, sync::Arc};

use crate::{
    features::instance::{
        ContentProvider, InstanceError, PlatformId, PlatformProviderSelection, ProviderId,
    },
    shared::capability::CapabilityRegistry,
};

/// The provider of `platform` by the settings ([`choose_provider`]).
pub(super) async fn provider_for_platform(
    provider_registry: &dyn CapabilityRegistry<Arc<dyn ContentProvider>>,
    platform_selection: &dyn PlatformProviderSelection,
    platform: &PlatformId,
) -> Result<Arc<dyn ContentProvider>, InstanceError> {
    let available = available(provider_registry).await?;
    let selected = platform_selection.selected_provider(platform).await?;

    choose_provider(platform, available, selected.as_ref())
}

/// [`provider_for_platform`], or `None` when nobody serves the platform or none can be picked.
pub(super) async fn find_provider_for_platform(
    provider_registry: &dyn CapabilityRegistry<Arc<dyn ContentProvider>>,
    platform_selection: &dyn PlatformProviderSelection,
    platform: &PlatformId,
) -> Result<Option<Arc<dyn ContentProvider>>, InstanceError> {
    match provider_for_platform(provider_registry, platform_selection, platform).await {
        Ok(provider) => Ok(Some(provider)),
        Err(
            InstanceError::PlatformProviderNotFound { .. }
            | InstanceError::PlatformProviderNotChosen { .. },
        ) => Ok(None),
        Err(err) => Err(err),
    }
}

/// What each registered provider serves.
pub(super) async fn served_platforms(
    provider_registry: &dyn CapabilityRegistry<Arc<dyn ContentProvider>>,
) -> Result<HashMap<ProviderId, Option<PlatformId>>, InstanceError> {
    Ok(available(provider_registry)
        .await?
        .into_iter()
        .map(|provider| (provider.provider_id(), provider.metadata().platform.clone()))
        .collect())
}

async fn available(
    provider_registry: &dyn CapabilityRegistry<Arc<dyn ContentProvider>>,
) -> Result<Vec<Arc<dyn ContentProvider>>, InstanceError> {
    Ok(provider_registry
        .list()
        .await
        .map_err(|_| InstanceError::CapabilityOperationError)?
        .into_iter()
        .map(|entry| entry.capability)
        .collect())
}

/// Which of the `available` providers answers a ref to `platform`.
///
/// 1. The one chosen in the settings, if it is available.
/// 2. Without a choice, the only provider serving the platform.
/// 3. Without a choice among several, the built-in one; none built in — the user has to choose.
/// 4. A choice that is not available is an error too, never a quiet switch to another provider.
///
/// A platform no provider serves is an error of its own, with no fallback.
fn choose_provider(
    platform: &PlatformId,
    available: Vec<Arc<dyn ContentProvider>>,
    selected: Option<&ProviderId>,
) -> Result<Arc<dyn ContentProvider>, InstanceError> {
    let mut serving: Vec<_> = available
        .into_iter()
        .filter(|provider| provider.metadata().platform.as_ref() == Some(platform))
        .collect();

    let not_chosen = || InstanceError::PlatformProviderNotChosen {
        platform: platform.clone(),
    };

    if let Some(selected) = selected {
        return serving
            .into_iter()
            .find(|provider| provider.provider_id() == *selected)
            .ok_or_else(|| {
                tracing::warn!(
                    "Provider \"{selected}\" chosen for platform \"{platform}\" is not available"
                );
                not_chosen()
            });
    }

    match serving.len() {
        0 => Err(InstanceError::PlatformProviderNotFound {
            platform: platform.clone(),
        }),
        1 => Ok(serving.remove(0)),
        _ => serving
            .into_iter()
            .find(|provider| provider.provider_id().is_builtin())
            .ok_or_else(not_chosen),
    }
}
