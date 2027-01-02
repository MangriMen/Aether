use aether_core::features::events::PackGameWaitingEvent;
use serde::Serialize;
use specta::Type;
use tauri_specta::Event;

use crate::features::minecraft::ModLoaderDto;

/// The pack of an instance has moved to another game, which its launch did not install: the
/// user is offered the update.
#[derive(Debug, Serialize, Clone, Type, Event)]
#[serde(rename_all = "camelCase")]
pub struct PackGameWaitingEventDto {
    /// The number of the event, from one counter for all the events the backend sends: the
    /// frontend drops what it has seen already.
    pub seq: u32,
    pub instance_id: String,
    pub game_version: String,
    pub mod_loader: ModLoaderDto,
}

impl From<PackGameWaitingEvent> for PackGameWaitingEventDto {
    fn from(value: PackGameWaitingEvent) -> Self {
        Self {
            seq: 0,
            instance_id: value.instance_id.to_string(),
            game_version: value.game.game_version.to_string(),
            mod_loader: value.game.mod_loader.into(),
        }
    }
}
