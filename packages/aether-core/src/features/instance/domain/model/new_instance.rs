use super::InstanceName;
use crate::features::{
    instance::PackInfo,
    minecraft::{GameVersion, LoaderVersionPreference, ModLoader},
};

/// Everything needed to create an instance.
///
/// Lives in the domain rather than next to `CreateInstanceUseCase` because an
/// [`InstallTarget::New`](super::InstallTarget::New) carries one: a plan that creates its
/// instance is still pure data.
#[derive(Debug, Clone, PartialEq)]
pub struct NewInstance {
    pub name: InstanceName,
    pub game_version: GameVersion,
    pub mod_loader: ModLoader,
    pub loader_version: Option<LoaderVersionPreference>,
    pub icon_path: Option<String>,
    /// The number the cube is drawn from, when the user was shown one; `None` draws it from the
    /// id the instance gets.
    pub cube_seed: Option<u32>,
    pub skip_install_instance: Option<bool>,
    pub pack_info: Option<PackInfo>,
}
