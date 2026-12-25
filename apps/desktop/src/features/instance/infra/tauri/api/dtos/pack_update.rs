use aether_core::features::instance::PackUpdate;
use serde::Serialize;
use specta::Type;

use crate::features::minecraft::infra::ModLoaderDto;

#[derive(Debug, Clone, Serialize, Type)]
#[serde(
    tag = "status",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum PackUpdateDto {
    UpToDate {
        version_id: String,
    },
    Available {
        version_id: String,
        version_name: Option<String>,
        game_version: String,
        mod_loader: ModLoaderDto,
    },
    Unknown,
}

impl From<PackUpdate> for PackUpdateDto {
    fn from(value: PackUpdate) -> Self {
        match value {
            PackUpdate::UpToDate { version_id } => Self::UpToDate {
                version_id: version_id.into(),
            },
            PackUpdate::Available {
                version_id,
                version_name,
                game_version,
                mod_loader,
            } => Self::Available {
                version_id: version_id.into(),
                version_name,
                game_version: game_version.into(),
                mod_loader: mod_loader.into(),
            },
            PackUpdate::Unknown => Self::Unknown,
        }
    }
}
