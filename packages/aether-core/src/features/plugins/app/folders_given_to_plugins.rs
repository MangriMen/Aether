use crate::features::plugins::{AllowedPath, PluginRegistry, PluginSettingsStorage};

/// The folders the settings of the installed plugins give them. A folder given to one plugin is
/// checked against all of them: another plugin may have changed what is in it.
///
/// Settings that cannot be read are passed over: a plugin does not load with them, and one broken
/// file must not keep every other plugin from its folders.
pub(crate) async fn folders_given_to_plugins(
    registry: &PluginRegistry,
    storage: &dyn PluginSettingsStorage,
) -> Vec<AllowedPath> {
    let mut given = Vec::new();

    for plugin_id in registry.get_ids() {
        match storage.get(&plugin_id).await {
            Ok(settings) => given.extend(settings.unwrap_or_default().allowed_paths),
            Err(err) => {
                tracing::warn!("Could not read the folders given to plugin '{plugin_id}': {err}");
            }
        }
    }

    given
}
