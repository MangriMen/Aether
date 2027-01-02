use aether_core::features::{
    events::PackOptionalFilesEvent,
    instance::{InstanceGame, OptionalPackFile, OptionalPackFiles},
};
use serde::Serialize;
use specta::Type;
use tauri_specta::Event;

use crate::features::minecraft::ModLoaderDto;

/// What of a pack a plugin delivers itself the user may leave out.
#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct OptionalPackFilesDto {
    /// The game this version of the pack is for, when the plugin tells it.
    pub game: Option<PackGameDto>,
    pub files: Vec<OptionalPackFileDto>,
}

#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PackGameDto {
    pub game_version: String,
    pub mod_loader: ModLoaderDto,
}

#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct OptionalPackFileDto {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    /// Whether the pack takes it unless the user changes that.
    pub default_enabled: bool,
    /// What the user chose before; `null` — nothing yet.
    pub selected: Option<bool>,
    /// The instance has not had this file to choose yet.
    pub is_new: bool,
}

impl From<OptionalPackFiles> for OptionalPackFilesDto {
    fn from(value: OptionalPackFiles) -> Self {
        Self {
            game: value.game.map(Into::into),
            files: value.files.into_iter().map(Into::into).collect(),
        }
    }
}

impl From<InstanceGame> for PackGameDto {
    fn from(value: InstanceGame) -> Self {
        Self {
            game_version: value.game_version.to_string(),
            mod_loader: value.mod_loader.into(),
        }
    }
}

impl From<OptionalPackFile> for OptionalPackFileDto {
    fn from(value: OptionalPackFile) -> Self {
        Self {
            id: value.id,
            name: value.name,
            description: value.description,
            default_enabled: value.default_enabled,
            selected: value.selected,
            is_new: value.is_new,
        }
    }
}

/// A launch brought an instance optional files new to its pack, taken or left as the pack has it:
/// the user is told that there is a choice.
#[derive(Debug, Serialize, Clone, Type, Event)]
#[serde(rename_all = "camelCase")]
pub struct PackOptionalFilesEventDto {
    /// The number of the event, from one counter for all the events the backend sends: the
    /// frontend drops what it has seen already.
    pub seq: u32,
    pub instance_id: String,
    pub count: u32,
}

impl From<PackOptionalFilesEvent> for PackOptionalFilesEventDto {
    fn from(value: PackOptionalFilesEvent) -> Self {
        Self {
            seq: 0,
            instance_id: value.instance_id.to_string(),
            count: value.count,
        }
    }
}
