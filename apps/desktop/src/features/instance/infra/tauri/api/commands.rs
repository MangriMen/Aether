use aether_core::features::instance::{
    ChangeContentState, ContentCompatibilityCheckParams, ContentGetParams, ContentGetVersionParams,
    ContentInstallParams, ContentListVersionsParams, ContentManagementPort, ContentPath,
    ContentProviderPort, ContentSearchParams, ContentStateAction, ContentVersionId,
    EditInstanceIcon, ImportContent, ImportInstance, InstanceCrudPort, InstanceError,
    InstanceGroupEdit, InstanceGroupId, InstanceGroupName, InstanceGroupsPort, InstanceId,
    InstanceLifecyclePort, InstanceServicesPort, LinkContentSources, NewInstance,
    NewInstanceContent, PackCopy, ProviderId, RemoveContent, UnlinkContentSource,
};
use aether_core::shared::cache::infra::AssetPreview;
use std::{
    collections::{HashMap, HashSet},
    path::PathBuf,
};
use tauri::State;

use crate::{
    FrontendResult,
    core::{ContainerState, format_asset_url},
    features::{
        instance::infra::{
            BrokenInstanceDto, CapabilityEntryDto, ContentCompatibilityCheckParamsDto,
            ContentCompatibilityResultDto, ContentDependentsDto, ContentFileDto,
            ContentGetParamsDto, ContentGetVersionParamsDto, ContentInstallDto,
            ContentInstallEventDto, ContentInstallParamsDto, ContentInstallPreviewDto,
            ContentItemDto, ContentListVersionParamsDto, ContentProviderEntryDto,
            ContentSearchCapabilitiesDto, ContentSearchCapabilitiesParamsDto,
            ContentSearchParamsDto, ContentSearchResultDto, ContentTypeDto, ContentVersionDto,
            CreatedInstanceDto, EditInstanceDto, EditInstanceGroupDto, EditInstanceIconDto,
            ImportInstanceDto, ImporterCapabilityMetadataDto, InstanceDto, InstanceEventDto,
            InstanceGroupDto, LinkedContentSourcesDto, NewInstanceContentDto, NewInstanceDto,
            OptionalPackFilesDto, PackCopyDto, PackFileChoiceDto, PackGameWaitingEventDto,
            PackOptionalFilesEventDto, PackUpdateDto, PackUpdateFailedEventDto, ProviderIdDto,
            parse_instance_ids,
        },
        process::MinecraftProcessMetadataDto,
    },
    shared::{
        IdempotencyManager, RequestId, TauriIdempotencyExt,
        commands::{INSTANCE_PLUGIN_NAME, instance_commands},
    },
};

#[must_use]
pub fn init<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new(INSTANCE_PLUGIN_NAME)
        .invoke_handler(instance_commands!(tauri::generate_handler!))
        .build()
}

#[must_use]
pub fn get_specta_commands<R: tauri::Runtime>() -> tauri_specta::Commands<R> {
    instance_commands!(tauri_specta::collect_commands!)
}

