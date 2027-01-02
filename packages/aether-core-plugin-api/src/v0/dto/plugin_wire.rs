use register_schema::RegisterSchema;
use schemars::JsonSchema;

use super::{
    CachedFileDto, ChangeContentsParamsDto, CheckCompatibilityResultDto, CommandDto,
    ContentItemDto, ContentSearchParamsDto, ContentSearchResultDto, ContentVersionDto,
    DownloadToCacheParamsDto, GetAuthorsParamsDto, GetAuthorsResultDto, GetContentParamsDto,
    GetContentsMetadataParamsDto, GetContentsMetadataResultDto, GetSearchCapabilitiesParamsDto,
    GetVersionParamsDto, GetVersionsMetadataParamsDto, GetVersionsMetadataResultDto, HostError,
    HttpGetManyRequestDto, HttpGetManyResponseDto, HttpPostJsonRequestDto, HttpRequestDto,
    HttpResponseDto, InstallPlanDto, InstanceCreatedDto, InstanceDirDto, InstanceFileBytesDto,
    InstanceIdParamsDto, JavaDto, JavaVersionParamsDto, ListContentResultDto,
    ListOptionalFilesParamsDto, ListVersionsParamsDto, ListVersionsResultDto, LogParamsDto,
    NewInstanceDto, OptionalPackFilesDto, OutputDto, PackMetadataDto, PackReportDto, PackSourceDto,
    PluginCheckCompatibilityParamsDto, PluginImportInstanceDto, PluginInternalEventDto,
    ReadInstanceFileParamsDto, ResolveFileParamsDto, ResolveInstallPlanParamsDto, ResolvedFileDto,
    SearchCapabilitiesDto, UpdateInstanceParamsDto, WriteInstanceFileParamsDto,
};

/// Every structured value that crosses the plugin boundary, in one schema: the properties only
/// name the types, which are described under `$defs`. Which one a host function or an export
/// takes and returns is in the README of the plugin API; how a value is encoded is in its
/// "Wire format" section.
// Published as `schemas/plugin-wire.schema.json`. A plain `//` comment, so that it stays out of
// the schema `description`; see `PluginManifestDto`.
#[derive(JsonSchema, RegisterSchema)]
#[schemars(rename = "PluginWire", rename_all = "camelCase")]
#[schema_category("plugin_api")]
#[schema_name("PluginWire")]
pub struct PluginWireDto {
    /// What every host function returns on failure, inside `{"status": "err", "data": …}`.
    pub host_error: HostError,

    // Host functions: what the plugin sends.
    pub log: LogParamsDto,
    pub java_version: JavaVersionParamsDto,
    pub instance_id: InstanceIdParamsDto,
    pub change_contents: ChangeContentsParamsDto,
    pub command: CommandDto,
    pub new_instance: NewInstanceDto,
    pub write_instance_file: WriteInstanceFileParamsDto,
    pub read_instance_file: ReadInstanceFileParamsDto,
    pub http_request: HttpRequestDto,
    pub http_get_many_request: HttpGetManyRequestDto,
    pub http_post_json_request: HttpPostJsonRequestDto,
    pub download_to_cache: DownloadToCacheParamsDto,

    // Host functions: what comes back inside `{"status": "ok", "data": …}`.
    pub output: OutputDto,
    pub java: JavaDto,
    pub instance_dir: InstanceDirDto,
    pub instance_created: InstanceCreatedDto,
    pub list_content_result: ListContentResultDto,
    pub instance_file_bytes: InstanceFileBytesDto,
    pub http_response: HttpResponseDto,
    pub http_get_many_response: HttpGetManyResponseDto,
    pub cached_file: CachedFileDto,

    // Exports the host calls: what it sends.
    pub internal_event: PluginInternalEventDto,
    pub import_instance: PluginImportInstanceDto,
    pub update_instance_params: UpdateInstanceParamsDto,
    pub list_optional_files_params: ListOptionalFilesParamsDto,
    pub content_search_params: ContentSearchParamsDto,
    pub get_search_capabilities_params: GetSearchCapabilitiesParamsDto,
    pub get_content_params: GetContentParamsDto,
    pub list_versions_params: ListVersionsParamsDto,
    pub get_version_params: GetVersionParamsDto,
    pub resolve_file_params: ResolveFileParamsDto,
    pub resolve_install_plan_params: ResolveInstallPlanParamsDto,
    pub pack_source: PackSourceDto,
    pub get_contents_metadata_params: GetContentsMetadataParamsDto,
    pub get_versions_metadata_params: GetVersionsMetadataParamsDto,
    pub get_authors_params: GetAuthorsParamsDto,
    pub check_compatibility_params: PluginCheckCompatibilityParamsDto,

    // Exports the host calls: what they answer.
    pub pack_report: PackReportDto,
    pub optional_pack_files: OptionalPackFilesDto,
    pub content_search_result: ContentSearchResultDto,
    pub search_capabilities: SearchCapabilitiesDto,
    pub content_item: ContentItemDto,
    pub content_version: ContentVersionDto,
    pub list_versions_result: ListVersionsResultDto,
    pub resolved_file: ResolvedFileDto,
    pub install_plan: InstallPlanDto,
    pub pack_metadata: PackMetadataDto,
    pub get_contents_metadata_result: GetContentsMetadataResultDto,
    pub get_versions_metadata_result: GetVersionsMetadataResultDto,
    pub get_authors_result: GetAuthorsResultDto,
    pub check_compatibility_result: CheckCompatibilityResultDto,
}
