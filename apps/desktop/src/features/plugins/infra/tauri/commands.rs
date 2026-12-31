use std::path::{Path, PathBuf};

use aether_core::features::{
    instance::PluginId,
    plugins::{PluginError, PluginsFeature},
};
use tauri::State;

use crate::{
    FrontendResult,
    core::ContainerState,
    features::plugins::{
        CommandAnswerDto, ConfirmedPluginUpdateDto, EditPluginSettingsDto, FolderAccessDto,
        HostAccessDto, PendingCommandApprovalDto, PluginDto, PluginEventDto,
        PluginImportPreviewDto, PluginInstallOutcomeDto, PluginInstallPreviewDto,
        PluginPermissionsPreviewDto, PluginProviderDto, PluginReleaseListingDto, PluginSettingsDto,
        PluginSettingsViewDto, PluginSourceDto, PluginSourceTypeDto, PluginUpdateInfoDto,
        PluginUpdatePreviewDto, SkippedPluginDirDto,
    },
    shared::{
        IdempotencyManager, RequestId, TauriIdempotencyExt,
        commands::{PLUGIN_PLUGIN_NAME, plugin_commands},
        reveal_in_explorer_async,
    },
};

#[must_use]
pub fn init<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new(PLUGIN_PLUGIN_NAME)
        .invoke_handler(plugin_commands!(tauri::generate_handler!))
        .build()
}

#[must_use]
pub fn get_specta_commands<R: tauri::Runtime>() -> tauri_specta::Commands<R> {
    plugin_commands!(tauri_specta::collect_commands!)
}

#[must_use]
pub fn get_specta_events() -> tauri_specta::Events {
    tauri_specta::collect_events![PluginEventDto]
}