#[must_use]
pub fn get_specta_events() -> tauri_specta::Events {
    tauri_specta::collect_events![
        InstanceEventDto,
        ContentInstallEventDto,
        PackGameWaitingEventDto,
        PackOptionalFilesEventDto,
        PackUpdateFailedEventDto
    ]
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn create(
    new_instance: NewInstanceDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<String> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    Ok(container
        .create_instance_use_case()
        .execute(
            NewInstance::try_from(new_instance).map_err(aether_core::Error::from)?,
            None,
        )
        .await
        .map_err(aether_core::Error::from)?
        .to_string())
}

/// Creates an instance and installs `content` with what it needs into it. Answers once both are
/// over; an error means the instance was not created.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn create_with_content(
    new_instance: NewInstanceDto,
    content: NewInstanceContentDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<CreatedInstanceDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    Ok(container
        .create_instance_with_content_use_case()
        .execute(
            NewInstance::try_from(new_instance).map_err(aether_core::Error::from)?,
            NewInstanceContent::try_from(content).map_err(aether_core::Error::from)?,
        )
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn import(
    import_instance: ImportInstanceDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    Ok(container
        .import_instance_use_case()
        .execute(ImportInstance::try_from(import_instance).map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_importers(
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<CapabilityEntryDto<ImporterCapabilityMetadataDto>>> {
    let container = container.0.clone();
    Ok(container
        .list_importers_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(Into::into)
        .collect())
}

/// What of the pack at `path` the user may leave out of its import. Empty when there is nothing to
/// choose.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_optional_files_of_source(
    plugin_id: String,
    importer_id: String,
    path: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<OptionalPackFilesDto> {
    // The same source as of an import, so read the same way.
    let source = ImportInstance::try_from(ImportInstanceDto {
        plugin_id,
        importer_id,
        path,
        optional_files: None,
    })
    .map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .list_optional_pack_files_use_case()
        .of_source(source.plugin_id, source.importer_id, source.path)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// What of the pack of an instance, as an update would bring it, the user may leave out. Empty when
/// there is nothing to choose.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_optional_files_of_instance(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<OptionalPackFilesDto> {
    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .list_optional_pack_files_use_case()
        .of_instance(id)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list(container: State<'_, ContainerState>) -> FrontendResult<Vec<InstanceDto>> {
    let container = container.0.clone();
    Ok(container
        .list_instances_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(std::convert::Into::into)
        .collect())
}

/// The instances that are stored but cannot be read, with why.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_broken(
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<BrokenInstanceDto>> {
    let container = container.0.clone();
    Ok(container
        .list_broken_instances_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(Into::into)
        .collect())
}

/// The instance the user keeps at the top of the home page.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_pinned(container: State<'_, ContainerState>) -> FrontendResult<Option<String>> {
    let container = container.0.clone();
    Ok(container
        .get_pinned_instance_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .map(|id| id.to_string()))
}

/// Pins this instance instead of the one pinned before.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn pin(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .pin_instance_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

/// Removes the pin of this instance; that of another one stays.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn unpin(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .unpin_instance_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

/// The groups of instances in the order the user keeps them.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_groups(
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<InstanceGroupDto>> {
    let container = container.0.clone();
    Ok(container
        .list_instance_groups_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(InstanceGroupDto::from)
        .collect())
}

/// Creates a group after the others and returns its id.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn create_group(
    name: String,
    instance_ids: Vec<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<String> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let name = InstanceGroupName::parse(&name)
        .map_err(InstanceError::from)
        .map_err(aether_core::Error::from)?;
    let instance_ids = parse_instance_ids(instance_ids).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .create_instance_group_use_case()
        .execute(name, instance_ids)
        .await
        .map_err(aether_core::Error::from)?
        .to_string())
}

/// Renames a group, adds instances to it and removes them from it, all at once.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn edit_group(
    id: String,
    edit: EditInstanceGroupDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id: InstanceGroupId = id.parse().map_err(aether_core::Error::from)?;
    let edit = InstanceGroupEdit::try_from(edit).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .edit_instance_group_use_case()
        .execute(id, edit)
        .await
        .map_err(aether_core::Error::from)?)
}

/// Puts a group right before `before_id`, or after all the others without one.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn move_group(
    id: String,
    before_id: Option<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id: InstanceGroupId = id.parse().map_err(aether_core::Error::from)?;
    let before = before_id
        .map(|before| before.parse::<InstanceGroupId>())
        .transpose()
        .map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .move_instance_group_use_case()
        .execute(id, before)
        .await
        .map_err(aether_core::Error::from)?)
}

/// Removes a group; its instances stay.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn remove_group(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id: InstanceGroupId = id.parse().map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .remove_instance_group_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

/// Removes a broken instance by the id `list_broken` gave. Not an instance that is readable.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn remove_broken(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    Ok(container
        .remove_broken_instance_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get(id: String, container: State<'_, ContainerState>) -> FrontendResult<InstanceDto> {
    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .get_instance_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_dir(id: String, container: State<'_, ContainerState>) -> FrontendResult<PathBuf> {
    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container.location_info().instance_dir(&id))
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn install(
    id: String,
    force: bool,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .instance_install_service()
        .execute(id, force, None)
        .await
        .map_err(aether_core::Error::from)?)
}

