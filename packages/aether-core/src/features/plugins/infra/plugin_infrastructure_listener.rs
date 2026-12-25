use std::sync::Arc;

use crate::{
    features::{
        events::PluginEvent,
        instance::{ContentProvider, Importer, PluginId, ProviderId, Updater},
        plugins::{
            AsCapabilityMetadata, PluginCapabilities, PluginError, PluginHandle, PluginRegistry,
            PluginState,
        },
        settings::LocationInfo,
    },
    shared::capability::CapabilityRegistry,
};

use super::{PluginContentProviderProxy, PluginImporterProxy, PluginUpdaterProxy};

pub struct PluginInfrastructureListener<
    IR: ?Sized + CapabilityRegistry<Arc<dyn Importer>>,
    UR: ?Sized + CapabilityRegistry<Arc<dyn Updater>>,
    CR: ?Sized + CapabilityRegistry<Arc<dyn ContentProvider>>,
> {
    plugin: Arc<PluginRegistry>,
    importers: Arc<IR>,
    updaters: Arc<UR>,
    content_providers: Arc<CR>,
    /// For content provider proxies, which translate the paths a plugin names.
    location_info: Arc<LocationInfo>,
}

impl<IR, UR, CR> PluginInfrastructureListener<IR, UR, CR>
where
    IR: ?Sized + CapabilityRegistry<Arc<dyn Importer>>,
    UR: ?Sized + CapabilityRegistry<Arc<dyn Updater>>,
    CR: ?Sized + CapabilityRegistry<Arc<dyn ContentProvider>>,
{
    pub fn new(
        plugin: Arc<PluginRegistry>,
        importers: Arc<IR>,
        updaters: Arc<UR>,
        content_providers: Arc<CR>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            plugin,
            importers,
            updaters,
            content_providers,
            location_info,
        }
    }

    pub async fn on_plugin_event(&self, event: PluginEvent) {
        let result: Result<(), PluginError> = async {
            let PluginEvent::Edit { plugin_id } = event else {
                return Ok(());
            };

            // The built-in providers are registered under the reserved id, which a folder may
            // claim: nothing that happens to that folder is to touch them.
            if plugin_id.as_str() == ProviderId::BUILTIN_PLUGIN_ID {
                return Ok(());
            }

            // Events are handled after the fact: the plugin may be gone or declare something
            // else by now, so what is registered is brought in line with it as it is.
            let plugin = self
                .plugin
                .get(&plugin_id)
                .ok()
                .map(|plugin| (plugin.state.clone(), plugin.capabilities.clone()));
            let (instance, capabilities) = match plugin {
                // Passing states keep the registrations: during an unload or restart the
                // proxies answer "not running" over the retired handle instead of the
                // capability going missing, until the new instance or the final state
                // replaces them. A removal is no passing state: it starts from a plugin that
                // is not running, and nothing is said once the plugin is gone.
                Some((PluginState::Loading | PluginState::Unloading, _)) => return Ok(()),
                Some((PluginState::Loaded(instance), capabilities)) => {
                    (Some(instance), capabilities.unwrap_or_default())
                }
                _ => (None, PluginCapabilities::default()),
            };

            self.sync_all_capabilities(&plugin_id, instance, &capabilities)
                .await
        }
        .await;

        if let Err(err) = result {
            tracing::error!("Error handling plugin event: {}", err);
        }
    }

    /// Dispatches registration or unregistration for all capability types.
    async fn sync_all_capabilities(
        &self,
        plugin_id: &PluginId,
        instance: Option<PluginHandle>,
        caps: &PluginCapabilities,
    ) -> Result<(), PluginError> {
        // 1. Importers
        self.sync_registry(
            plugin_id,
            &self.importers,
            &caps.importers,
            instance.as_ref(),
            |inst, cap| Arc::new(PluginImporterProxy::new(inst, cap)),
        )
        .await?;

        // 2. Updaters
        self.sync_registry(
            plugin_id,
            &self.updaters,
            &caps.updaters,
            instance.as_ref(),
            |inst, cap| Arc::new(PluginUpdaterProxy::new(inst, cap)),
        )
        .await?;

        // 3. Content Providers
        self.sync_registry(
            plugin_id,
            &self.content_providers,
            &caps.content_providers,
            instance.as_ref(),
            |inst, cap| {
                Arc::new(PluginContentProviderProxy::new(
                    plugin_id.clone(),
                    inst,
                    cap,
                    self.location_info.clone(),
                ))
            },
        )
        .await?;

        Ok(())
    }

    /// Generic helper to bring one registry in line. With an instance the items are added;
    /// whatever else the plugin has there, or everything without one, is removed.
    async fn sync_registry<T, C, R, F>(
        &self,
        plugin_id: &PluginId,
        registry: &Arc<R>,
        items: &[C],
        instance: Option<&PluginHandle>,
        proxy_factory: F,
    ) -> Result<(), PluginError>
    where
        T: Send + Sync + ?Sized + 'static,
        R: CapabilityRegistry<Arc<T>> + ?Sized,
        C: Clone + AsCapabilityMetadata,
        F: Fn(PluginHandle, C) -> Arc<T>,
    {
        let mut registered = Vec::new();
        if let Some(instance) = instance {
            for capability in items {
                let meta = capability.as_metadata();
                let proxy = proxy_factory(instance.clone(), capability.clone());
                if let Err(err) = registry
                    .add(plugin_id.clone(), meta.id.clone(), proxy)
                    .await
                {
                    let error = PluginError::CapabilityRegistrationFailed {
                        capability_type: registry.get_type(),
                        capability_id: meta.id.clone(),
                    };
                    tracing::error!("{}: {}", error, err);
                }
                registered.push(meta.id.clone());
            }
        }

        if let Err(err) = registry.retain(plugin_id, &registered).await {
            tracing::error!(
                "Stale {} capabilities of plugin '{plugin_id}' were left registered: {err}",
                registry.get_type()
            );
        }
        Ok(())
    }
}