/// An id that does not parse names no plugin, hence [`PluginError::NotFound`].
fn parse_id(id: String) -> Result<PluginId, aether_core::Error> {
    PluginId::try_from(id).map_err(|err| {
        PluginError::NotFound {
            plugin_id: err.value,
        }
        .into()
    })
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn import(
    path: PathBuf,
    archive_sha256: String,
    replaces_token: Option<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginInstallOutcomeDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    Ok(container
        .import_plugin_use_case()
        .execute(path, &archive_sha256, replaces_token.as_deref())
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// What a local archive asks for and what importing it would replace. Installs nothing.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn preview_plugin_import(
    path: PathBuf,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginImportPreviewDto> {
    let container = container.0.clone();
    Ok(container
        .preview_plugin_import_use_case()
        .execute(path)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn sync(
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    Ok(container
        .sync_plugins_service()
        .execute()
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list(container: State<'_, ContainerState>) -> FrontendResult<Vec<PluginDto>> {
    let container = container.0.clone();
    Ok(container
        .list_plugins_dto_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(Into::into)
        .collect())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_skipped_dirs(
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<SkippedPluginDirDto>> {
    let container = container.0.clone();
    Ok(container
        .list_skipped_plugin_dirs_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?
        .into_iter()
        .map(Into::into)
        .collect())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get(id: String, container: State<'_, ContainerState>) -> FrontendResult<PluginDto> {
    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .get_plugin_dto_use_case()
        .execute(id)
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

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .remove_plugin_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn enable(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .enable_plugin_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn force_enable(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .force_enable_plugin_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

/// What an installed plugin may do, for the question the user is asked when enabling it was
/// refused with `PERMISSIONS_NOT_CONFIRMED`. Changes nothing.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn preview_plugin_permissions(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginPermissionsPreviewDto> {
    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .preview_plugin_permissions_use_case()
        .execute(&id)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Remembers that the user agreed to what `preview_plugin_permissions` showed: `token` is the
/// one it gave. Does not enable the plugin.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn confirm_plugin_permissions(
    id: String,
    token: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .confirm_plugin_permissions_use_case()
        .execute(&id, &token)
        .await
        .map_err(aether_core::Error::from)?)
}

/// Takes the access `preview_plugin_permissions` showed as new out of the plugin's settings:
/// `token` is the one it gave. Does not enable the plugin.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn decline_new_plugin_access(
    id: String,
    token: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .decline_new_plugin_access_use_case()
        .execute(&id, &token)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn disable(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .disable_plugin_service()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

/// Restarts a running plugin, so that folders changed in its settings take effect. A plugin in
/// the middle of a call refuses with `Busy` and goes on as it was.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn reload(
    id: String,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .reload_plugin_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_settings(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginSettingsViewDto> {
    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .get_plugin_settings_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_readme(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<Option<String>> {
    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .get_plugin_readme_use_case()
        .execute(id)
        .await
        .map_err(aether_core::Error::from)?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn edit_settings(
    id: String,
    edit_settings: EditPluginSettingsDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginSettingsDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .edit_plugin_settings_use_case()
        .execute(id, edit_settings.into())
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Gives the plugin read access to the folder of a file the user named for it, restarting the
/// plugin if it runs. The UI asks the user first: with `dry_run` nothing changes, and the answer
/// says whether there is anything to ask (`needed`) or the plugin can already read the file.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn grant_folder_access(
    id: String,
    file_path: PathBuf,
    dry_run: bool,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<FolderAccessDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .grant_plugin_folder_access_use_case()
        .execute(id, file_path, dry_run)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Lets the plugin reach the host of a URL the user gave it. No restart: the plugin's requests
/// read its hosts on every call. As with folders, the UI asks the user first, and `dry_run`
/// tells it whether there is anything to ask.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn grant_host_access(
    id: String,
    url: String,
    dry_run: bool,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<HostAccessDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .grant_plugin_host_access_use_case()
        .execute(id, url, dry_run)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Lets the plugin reach the host and port of a URL at a non-public address: a server in the
/// user's own network or on this machine. Only after the user confirmed it in the UI, which a
/// plugin cannot do for them; `dry_run` tells the UI whether there is anything to ask. No
/// restart: the plugin's requests read its hosts on every call.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn grant_local_host_access(
    id: String,
    url: String,
    dry_run: bool,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<HostAccessDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .grant_plugin_local_host_access_use_case()
        .execute(id, url, dry_run)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Whether an `allowed_hosts` entry admits far more than one site. The core owns the rule, so
/// the settings form asks it rather than carrying a copy; a pure check, nothing is stored.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
fn is_wide_allowed_host(entry: &str) -> bool {
    aether_core::features::plugins::is_wide_allowed_host(entry)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn open_plugins_folder(
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    let plugins_path = container.location_info().plugins_dir();

    let path_to_open = if tokio::fs::try_exists(&plugins_path).await.unwrap_or(false) {
        // If the folder exists, open it directly
        plugins_path
    } else {
        // If not, try to open the parent directory
        plugins_path
            .parent()
            .map_or_else(|| plugins_path.clone(), Path::to_path_buf)
    };

    Ok(reveal_in_explorer_async(path_to_open, true, None).await?)
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_api_version(container: State<'_, ContainerState>) -> FrontendResult<semver::Version> {
    let container = container.0.clone();
    Ok(container
        .get_plugin_api_version_use_case()
        .execute()
        .await
        .map_err(aether_core::Error::from)?)
}

// ── Provider factory commands ──

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_available_providers(
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<PluginProviderDto>> {
    let container = container.0.clone();
    Ok(container
        .plugin_provider_factory()
        .list_providers()
        .into_iter()
        .map(Into::into)
        .collect())
}

// ── Remote source commands ──

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn get_plugin_source(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<Option<PluginSourceDto>> {
    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .plugin_source_storage()
        .get(&id)
        .await
        .map_err(aether_core::Error::from)?
        .map(Into::into))
}

#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn check_for_updates(
    id: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginUpdateInfoDto> {
    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .check_for_plugin_updates_use_case()
        .execute(&id)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// What release `tag` of an installed plugin asks for, and how that differs from the version
/// installed. The tag is one `check_for_updates` listed.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn preview_plugin_update(
    id: String,
    tag: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginUpdatePreviewDto> {
    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .preview_plugin_update_use_case()
        .execute(&id, &tag)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Installs a release over the plugin, provided it, its source and the installed plugin are what
/// `preview_plugin_update` showed. The source is remembered as confirmed by the user.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn update_plugin(
    id: String,
    update: ConfirmedPluginUpdateDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginInstallOutcomeDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let id = parse_id(id)?;
    let container = container.0.clone();
    Ok(container
        .update_plugin_use_case()
        .execute(&id, &update.into())
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

// ── Generic provider-based commands ──

/// The releases of a plugin that can be installed. Downloads nothing: the archive of a release is
/// read by `preview_plugin_release`.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_plugin_releases(
    source_type: PluginSourceTypeDto,
    identifier: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginReleaseListingDto> {
    let container = container.0.clone();
    Ok(container
        .list_plugin_releases_use_case()
        .execute(source_type.into(), &identifier)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// What the archive of release `tag` asks for and what installing it would replace. The tag is
/// one `list_plugin_releases` gave.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn preview_plugin_release(
    source_type: PluginSourceTypeDto,
    identifier: String,
    tag: String,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginInstallPreviewDto> {
    let container = container.0.clone();
    Ok(container
        .preview_plugin_release_use_case()
        .execute(source_type.into(), &identifier, &tag)
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// Installs the release `preview_plugin_release` showed, or nothing: `identifier`,
/// `repository_id`, `archive_sha256` and `replaces_token` are those it gave.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
#[expect(
    clippy::too_many_arguments,
    reason = "the arguments of the IPC call, and what Tauri injects"
)]
async fn install_plugin_from_provider(
    source_type: PluginSourceTypeDto,
    identifier: String,
    repository_id: String,
    tag_name: String,
    archive_sha256: String,
    replaces_token: Option<String>,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<PluginInstallOutcomeDto> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let container = container.0.clone();
    Ok(container
        .install_plugin_from_provider_use_case()
        .execute(
            source_type.into(),
            &identifier,
            &repository_id,
            &tag_name,
            &archive_sha256,
            replaces_token.as_deref(),
        )
        .await
        .map_err(aether_core::Error::from)?
        .into())
}

/// The commands plugins wait to run, oldest first: the frontend reads them when it starts and
/// after an event, since the event carries no arguments.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn list_pending_command_approvals(
    container: State<'_, ContainerState>,
) -> FrontendResult<Vec<PendingCommandApprovalDto>> {
    Ok(container
        .0
        .command_approver()
        .pending()
        .into_iter()
        .map(Into::into)
        .collect())
}

/// Answers a waiting command. A question that is gone (answered elsewhere, timed out, its plugin
/// stopped) is reported as `COMMAND_APPROVAL_NOT_FOUND`, which the caller may ignore.
#[tauri::command]
#[tracing::instrument(level = "debug", skip_all)]
async fn answer_command_approval(
    approval_id: String,
    answer: CommandAnswerDto,
    request_id: RequestId,
    idempotency: State<'_, IdempotencyManager>,
    container: State<'_, ContainerState>,
) -> FrontendResult<()> {
    let _guard = idempotency.lock_cmd(request_id)?;

    let not_found = || PluginError::CommandApprovalNotFound {
        request_id: approval_id.clone(),
    };
    let id = approval_id
        .parse()
        .map_err(|_| aether_core::Error::from(not_found()))?;
    container
        .0
        .command_approver()
        .answer(id, answer.into())
        .map_err(aether_core::Error::from)?;
    Ok(())
}
