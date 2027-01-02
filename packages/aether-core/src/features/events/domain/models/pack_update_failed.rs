use std::sync::Arc;

use crate::features::{instance::InstanceId, plugins::PluginError};

/// The plugin that delivers the pack of an instance failed when it was told of the launch, which
/// is when it updates the pack. The launch goes on with the files as they are.
#[derive(Debug, Clone)]
pub struct PackUpdateFailedEvent {
    pub instance_id: InstanceId,
    pub error: Arc<PluginError>,
}
