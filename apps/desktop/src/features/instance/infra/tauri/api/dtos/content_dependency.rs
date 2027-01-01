use aether_core::features::instance::{
    ContentDependency, ContentDependencyStatus, ContentDependents, ContentInstallPreview,
};
use serde::Serialize;
use specta::Type;

/// What installing content would do about something it depends on.
#[derive(Debug, Serialize, Clone, Copy, Type)]
#[serde(rename_all = "snake_case")]
pub enum ContentDependencyStatusDto {
    /// To be installed along with the content.
    Install,
    Installed,
    /// Installed in another version than the one the content names.
    OtherVersion,
    /// Installed, but disabled, and will stay so.
    Disabled,
    /// Needed, and could not be found: the content would be installed without it.
    Missing,
    /// Installed, and does not work with the content.
    Incompatible,
}

#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentDependencyDto {
    pub content_id: Option<String>,
    /// The version to be installed or installed; the one asked for when it is missing.
    pub version_id: Option<String>,
    pub file_name: Option<String>,
    /// The installed file, as `enable_contents` takes it; `null` for what is not installed.
    pub content_path: Option<String>,
    pub status: ContentDependencyStatusDto,
}

/// Which contents of an instance need the files asked about.
#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentDependentsDto {
    /// The files that stay and need one of those asked about, directly or through one another.
    pub content_paths: Vec<String>,
    /// Whether every file could be checked: without it an empty list says nothing.
    pub is_complete: bool,
}

impl From<ContentDependents> for ContentDependentsDto {
    fn from(value: ContentDependents) -> Self {
        Self {
            content_paths: value
                .content_paths
                .into_iter()
                .map(|path| path.to_string())
                .collect(),
            is_complete: value.is_complete,
        }
    }
}

/// What `install_content` would bring into the instance. For a modpack it is empty.
#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentInstallPreviewDto {
    /// The version of the content that would be installed, when the provider tells.
    pub version_id: Option<String>,
    pub dependencies: Vec<ContentDependencyDto>,
}

impl From<ContentDependencyStatus> for ContentDependencyStatusDto {
    fn from(value: ContentDependencyStatus) -> Self {
        match value {
            ContentDependencyStatus::Install => Self::Install,
            ContentDependencyStatus::Installed => Self::Installed,
            ContentDependencyStatus::OtherVersion => Self::OtherVersion,
            ContentDependencyStatus::Disabled => Self::Disabled,
            ContentDependencyStatus::Missing => Self::Missing,
            ContentDependencyStatus::Incompatible => Self::Incompatible,
        }
    }
}

impl From<ContentDependency> for ContentDependencyDto {
    fn from(value: ContentDependency) -> Self {
        Self {
            content_id: value.content_id.map(|id| id.to_string()),
            version_id: value.version_id.map(|id| id.to_string()),
            file_name: value.file_name,
            content_path: value.content_path.map(|path| path.to_string()),
            status: value.status.into(),
        }
    }
}

impl From<ContentInstallPreview> for ContentInstallPreviewDto {
    fn from(value: ContentInstallPreview) -> Self {
        Self {
            version_id: value.version_id.map(|id| id.to_string()),
            dependencies: value.dependencies.into_iter().map(Into::into).collect(),
        }
    }
}
