use chrono::{DateTime, Utc};

use crate::{
    features::{
        minecraft::{GameVersion, LoaderVersionPreference, ModLoader},
        settings::{Hooks, MemorySettings, WindowSettings},
    },
    shared::overridable::domain::Overridable,
};

use super::{InstanceId, InstanceInstallStage, InstanceName, PackInfo, PendingPack};

#[derive(Debug, Clone)]
pub struct InstanceSnapshot {
    pub id: InstanceId,

    pub name: InstanceName,
    pub icon_path: Option<String>,
    pub cube_seed: Option<u32>,

    pub install_stage: InstanceInstallStage,

    // Metadata
    pub game_version: GameVersion,
    pub loader: ModLoader,
    pub loader_version: Option<LoaderVersionPreference>,

    // Launch arguments
    pub java_path: Overridable<String>,
    pub launch_args: Overridable<Vec<String>>,
    pub env_vars: Overridable<Vec<(String, String)>>,

    // Runtime settings
    pub memory: Overridable<MemorySettings>,

    // Window settings
    pub window: Overridable<WindowSettings>,

    // Timestamps
    pub created: DateTime<Utc>,
    pub modified: DateTime<Utc>,
    pub last_played: Option<DateTime<Utc>>,

    // Stats
    pub time_played: u64,
    pub recent_time_played: u64,

    // Hooks
    pub hooks: Overridable<Hooks>,

    pub pack_info: Option<PackInfo>,
    pub pending_pack: Option<PendingPack>,
}