/// Returns how many files the update left the user a choice in, for `list_pack_files`.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn update(
    id: String,
    version: Option<String>,
    optional_files: Option<HashMap<String, bool>>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<u32> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let version = version
        .map(ContentVersionId::try_from)
        .transpose()
        .map_err(InstanceError::from)
        .map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    let files_to_choose = container
        .update_instance_use_case()
        .execute(id, version, optional_files)
        .await
        .map_err(aether_core::Error::from)?;
    Ok(u32::try_from(files_to_choose).unwrap_or(u32::MAX))
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn check_pack_update(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<PackUpdateDto> {
    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .check_pack_update_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// The files of the instance the user can choose between theirs and the pack's of.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_pack_files(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<PackFileChoiceDto>> {
    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .list_pack_files_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(Into::into)
        .collect())
}

/// Puts the copies into the instance, each in exchange for the file that is there.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn choose_pack_files(
    id: String,
    copies: Vec<PackCopyDto>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let copies = copies
        .into_iter()
        .map(PackCopy::try_from)
        .collect::<Result<Vec<_>, _>>()
        .map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .choose_pack_files_use_case()
        .execute(id, copies)
        .await
        .map_err(aether_core::Error::from)?)
}

/// Takes a changed file the pack no longer has out of the instance, keeping it as a copy.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn remove_pack_file(
    id: String,
    path: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let path = ContentPath::parse(&path)
        .map_err(InstanceError::from)
        .map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .choose_pack_files_use_case()
        .remove_dropped(id, path)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn edit(
    id: String,
    edit_instance: EditInstanceDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<InstanceDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .edit_instance_use_case()
        .execute(id, edit_instance.try_into()?)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn remove(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .remove_instance_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn launch(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<MinecraftProcessMetadataDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .launch_instance_with_active_account_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// The instances being launched, which `stop` calls off. The page asks it when it opens, for a
/// launch that began before it was reloaded; `LaunchStarted` and `LaunchEnded` tell the rest.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_launching(container: State<'_, ContainerState>) -> FrontendResult<Vec<String>> {
    Ok(container
        .0
        .launch_cancellations()
        .launching()
        .into_iter()
        .map(|id| id.to_string())
        .collect())
}

/// Stops the instance: calls its launch off while it has no game yet, or ends its game. Nothing
/// to stop is no error.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn stop(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .stop_instance_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn import_contents(
    instance_id: String,
    content_type: ContentTypeDto,
    source_paths: Vec<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let instance_id = InstanceId::try_from(instance_id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .import_content_use_case()
        .execute(ImportContent::new(
            instance_id,
            content_type.into(),
            source_paths.iter().map(PathBuf::from).collect(),
        ))
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_content(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<HashMap<String, ContentFileDto>> {
    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .list_content_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(|(k, v)| (k, v.into()))
        .collect())
}

/// The contents of several instances in one call, listed side by side. An instance whose
/// contents cannot be listed is left out of the answer, the others are not held back by it.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_contents(
    ids: Vec<String>,
    container: State<'_, ContainerState>,
) -> FrontendResult<HashMap<String, HashMap<String, ContentFileDto>>> {
    let use_case = container.0.list_content_use_case();
    let mut listing = tokio::task::JoinSet::new();
    for id in ids {
        let Ok(instance_id) = InstanceId::try_from(id.clone()) else {
            tracing::warn!(instance_id = %id, "Could not list the contents of an instance: not a valid id");
            continue;
        };
        let use_case = use_case.clone();
        listing.spawn(async move { (id, use_case.execute(instance_id).await) });
    }

    let mut contents = HashMap::new();
    while let Some(done) = listing.join_next().await {
        let (id, result) = match done {
            Ok(done) => done,
            Err(err) => {
                tracing::warn!(error = %err, "Listing the contents of an instance did not finish");
                continue;
            }
        };
        match result {
            Ok(files) => {
                contents.insert(id, files.into_iter().map(|(k, v)| (k, v.into())).collect());
            }
            Err(err) => {
                tracing::warn!(instance_id = %id, error = %err, "Could not list the contents of the instance");
            }
        }
    }
    Ok(contents)
}

/// Where the file of `content_path` is on disk, for the file manager to show.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_content_file_path(
    id: String,
    content_path: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<PathBuf> {
    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let content_path = ContentPath::parse(&content_path)
        .map_err(InstanceError::from)
        .map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    let path = container
        .locate_content_file_use_case()
        .execute(id, content_path)
        .await
        .map_err(aether_core::Error::from)?;

    Ok(path.ok_or_else(|| {
        crate::Error::from(std::io::Error::new(
            std::io::ErrorKind::NotFound,
            "The content file is no longer there",
        ))
    })?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn install_content(
    payload: ContentInstallParamsDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<Option<ContentTypeDto>> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    Ok(container
        .install_content_use_case()
        .execute(ContentInstallParams::try_from(payload).map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?
        .installed_as
        .map(ContentTypeDto::from))
}

/// What `install_content` would do with the same payload. Asks the provider about every
/// dependency, so it is meant for one instance at a time.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn preview_content_install(
    payload: ContentInstallParamsDto,
    container: State<'_, ContainerState>,
) -> FrontendResult<ContentInstallPreviewDto> {
    let container = container.0.clone();
    Ok(container
        .preview_content_install_use_case()
        .execute(ContentInstallParams::try_from(payload).map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// The content installs in progress. The page asks it when it opens, for an install that began
/// before it was reloaded; the events of [`ContentInstallEventDto`] tell the rest.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_content_installs(
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<ContentInstallDto>> {
    Ok(container
        .0
        .content_installs()
        .list()
        .into_iter()
        .map(ContentInstallDto::from)
        .collect())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn enable_contents(
    id: String,
    content_paths: Vec<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let content_paths = parse_content_paths(&content_paths)?;
    let container = container.0.clone();
    Ok(container
        .change_content_state_use_case()
        .execute(ChangeContentState::multiple(
            id,
            content_paths,
            ContentStateAction::Enable,
        ))
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn disable_contents(
    id: String,
    content_paths: Vec<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let content_paths = parse_content_paths(&content_paths)?;
    let container = container.0.clone();
    Ok(container
        .change_content_state_use_case()
        .execute(ChangeContentState::multiple(
            id,
            content_paths,
            ContentStateAction::Disable,
        ))
        .await
        .map_err(aether_core::Error::from)?)
}

/// Which contents of the instance need the files at `content_paths`, to tell before they are
/// removed. Asks the sources, so it may take a while.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn find_content_dependents(
    id: String,
    content_paths: Vec<String>,
    container: State<'_, ContainerState>,
) -> FrontendResult<ContentDependentsDto> {
    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let content_paths = parse_content_paths(&content_paths)?;
    let container = container.0.clone();
    Ok(container
        .find_content_dependents_use_case()
        .execute(id, content_paths)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Finds out by their bytes what those of the files that have no source are, and records it. Shows
/// a bar, from which it may be called off; an error means that no file was linked.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn link_content_sources(
    id: String,
    provider_id: ProviderIdDto,
    content_paths: Vec<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<LinkedContentSourcesDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let input = LinkContentSources {
        instance_id: InstanceId::try_from(id).map_err(aether_core::Error::from)?,
        provider_id: ProviderId::try_from(provider_id).map_err(aether_core::Error::from)?,
        content_paths: parse_content_paths(&content_paths)?,
    };
    let container = container.0.clone();
    Ok(container
        .link_content_sources_use_case()
        .execute(input)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Takes the source away from the file of `content_path`: from then on it counts as added by hand.
/// The file is not changed.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn unlink_content_source(
    id: String,
    content_path: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let input = UnlinkContentSource {
        instance_id: InstanceId::try_from(id).map_err(aether_core::Error::from)?,
        content_path: ContentPath::parse(&content_path)
            .map_err(InstanceError::from)
            .map_err(aether_core::Error::from)?,
    };
    let container = container.0.clone();
    Ok(container
        .unlink_content_source_use_case()
        .execute(input)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn remove_contents(
    id: String,
    content_paths: Vec<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = InstanceId::try_from(id).map_err(aether_core::Error::from)?;
    let content_paths = parse_content_paths(&content_paths)?;
    let container = container.0.clone();
    Ok(container
        .remove_content_use_case()
        .execute(RemoveContent::multiple(id, content_paths))
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_content_providers(
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<ContentProviderEntryDto>> {
    let container = container.0.clone();
    Ok(container
        .list_providers_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(Into::into)
        .collect())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn search_content(
    payload: ContentSearchParamsDto,
    container: State<'_, ContainerState>,
) -> FrontendResult<ContentSearchResultDto> {
    let container = container.0.clone();
    Ok(container
        .search_content_use_case()
        .execute(ContentSearchParams::try_from(payload).map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_search_capabilities(
    params: ContentSearchCapabilitiesParamsDto,
    container: State<'_, ContainerState>,
) -> FrontendResult<ContentSearchCapabilitiesDto> {
    let container = container.0.clone();
    Ok(container
        .get_search_capabilities_use_case()
        .execute(params.try_into().map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn check_compatibility(
    instance_ids: HashSet<String>,
    check_params: ContentCompatibilityCheckParamsDto,
    container: State<'_, ContainerState>,
) -> FrontendResult<HashMap<String, ContentCompatibilityResultDto>> {
    let instance_ids = instance_ids
        .into_iter()
        .map(InstanceId::try_from)
        .collect::<Result<HashSet<_>, _>>()
        .map_err(aether_core::Error::from)?;
    let container = container.0.clone();
    Ok(container
        .check_content_compatibility_use_case()
        .execute(
            instance_ids,
            ContentCompatibilityCheckParams::try_from(check_params)
                .map_err(aether_core::Error::from)?,
        )
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(|(k, v)| (k.to_string(), v.into()))
        .collect())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_content(
    params: ContentGetParamsDto,
    container: State<'_, ContainerState>,
) -> FrontendResult<ContentItemDto> {
    let container = container.0.clone();
    Ok(container
        .get_content_use_case()
        .execute(ContentGetParams::try_from(params).map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_content_version(
    params: ContentListVersionParamsDto,
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<ContentVersionDto>> {
    let container = container.0.clone();
    Ok(container
        .list_content_versions_use_case()
        .execute(ContentListVersionsParams::try_from(params).map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(Into::into)
        .collect())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_content_version(
    params: ContentGetVersionParamsDto,
    container: State<'_, ContainerState>,
) -> FrontendResult<ContentVersionDto> {
    let container = container.0.clone();
    Ok(container
        .get_content_version_use_case()
        .execute(ContentGetVersionParams::try_from(params).map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn edit_icon(
    edit_instance_icon: EditInstanceIconDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();

    container
        .edit_instance_icon_use_case()
        .execute(EditInstanceIcon::try_from(edit_instance_icon).map_err(aether_core::Error::from)?)
        .await
        .map_err(aether_core::Error::from)?;

    Ok(())
}

/// Reads the picked image into memory, checked as `edit_icon` checks it, and returns the address
/// to show it by until the next preview or `clear_icon_preview`. A file that is refused leaves
/// the previous preview in place. `null` means that a later call was there first and there is
/// nothing to change.
///
/// Only for showing: an instance is created with the path of the file, not with this address.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn preview_icon(
    path: PathBuf,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    preview: State<'_, AssetPreview>,
) -> FrontendResult<Option<String>> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let name = preview
        .show(&path)
        .await
        .map_err(InstanceError::from)
        .map_err(aether_core::Error::from)?;
    Ok(name.as_deref().map(format_asset_url))
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn clear_icon_preview(
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    preview: State<'_, AssetPreview>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    preview.clear();
    Ok(())
}

/// The content paths a command received, checked once here: the use cases only ever hold
/// [`ContentPath`]s, so a path that is not a plain relative chain of names (or reaches into
/// `.metadata`) is refused before any use case runs.
fn parse_content_paths(content_paths: &[String]) -> Result<Vec<ContentPath>, aether_core::Error> {
    content_paths
        .iter()
        .map(|content_path| ContentPath::parse(content_path))
        .collect::<Result<_, _>>()
        .map_err(|err| aether_core::Error::from(InstanceError::from(err)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn should_parse_content_paths_when_all_are_plain_relative_paths() {
        let parsed = parse_content_paths(&["mods/a.jar".into(), r"config\b.toml".into()]).unwrap();

        assert_eq!(parsed[0].as_str(), "mods/a.jar");
        assert_eq!(parsed[1].as_str(), "config/b.toml");
    }

    #[test]
    fn should_refuse_the_whole_list_when_one_content_path_escapes_the_instance() {
        for hostile in [
            "../x",
            "mods/../../x",
            "/etc/passwd",
            ".metadata/instance.json",
        ] {
            assert!(
                parse_content_paths(&["mods/a.jar".into(), hostile.into()]).is_err(),
                "`{hostile}` must be refused"
            );
        }
    }
}
