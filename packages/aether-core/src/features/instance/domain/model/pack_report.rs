use super::InstanceGame;

/// What a plugin tells of the pack it delivers itself, after it updated the instance or was told
/// of its launch. Empty when it has nothing to tell.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct PackReport {
    /// The pack's own label of the version that is in now.
    pub version_id: Option<String>,
    /// The game the mods in the instance are for.
    pub game: Option<InstanceGame>,
    /// The game the pack has moved to, when the plugin left the instance as it was for that.
    pub waiting_game: Option<InstanceGame>,
    /// How many optional files new to the pack went by what the pack has, without the user asked.
    pub optional_to_choose: u32,
}
