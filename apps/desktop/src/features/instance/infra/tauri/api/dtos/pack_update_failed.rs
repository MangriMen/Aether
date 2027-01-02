use aether_core::features::events::PackUpdateFailedEvent;
use serde::Serialize;
use specta::Type;
use tauri_specta::Event;

use crate::core::FrontendError;

/// The plugin of an instance's pack failed before a launch, which went on without the update.
#[derive(Debug, Serialize, Clone, Type, Event)]
#[serde(rename_all = "camelCase")]
pub struct PackUpdateFailedEventDto {
    /// The number of the event, from one counter for all the events the backend sends: the
    /// frontend drops what it has seen already.
    pub seq: u32,
    pub instance_id: String,
    pub error: FrontendError,
}

impl From<PackUpdateFailedEvent> for PackUpdateFailedEventDto {
    fn from(value: PackUpdateFailedEvent) -> Self {
        Self {
            seq: 0,
            instance_id: value.instance_id.to_string(),
            error: value.error.as_ref().into(),
        }
    }
}
