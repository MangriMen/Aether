use aether_core::features::{
    events::ContentInstallEvent,
    instance::{ContentDependency, ContentInstall},
};
use serde::Serialize;
use specta::Type;
use tauri_specta::Event;
use uuid::Uuid;

use super::{AtomicInstallParamsDto, ContentDependencyDto, ProviderIdDto};
use crate::core::FrontendError;

/// A content install in progress.
#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
#[expect(
    clippy::struct_field_names,
    reason = "three different ids, as the frontend reads them"
)]
pub struct ContentInstallDto {
    pub install_id: Uuid,
    pub provider_id: ProviderIdDto,
    pub content_id: String,
    /// The instance the content goes into; `null` for a modpack, which creates its own.
    pub instance_id: Option<String>,
}

#[derive(Debug, Serialize, Clone, Type, Event)]
pub struct ContentInstallEventDto {
    /// The number of the event, from one counter for all the events the backend sends: the
    /// frontend drops what it has seen already.
    pub seq: u32,
    #[serde(flatten)]
    pub kind: ContentInstallEventKindDto,
}

#[derive(Debug, Serialize, Clone, Type)]
#[serde(
    rename_all = "snake_case",
    rename_all_fields = "camelCase",
    tag = "type"
)]
pub enum ContentInstallEventKindDto {
    Started(ContentInstallDto),
    Finished {
        install_id: Uuid,
        provider_id: ProviderIdDto,
        content_id: String,
        instance_id: Option<String>,
        /// What the content needs and was installed without; empty when the install failed.
        missing_dependencies: Vec<MissingDependencyDto>,
        /// What the content needs and is there, but disabled, each with the path it is enabled by;
        /// empty when the install failed.
        disabled_dependencies: Vec<ContentDependencyDto>,
    },
    /// An instance made by `create_with_content` is there, and its content is not.
    NewInstanceWithoutContent {
        /// What to give `install_content` to try again.
        params: AtomicInstallParamsDto,
        error: FrontendError,
    },
}

/// Something installed content needs that could not be found. At least one of the names is there.
#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct MissingDependencyDto {
    pub content_id: Option<String>,
    pub version_id: Option<String>,
    pub file_name: Option<String>,
}

impl From<ContentDependency> for MissingDependencyDto {
    fn from(value: ContentDependency) -> Self {
        Self {
            content_id: value.content_id.map(|id| id.to_string()),
            version_id: value.version_id.map(|id| id.to_string()),
            file_name: value.file_name,
        }
    }
}

impl From<ContentInstall> for ContentInstallDto {
    fn from(value: ContentInstall) -> Self {
        Self {
            install_id: value.install_id,
            provider_id: value.provider_id.into(),
            content_id: value.content_id.to_string(),
            instance_id: value.instance_id.map(|id| id.to_string()),
        }
    }
}

impl From<ContentInstallEvent> for ContentInstallEventDto {
    fn from(value: ContentInstallEvent) -> Self {
        let kind = match value {
            ContentInstallEvent::Started(install) => {
                ContentInstallEventKindDto::Started(install.into())
            }
            ContentInstallEvent::Finished {
                install,
                missing_dependencies,
                disabled_dependencies,
            } => {
                let ContentInstallDto {
                    install_id,
                    provider_id,
                    content_id,
                    instance_id,
                } = install.into();
                ContentInstallEventKindDto::Finished {
                    install_id,
                    provider_id,
                    content_id,
                    instance_id,
                    missing_dependencies: missing_dependencies
                        .into_iter()
                        .map(Into::into)
                        .collect(),
                    disabled_dependencies: disabled_dependencies
                        .into_iter()
                        .map(Into::into)
                        .collect(),
                }
            }
            ContentInstallEvent::NewInstanceWithoutContent { params, error } => {
                ContentInstallEventKindDto::NewInstanceWithoutContent {
                    params: params.into(),
                    error: (&error).into(),
                }
            }
        };
        Self { seq: 0, kind }
    }
}
