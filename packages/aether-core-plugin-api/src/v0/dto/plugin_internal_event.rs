use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::v0::InstanceGameDto;

#[derive(Serialize, JsonSchema, Deserialize, Clone, Debug)]
#[serde(
    tag = "type",
    content = "data",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum PluginInternalEventDto {
    Loaded,
    Unloaded,
    /// Answered with a `PackReportDto`, or with nothing.
    BeforeInstanceLaunch {
        instance_id: String,
        /// The game the instance is about to start.
        game: InstanceGameDto,
    },
    AfterInstanceLaunch {
        instance_id: String,
    },
}
