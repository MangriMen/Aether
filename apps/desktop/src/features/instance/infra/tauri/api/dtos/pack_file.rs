use std::path::PathBuf;

use aether_core::features::instance::{
    ContentPath, InstanceError, PackCopy, PackCopySide, PackFileChoice, PackFileVersion,
};
use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum PackCopySideDto {
    Mine,
    Pack,
}

impl From<PackCopySide> for PackCopySideDto {
    fn from(value: PackCopySide) -> Self {
        match value {
            PackCopySide::Mine => Self::Mine,
            PackCopySide::Pack => Self::Pack,
        }
    }
}

impl From<PackCopySideDto> for PackCopySide {
    fn from(value: PackCopySideDto) -> Self {
        match value {
            PackCopySideDto::Mine => Self::Mine,
            PackCopySideDto::Pack => Self::Pack,
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PackFileVersionDto {
    pub side: PackCopySideDto,
    pub in_place: bool,
    /// Of two versions of one side, the one changed earlier.
    pub is_older: bool,
    /// Choosing it loses another version for good.
    pub drops_copy: bool,
    pub location: PathBuf,
}

impl From<PackFileVersion> for PackFileVersionDto {
    fn from(value: PackFileVersion) -> Self {
        Self {
            side: value.side.into(),
            in_place: value.in_place,
            is_older: value.is_older,
            drops_copy: value.drops_copy,
            location: value.location,
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PackFileChoiceDto {
    pub path: String,
    pub versions: Vec<PackFileVersionDto>,
    /// What deleting the file takes; `null` unless the pack no longer has it.
    pub removal: Option<PackFileRemovalDto>,
}

#[derive(Debug, Clone, Copy, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PackFileRemovalDto {
    /// The deleted file takes the place of another version of the user's, which is lost.
    pub drops_copy: bool,
}

impl From<PackFileChoice> for PackFileChoiceDto {
    fn from(value: PackFileChoice) -> Self {
        Self {
            path: value.path.to_string(),
            versions: value.versions.into_iter().map(Into::into).collect(),
            removal: value.removal.map(|removal| PackFileRemovalDto {
                drops_copy: removal.drops_copy,
            }),
        }
    }
}

#[derive(Debug, Clone, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PackCopyDto {
    pub side: PackCopySideDto,
    pub path: String,
}

impl TryFrom<PackCopyDto> for PackCopy {
    type Error = InstanceError;

    fn try_from(value: PackCopyDto) -> Result<Self, Self::Error> {
        Ok(Self {
            side: value.side.into(),
            path: ContentPath::parse(&value.path)?,
        })
    }
}
