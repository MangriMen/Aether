use aether_core_plugin_api::v0::{
    CapabilityMetadataDto, ContentProviderCapabilityMetadataDto, ImporterCapabilityMetadataDto,
    PluginCapabilitiesDto, PluginContentProviderCapabilityDto, PluginImporterCapabilityDto,
    PluginUpdaterCapabilityDto, ProviderHandlersDto, UpdaterCapabilityMetadataDto,
};

use crate::features::{
    instance::{
        CapabilityMetadata, ContentProviderCapabilityMetadata, ImporterCapabilityMetadata,
        UpdaterCapabilityMetadata,
    },
    plugins::{
        PluginCapabilities, PluginContentProviderCapability, PluginImporterCapability,
        PluginUpdaterCapability, ProviderHandlers,
    },
};

impl From<PluginCapabilities> for PluginCapabilitiesDto {
    fn from(v: PluginCapabilities) -> Self {
        Self {
            dollar_schema: None,
            importers: v.importers.into_iter().map(Into::into).collect(),
            updaters: v.updaters.into_iter().map(Into::into).collect(),
            content_providers: v.content_providers.into_iter().map(Into::into).collect(),
        }
    }
}

impl From<PluginImporterCapability> for PluginImporterCapabilityDto {
    fn from(v: PluginImporterCapability) -> Self {
        Self {
            metadata: v.metadata.into(),
            handler: v.handler,
            list_optional_files: v.list_optional_files,
        }
    }
}

impl From<PluginUpdaterCapability> for PluginUpdaterCapabilityDto {
    fn from(v: PluginUpdaterCapability) -> Self {
        Self {
            metadata: v.metadata.into(),
            handler: v.handler,
            list_optional_files: v.list_optional_files,
        }
    }
}

impl From<PluginContentProviderCapability> for PluginContentProviderCapabilityDto {
    fn from(v: PluginContentProviderCapability) -> Self {
        Self {
            metadata: v.metadata.into(),
            handlers: v.handlers.into(),
        }
    }
}

impl From<ProviderHandlers> for ProviderHandlersDto {
    fn from(v: ProviderHandlers) -> Self {
        Self {
            search: v.search,
            get_content: v.get_content,
            list_version: v.list_version,
            check_compatibility: v.check_compatibility,
            resolve_file: v.resolve_file,
            resolve_install_plan: v.resolve_install_plan,
            resolve_pack_metadata: v.resolve_pack_metadata,
            get_contents_metadata: v.get_contents_metadata,
            get_versions_metadata: v.get_versions_metadata,
            get_authors: v.get_authors,
            get_version: v.get_version,
            get_search_capabilities: v.get_search_capabilities,
        }
    }
}

// Capability metadata converters (instance domain → plugin-api DTO)

impl From<CapabilityMetadata> for CapabilityMetadataDto {
    fn from(v: CapabilityMetadata) -> Self {
        Self {
            id: v.id.into(),
            name: v.name,
            description: v.description,
            icon: v.icon,
        }
    }
}

impl From<ImporterCapabilityMetadata> for ImporterCapabilityMetadataDto {
    fn from(v: ImporterCapabilityMetadata) -> Self {
        Self {
            base: v.base.into(),
            field_label: v.field_label,
            supported_extensions: v.supported_extensions,
            pick_folder: v.pick_folder,
        }
    }
}

impl From<UpdaterCapabilityMetadata> for UpdaterCapabilityMetadataDto {
    fn from(v: UpdaterCapabilityMetadata) -> Self {
        Self {
            base: v.base.into(),
        }
    }
}

impl From<ContentProviderCapabilityMetadata> for ContentProviderCapabilityMetadataDto {
    fn from(v: ContentProviderCapabilityMetadata) -> Self {
        Self {
            base: v.base.into(),
            platform: v.platform.map(String::from),
        }
    }
}
