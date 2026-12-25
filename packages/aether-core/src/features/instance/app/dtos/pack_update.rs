use crate::features::{
    instance::ContentVersionId,
    minecraft::{GameVersion, ModLoader},
};

/// What an update of an instance's pack would install, as far as it can be told beforehand.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PackUpdate {
    /// The installed version: an update would apply it again.
    UpToDate { version_id: ContentVersionId },
    /// Another version. Not necessarily a newer one: an installed version that cannot be read
    /// sets no floor.
    Available {
        version_id: ContentVersionId,
        version_name: Option<String>,
        game_version: GameVersion,
        mod_loader: ModLoader,
    },
    /// The pack's provider cannot tell: a plugin that updates its packs itself.
    Unknown,
}
