use std::path::PathBuf;

use aether_core::features::instance::{BrokenInstance, BrokenInstanceOrigin, BrokenInstanceReason};
use serde::Serialize;
use specta::Type;

use crate::core::CauseDto;

#[derive(Serialize, Clone, Copy, Debug, Eq, PartialEq, Type)]
#[serde(rename_all = "snake_case")]
pub enum BrokenInstanceOriginDto {
    /// A record of the database that cannot be read.
    Database,
    /// A folder with a legacy instance file that is not in the database.
    LegacyFile,
}

/// Why an instance cannot be read; the code picks the translation.
#[derive(Serialize, Clone, Debug, Type)]
#[serde(
    tag = "code",
    content = "payload",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum BrokenInstanceReasonDto {
    InvalidId,
    InvalidGameVersion { value: String },
    InvalidLoader { value: String },
    InvalidInstallStage { value: String },
    InvalidColumn { column: String },
    UnreadableFile { cause: CauseDto },
    LegacyIdMismatch { file_id: String },
    NotMigrated,
}

/// An instance the launcher stores but cannot read.
#[derive(Serialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct BrokenInstanceDto {
    /// The id as stored; not necessarily one that names a folder.
    pub id: String,
    /// Its folder, for an id that names one.
    pub dir: Option<String>,
    pub origin: BrokenInstanceOriginDto,
    pub reason: BrokenInstanceReasonDto,
    /// The number the cube is drawn from, 0 included; without one it is drawn from the id.
    pub cube_seed: Option<u32>,
}

impl From<BrokenInstance> for BrokenInstanceDto {
    fn from(value: BrokenInstance) -> Self {
        Self {
            id: value.id,
            // As the system writes it: the parts of a path may have been joined with either slash.
            dir: value.dir.map(|dir| {
                dir.components()
                    .collect::<PathBuf>()
                    .to_string_lossy()
                    .into_owned()
            }),
            origin: match value.origin {
                BrokenInstanceOrigin::Database => BrokenInstanceOriginDto::Database,
                BrokenInstanceOrigin::LegacyFile => BrokenInstanceOriginDto::LegacyFile,
            },
            reason: value.reason.into(),
            cube_seed: value.cube_seed,
        }
    }
}

impl From<BrokenInstanceReason> for BrokenInstanceReasonDto {
    fn from(value: BrokenInstanceReason) -> Self {
        match value {
            BrokenInstanceReason::InvalidId => Self::InvalidId,
            BrokenInstanceReason::InvalidGameVersion { value } => {
                Self::InvalidGameVersion { value }
            }
            BrokenInstanceReason::InvalidLoader { value } => Self::InvalidLoader { value },
            BrokenInstanceReason::InvalidInstallStage { value } => {
                Self::InvalidInstallStage { value }
            }
            BrokenInstanceReason::InvalidColumn { column } => Self::InvalidColumn { column },
            BrokenInstanceReason::UnreadableFile { source } => Self::UnreadableFile {
                cause: CauseDto::of_source(source.0.as_ref()),
            },
            BrokenInstanceReason::LegacyIdMismatch { file_id } => {
                Self::LegacyIdMismatch { file_id }
            }
            BrokenInstanceReason::NotMigrated => Self::NotMigrated,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn should_serialize_the_reason_by_code_with_its_payload_when_it_has_one() {
        let dto = BrokenInstanceDto::from(BrokenInstance {
            id: "a".to_owned(),
            dir: Some(PathBuf::from("instances/a")),
            origin: BrokenInstanceOrigin::Database,
            reason: BrokenInstanceReason::InvalidGameVersion {
                value: "x".to_owned(),
            },
            cube_seed: None,
        });

        let value = serde_json::to_value(dto).unwrap();

        assert_eq!(value["origin"], "database");
        assert_eq!(value["reason"]["code"], "INVALID_GAME_VERSION");
        assert_eq!(value["reason"]["payload"]["value"], "x");
    }

    #[test]
    fn should_send_no_folder_when_the_id_names_none() {
        let dto = BrokenInstanceDto::from(BrokenInstance {
            id: "../x".to_owned(),
            dir: None,
            origin: BrokenInstanceOrigin::Database,
            reason: BrokenInstanceReason::InvalidId,
            cube_seed: None,
        });

        let value = serde_json::to_value(dto).unwrap();

        assert!(value["dir"].is_null());
        assert_eq!(value["reason"], serde_json::json!({ "code": "INVALID_ID" }));
    }

    #[cfg(windows)]
    #[test]
    fn should_write_the_folder_with_the_slashes_of_the_system_when_its_parts_were_joined_with_others()
     {
        let dto = BrokenInstanceDto::from(BrokenInstance {
            id: "a".to_owned(),
            dir: Some(PathBuf::from(r"C:/data\instances").join("a")),
            origin: BrokenInstanceOrigin::Database,
            reason: BrokenInstanceReason::InvalidId,
            cube_seed: None,
        });

        assert_eq!(dto.dir.as_deref(), Some(r"C:\data\instances\a"));
    }
}
