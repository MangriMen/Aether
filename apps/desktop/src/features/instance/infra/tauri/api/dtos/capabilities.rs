use aether_core::shared::capability::CapabilityEntry;
use serde::{Deserialize, Serialize};
use specta::Type;

use aether_core::features::instance::{
    CapabilityMetadata, ContentProviderCapabilityMetadata, ContentProviderEntry,
    ImporterCapabilityMetadata, UpdaterCapabilityMetadata,
};

use super::CapabilityEntryDto;

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CapabilityMetadataDto {
    /// Identifier for the capability (lowercase, kebab/underscore allowed).
    pub id: String,

    /// Display name of the capability.
    pub name: String,

    /// Optional detailed description of what this capability does.
    pub description: Option<String>,

    /// Optional icon file name or URL for the UI.
    pub icon: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ImporterCapabilityMetadataDto {
    #[serde(flatten)]
    pub base: CapabilityMetadataDto,

    ///Optional field label shown in the importer UI.
    pub field_label: Option<String>,

    /// List of supported file extensions, e.g., [`zip`, `mrpack`].
    pub supported_extensions: Vec<String>,

    /// The importer reads a folder, not a file: the UI asks for a folder.
    pub pick_folder: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterCapabilityMetadataDto {
    #[serde(flatten)]
    pub base: CapabilityMetadataDto,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentProviderCapabilityMetadataDto {
    #[serde(flatten)]
    pub base: CapabilityMetadataDto,

    /// The platform whose content the provider serves; providers sharing one are alternatives,
    /// and the user picks which of them is asked.
    pub platform: Option<String>,
}

/// A content provider that can be asked now: [`CapabilityEntryDto`] and what only the provider
/// itself tells.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentProviderEntryDto {
    pub plugin_id: String,
    pub capability: ContentProviderCapabilityMetadataDto,

    /// Whether the provider can tell what a file is by its contents.
    pub identifies_files: bool,
}

impl From<CapabilityMetadata> for CapabilityMetadataDto {
    fn from(m: CapabilityMetadata) -> Self {
        Self {
            id: m.id.into(),
            name: m.name,
            description: m.description,
            icon: m.icon,
        }
    }
}

impl From<aether_core::features::plugins::CapabilityMetadataDto> for CapabilityMetadataDto {
    fn from(dto: aether_core::features::plugins::CapabilityMetadataDto) -> Self {
        Self {
            id: dto.id,
            name: dto.name,
            description: dto.description,
            icon: dto.icon,
        }
    }
}

impl From<ImporterCapabilityMetadata> for ImporterCapabilityMetadataDto {
    fn from(m: ImporterCapabilityMetadata) -> Self {
        Self {
            base: m.base.into(),
            field_label: m.field_label,
            supported_extensions: m.supported_extensions,
            pick_folder: m.pick_folder,
        }
    }
}

impl From<aether_core::features::plugins::ImporterCapabilityMetadataDto>
    for ImporterCapabilityMetadataDto
{
    fn from(dto: aether_core::features::plugins::ImporterCapabilityMetadataDto) -> Self {
        Self {
            base: dto.base.into(),
            field_label: dto.field_label,
            supported_extensions: dto.supported_extensions,
            pick_folder: dto.pick_folder,
        }
    }
}

impl From<CapabilityEntry<ImporterCapabilityMetadata>>
    for CapabilityEntryDto<ImporterCapabilityMetadataDto>
{
    fn from(value: CapabilityEntry<ImporterCapabilityMetadata>) -> Self {
        CapabilityEntryDto {
            plugin_id: value.plugin_id.into(),
            capability: value.capability.into(),
        }
    }
}

impl From<UpdaterCapabilityMetadata> for UpdaterCapabilityMetadataDto {
    fn from(m: UpdaterCapabilityMetadata) -> Self {
        Self {
            base: m.base.into(),
        }
    }
}

impl From<aether_core::features::plugins::UpdaterCapabilityMetadataDto>
    for UpdaterCapabilityMetadataDto
{
    fn from(dto: aether_core::features::plugins::UpdaterCapabilityMetadataDto) -> Self {
        Self {
            base: dto.base.into(),
        }
    }
}

impl From<aether_core::features::plugins::ContentProviderCapabilityMetadataDto>
    for ContentProviderCapabilityMetadataDto
{
    fn from(dto: aether_core::features::plugins::ContentProviderCapabilityMetadataDto) -> Self {
        Self {
            base: dto.base.into(),
            platform: dto.platform,
        }
    }
}

impl From<ContentProviderCapabilityMetadata> for ContentProviderCapabilityMetadataDto {
    fn from(m: ContentProviderCapabilityMetadata) -> Self {
        Self {
            base: m.base.into(),
            platform: m.platform.map(String::from),
        }
    }
}

impl From<ContentProviderEntry> for ContentProviderEntryDto {
    fn from(value: ContentProviderEntry) -> Self {
        Self {
            plugin_id: value.plugin_id.into(),
            capability: value.capability.into(),
            identifies_files: value.identifies_files,
        }
    }
}
