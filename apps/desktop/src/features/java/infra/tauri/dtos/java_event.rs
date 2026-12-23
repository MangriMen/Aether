use aether_core::features::events::JavaEvent;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri_specta::Event;

#[derive(Debug, Serialize, Deserialize, Clone, Type, Event)]
pub struct JavaEventDto {
    /// The number of the event, from one counter for all the events the backend sends: the
    /// frontend drops what it has seen already.
    pub seq: u32,
    #[serde(flatten)]
    pub kind: JavaEventKindDto,
}

#[derive(Debug, Serialize, Deserialize, Clone, Type)]
#[serde(rename_all = "snake_case", tag = "type")]
pub enum JavaEventKindDto {
    InstallationsChanged,
}

impl From<JavaEvent> for JavaEventDto {
    fn from(value: JavaEvent) -> Self {
        Self {
            seq: 0,
            kind: match value {
                JavaEvent::InstallationsChanged => JavaEventKindDto::InstallationsChanged,
            },
        }
    }
}
