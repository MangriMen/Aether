use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::v0::{ImportSourceDto, InstanceGameDto};

/// The input of `listOptionalFiles`: the optional files of which pack are asked for.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, JsonSchema, Deserialize)]
#[serde(
    tag = "type",
    content = "data",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ListOptionalFilesParamsDto {
    /// A pack that is not imported yet; asked of an importer.
    Source {
        importer_id: String,
        source: ImportSourceDto,
    },
    /// The pack of an instance, in the version an update would bring now; asked of an updater.
    /// The launcher holds nothing for the call: the instance may be played or changed meanwhile.
    Instance { instance_id: String },
}

/// The answer of `listOptionalFiles`: what of a pack the user may leave out.
#[derive(Debug, Clone, Default, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptionalPackFilesDto {
    /// The game this version of the pack is for. A choice is applied by an update, so the
    /// launcher warns the user when that also moves the instance to another Minecraft.
    #[serde(default)]
    pub game: Option<InstanceGameDto>,
    /// In the order to show them. The launcher takes the first 1000.
    pub files: Vec<OptionalPackFileDto>,
}

/// A file of a pack the user may leave out.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptionalPackFileDto {
    /// The plugin's own name of the file, the same in every version of the pack: the choice comes
    /// back under it in `optionalFiles`. At most 512 bytes; a file with a longer id, a blank one,
    /// or one listed already is left out.
    pub id: String,
    /// What to show for it, cut to 256 characters. The `id` is shown for a blank one.
    pub name: String,
    /// What the pack says of it, cut to 2000 characters.
    #[serde(default)]
    pub description: Option<String>,
    /// Whether the pack takes it unless the user changes that.
    pub default_enabled: bool,
    /// What the user chose before. Absent when they have not.
    #[serde(default)]
    pub selected: Option<bool>,
    /// The instance has not had this file to choose yet: an update asks the user only when there
    /// is one. In a pack that is not imported, every file is new.
    pub is_new: bool,
}
