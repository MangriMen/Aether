use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::v0::InstanceGameDto;

/// What a plugin tells of the pack it delivers: the answer of an updater and of an event handler
/// to `beforeInstanceLaunch`. No answer at all (no bytes, or `nil`) means nothing to tell.
#[derive(Debug, Clone, Default, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackReportDto {
    /// The pack's own label of the version that is in the instance now; shown to the user in
    /// place of the one recorded before. Absent — it stays.
    #[serde(default)]
    pub version_id: Option<String>,
    /// The game the mods in the instance are for. When the instance runs another one, the
    /// launcher installs this one before the instance can be played. Absent — the instance keeps
    /// its game.
    ///
    /// Name it in every answer, also when nothing was updated: a move cut short is then made up
    /// for. Name the exact loader version: `stable` and `latest` are looked up at every launch.
    #[serde(default)]
    pub game: Option<InstanceGameDto>,
    /// The game the pack has moved to, when the plugin did not update the instance for that
    /// reason: the launcher starts the game as it is and offers the user the update. Read only
    /// in the answer to `beforeInstanceLaunch`.
    #[serde(default)]
    pub waiting_game: Option<InstanceGameDto>,
    /// How many optional files new to the pack the plugin took or left by their `defaultEnabled`,
    /// as the user was not asked: the launcher tells them there is a choice. Read only in the answer to
    /// `beforeInstanceLaunch`.
    #[serde(default)]
    pub optional_to_choose: u32,
}
