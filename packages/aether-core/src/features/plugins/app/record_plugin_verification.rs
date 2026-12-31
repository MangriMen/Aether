use crate::features::instance::PluginId;
use crate::features::plugins::{
    PluginError, PluginSourceType, PluginVerification, PluginVerificationStorage,
};

/// Establishes trust on first use in a plugin's wasm blob; every later load refuses a file
/// whose digest changed.
///
/// `wasm_sha256` is of the blob in the archive a remote provider served, not of the file in the
/// plugins folder: that one may have been changed since it was written. Never for local imports:
/// nothing vouches for those bytes.
pub async fn record_plugin_verification(
    verification_storage: &dyn PluginVerificationStorage,
    plugin_id: &PluginId,
    wasm_sha256: &str,
    source_type: PluginSourceType,
) -> Result<(), PluginError> {
    tracing::info!(
        "Recorded wasm sha256 {} for plugin '{}' downloaded from {}",
        wasm_sha256,
        plugin_id,
        source_type
    );

    verification_storage
        .save(
            plugin_id,
            &PluginVerification::new(wasm_sha256, source_type),
        )
        .await
}
