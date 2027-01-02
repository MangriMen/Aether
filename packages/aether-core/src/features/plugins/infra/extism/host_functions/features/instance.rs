use aether_core_plugin_api::v0::{
    ChangeContentsParamsDto, ContentFileDto, InstanceCreatedDto, InstanceDirDto,
    InstanceFileBytesDto, InstanceIdParamsDto, ListContentResultDto, NewInstanceDto,
    ReadInstanceFileParamsDto, WriteInstanceFileParamsDto,
};
use std::{collections::HashMap, path::Path};

use path_slash::PathBufExt;

use crate::{
    core::app::AetherContainer,
    features::instance::{
        ChangeContentState, ChangeContentStateUseCasePort, ContentManagementPort, ContentPath,
        ContentStateAction, GetInstanceUseCasePort, InstanceCrudPort, InstanceError,
        InstanceFileService, InstanceId, InstanceRelativePath, InstanceServicesPort,
        ListContentUseCasePort, NewInstance, PluginId,
        infra::{check_plugin_read_allowed, check_plugin_write_allowed, check_size},
    },
    features::plugins::infra::{
        pack_instances::{is_deploying_packs, record_pack_instance},
        plugin_utils::{MountSet, parse_plugin_path, resolve_plugin_path},
    },
    features::plugins::{PluginError, UserAction, lent_instance_lock},
    features::settings::LocationInfo,
};

use super::super::{super::mappers::to_extism_res, PluginContext, block_on};

// ── Testable business logic ──

pub(crate) async fn handle_instance_get_dir(
    id: &str,
    location_info: &LocationInfo,
    get_instance: &dyn GetInstanceUseCasePort,
) -> crate::Result<String> {
    let id = require_instance(id, get_instance).await?;

    plugin_dir_path(&location_info.instance_dir(&id), location_info)
}

pub(crate) async fn handle_instance_plugin_get_dir(
    plugin_id: &PluginId,
    instance_id: &str,
    location_info: &LocationInfo,
    get_instance: &dyn GetInstanceUseCasePort,
) -> crate::Result<String> {
    let instance_id = require_instance(instance_id, get_instance).await?;

    plugin_dir_path(
        &location_info.instance_plugin_dir(&instance_id, plugin_id),
        location_info,
    )
}

/// `dir`, a directory under the config directory, as the plugin's WASI path spells it.
fn plugin_dir_path(dir: &Path, location_info: &LocationInfo) -> crate::Result<String> {
    let relative_path = dir
        .strip_prefix(location_info.config_dir())
        .map_err(|_| crate::ErrorKind::CoreError("Strip prefix error".to_owned()))?
        .to_path_buf();

    Ok(format!("/{}", relative_path.to_slash_lossy()))
}

/// `for_pack` — the plugin deploys a pack into the instance: it stays `PackInstalling` until the
/// plugin's call is over (`infra::pack_instances`).
pub(crate) async fn handle_instance_create(
    plugin_id: &PluginId,
    dto: NewInstanceDto,
    container: &AetherContainer,
    for_pack: bool,
) -> crate::Result<InstanceId> {
    let create = container.create_instance_use_case();
    let new_instance = new_instance_from_plugin(plugin_id, dto, &container.location_info())?;

    if for_pack {
        create.execute_for_pack(new_instance, None, None).await
    } else {
        create.execute(new_instance, None).await
    }
    .map_err(Into::into)
}

/// The icon of an instance a plugin makes is a file of the plugin's own `/cache`: a host path
/// would have the core copy any file of the user's into the asset store, where the UI reads it.
/// Checked here only: the icon is read later by path, so a link the plugin swaps in meanwhile
/// is followed (see `resolve_plugin_path`).
///
/// The pack of the instance, when it names one, comes from a provider of the plugin itself: the
/// provider id decides which plugin updates the instance and is told of its launches, so one of
/// another plugin's would hand the instance over to that plugin. The capability is the plugin's
/// to choose among its own.
pub(crate) fn new_instance_from_plugin(
    plugin_id: &PluginId,
    dto: NewInstanceDto,
    location_info: &LocationInfo,
) -> crate::Result<NewInstance> {
    let icon_path = dto
        .icon_path
        .as_deref()
        .map(|icon| {
            let icon = parse_plugin_path(plugin_id, icon)?;
            resolve_plugin_path(location_info, plugin_id, &icon, MountSet::CACHE)
        })
        .transpose()?
        .map(|host| host.to_string_lossy().into_owned());

    let mut new_instance = NewInstance::try_from(dto).map_err(InstanceError::from)?;
    if let Some(pack_info) = &new_instance.pack_info
        && pack_info.provider_id.plugin_id != *plugin_id
    {
        return Err(PluginError::ForeignProvider {
            plugin_id: plugin_id.clone(),
            provider_id: pack_info.provider_id.clone(),
        }
        .into());
    }

    new_instance.icon_path = icon_path;
    Ok(new_instance)
}

pub(crate) async fn handle_list_content(
    id: String,
    get_instance: &dyn GetInstanceUseCasePort,
    list_content: &dyn ListContentUseCasePort,
) -> crate::Result<HashMap<String, ContentFileDto>> {
    let id = require_instance(&id, get_instance).await?;

    list_content
        .execute(id)
        .await
        .map_err(Into::into)
        .map(|map| {
            map.into_iter()
                .map(|(key, content)| (key, content.file.into()))
                .collect()
        })
}

/// Enable or disable content of an instance: renames files in it, so the id is checked first.
///
/// Under the instance's lock, which the core may have lent this very call. What is lent is a
/// thread-local, so this runs on the thread of the plugin's call: `block_on` drives it there.
pub(crate) async fn handle_change_contents(
    plugin_id: &PluginId,
    instance_id: String,
    content_paths: Vec<String>,
    action: ContentStateAction,
    get_instance: &dyn GetInstanceUseCasePort,
    change_state: &dyn ChangeContentStateUseCasePort,
) -> crate::Result<()> {
    let instance_id = require_instance(&instance_id, get_instance).await?;
    let content_paths = content_paths
        .iter()
        .map(|content_path| ContentPath::parse(content_path))
        .collect::<Result<Vec<_>, _>>()
        .map_err(InstanceError::from)?;

    let lent_lock = lent_instance_lock(plugin_id, &instance_id);

    change_state
        .execute(ChangeContentState::multiple(instance_id, content_paths, action).under(lent_lock))
        .await
        .map_err(Into::into)
}

/// Refuse an instance the core does not know: otherwise a plugin could name any id and have
/// the file service create a directory under `instances/` the launcher never listed.
///
/// The id is checked by its spelling before the lookup: an id such as `../plugins/<id>` would
/// otherwise reach outside `instances/`, to files the plugin may have planted there. Returns the
/// parsed id.
async fn require_instance(
    instance_id: &str,
    get_instance: &dyn GetInstanceUseCasePort,
) -> crate::Result<InstanceId> {
    let instance_id = InstanceId::try_from(instance_id)?;

    get_instance.execute(instance_id.clone()).await?;

    Ok(instance_id)
}

/// `write_instance_file` over the two ports it needs, so its checks can be tested without a
/// whole `AetherContainer`.
///
/// `max_file_bytes` is the most this plugin's memory holds of a file
/// ([`PluginSandboxLimits::max_instance_file_bytes_within`]): a payload over it is refused as too
/// large rather than left to run the plugin out of memory.
pub(crate) async fn write_instance_file_with(
    plugin_id: &PluginId,
    max_file_bytes: u64,
    params: WriteInstanceFileParamsDto,
    get_instance: &dyn GetInstanceUseCasePort,
    file_service: &dyn InstanceFileService,
) -> crate::Result<()> {
    tracing::debug!(
        target: "plugin",
        "[{plugin_id}]: write_instance_file {}/{} ({} bytes)",
        params.instance_id,
        super::core::sanitize_log_message(&params.relative_path),
        params.bytes.len()
    );

    // `.metadata` is the core's, apart from this plugin's own subdirectory in it.
    let relative_path =
        InstanceRelativePath::parse(&params.relative_path).map_err(InstanceError::from)?;
    check_plugin_write_allowed(plugin_id, &relative_path)?;
    check_size(
        &params.relative_path,
        params.bytes.len() as u64,
        max_file_bytes,
    )?;

    let instance_id = require_instance(&params.instance_id, get_instance).await?;

    file_service
        .write_instance_file(&instance_id, &relative_path, &params.bytes)
        .await
        .map_err(|err| {
            tracing::warn!(target: "plugin", "[{plugin_id}]: write_instance_file failed: {}", super::core::sanitize_log_message(&err.to_string()));
            err.into()
        })
}

/// `read_instance_file` over the two ports it actually needs. See [`write_instance_file_with`].
pub(crate) async fn read_instance_file_with(
    plugin_id: &PluginId,
    max_file_bytes: u64,
    params: ReadInstanceFileParamsDto,
    get_instance: &dyn GetInstanceUseCasePort,
    file_service: &dyn InstanceFileService,
) -> crate::Result<Vec<u8>> {
    tracing::debug!(
        target: "plugin",
        "[{plugin_id}]: read_instance_file {}/{}",
        params.instance_id,
        super::core::sanitize_log_message(&params.relative_path)
    );

    let to_logged_error = |err: InstanceError| {
        tracing::warn!(target: "plugin", "[{plugin_id}]: read_instance_file failed: {}", super::core::sanitize_log_message(&err.to_string()));
        crate::Error::from(err)
    };

    let relative_path =
        InstanceRelativePath::parse(&params.relative_path).map_err(InstanceError::from)?;
    // Before the instance and the disk are looked at: a refusal tells nothing about either.
    check_plugin_read_allowed(plugin_id, &relative_path).map_err(to_logged_error)?;

    let instance_id = require_instance(&params.instance_id, get_instance).await?;

    file_service
        .read_instance_file(&instance_id, &relative_path, max_file_bytes)
        .await
        .map_err(to_logged_error)
}

/// Handle `write_instance_file` — the only way a plugin can put a file into an instance.
///
/// Takes an instance id and a relative path, never a WASI path, so a file has one spelling.
/// The path rules, symlink check and size cap live in the file service the rest of the core
/// writes through too.
pub(crate) async fn handle_write_instance_file(
    context: &PluginContext,
    params: WriteInstanceFileParamsDto,
    container: &AetherContainer,
) -> crate::Result<()> {
    write_instance_file_with(
        &context.id,
        context.limits.max_instance_file_bytes,
        params,
        &*container.get_instance_use_case(),
        &*container.instance_file_service(),
    )
    .await
}

/// Handle `read_instance_file` — read a file back out of an instance.
pub(crate) async fn handle_read_instance_file(
    context: &PluginContext,
    params: ReadInstanceFileParamsDto,
    container: &AetherContainer,
) -> crate::Result<Vec<u8>> {
    read_instance_file_with(
        &context.id,
        context.limits.max_instance_file_bytes,
        params,
        &*container.get_instance_use_case(),
        &*container.instance_file_service(),
    )
    .await
}

// ── Extism host function wrappers ──

plugin_host_fn!(
pub instance_get_dir(user_data: PluginContext; params: Wire<InstanceIdParamsDto>) -> HostReply<InstanceDirDto> {
    let container = PluginContext::snapshot(&user_data)?.upgrade_container()?;

    Ok(to_extism_res::<InstanceDirDto>(
        block_on(handle_instance_get_dir(
            &params.0.instance_id,
            &container.location_info(),
            &*container.get_instance_use_case(),
        ))
        .map(|path| InstanceDirDto { path })
    ))
});

plugin_host_fn!(
pub instance_plugin_get_dir(user_data: PluginContext; params: Wire<InstanceIdParamsDto>) -> HostReply<InstanceDirDto> {
    let context = PluginContext::snapshot(&user_data)?;
    let container = context.upgrade_container()?;

    Ok(to_extism_res::<InstanceDirDto>(
        block_on(handle_instance_plugin_get_dir(
            &context.id,
            &params.0.instance_id,
            &container.location_info(),
            &*container.get_instance_use_case(),
        ))
        .map(|path| InstanceDirDto { path })
    ))
});

plugin_host_fn!(
    pub instance_create(
        user_data: PluginContext;
        new_instance_dto: Wire<NewInstanceDto>
    ) -> HostReply<InstanceCreatedDto> {
        let context = PluginContext::snapshot(&user_data)?;
        let container = context.upgrade_container()?;
        let plugin_id = context.id;

        // Checked and recorded on this thread, the one of the plugin's call: `block_on` drives
        // the creation here too.
        let for_pack = new_instance_dto.0.pack_info.is_some() && is_deploying_packs(&plugin_id);
        let result = block_on(handle_instance_create(&plugin_id, new_instance_dto.0, &container, for_pack));
        if let Ok(instance_id) = &result {
            if for_pack {
                record_pack_instance(&plugin_id, instance_id);
            }
            // The user acts on what their import creates.
            if let Some(action) = UserAction::current() {
                action.add_instance(instance_id.clone());
            }
        }

        Ok(to_extism_res::<InstanceCreatedDto>(result.map(|id| InstanceCreatedDto {
            instance_id: String::from(id),
        })))
    }
);

plugin_host_fn!(
pub list_content(user_data: PluginContext; params: Wire<InstanceIdParamsDto>) -> HostReply<ListContentResultDto> {
    let container = PluginContext::snapshot(&user_data)?.upgrade_container()?;

    Ok(to_extism_res::<ListContentResultDto>(
        block_on(handle_list_content(
            params.0.instance_id,
            &*container.get_instance_use_case(),
            &*container.list_content_use_case(),
        ))
        .map(|files| ListContentResultDto { files })
    ))
});

plugin_host_fn!(
pub enable_contents(user_data: PluginContext; params: Wire<ChangeContentsParamsDto>) -> HostReply<()> {
    let context = PluginContext::snapshot(&user_data)?;
    let container = context.upgrade_container()?;

    Ok(to_extism_res::<()>(
        block_on(handle_change_contents(
            &context.id,
            params.0.instance_id,
            params.0.paths,
            ContentStateAction::Enable,
            &*container.get_instance_use_case(),
            &*container.change_content_state_use_case(),
        ))
    ))
});

plugin_host_fn!(
pub disable_contents(user_data: PluginContext; params: Wire<ChangeContentsParamsDto>) -> HostReply<()> {
    let context = PluginContext::snapshot(&user_data)?;
    let container = context.upgrade_container()?;

    Ok(to_extism_res::<()>(
        block_on(handle_change_contents(
            &context.id,
            params.0.instance_id,
            params.0.paths,
            ContentStateAction::Disable,
            &*container.get_instance_use_case(),
            &*container.change_content_state_use_case(),
        ))
    ))
});

plugin_host_fn!(
pub write_instance_file(user_data: PluginContext; params: Wire<WriteInstanceFileParamsDto>) -> HostReply<()> {
    let context = PluginContext::snapshot(&user_data)?;
    let container = context.upgrade_container()?;

    Ok(to_extism_res::<()>(
        block_on(handle_write_instance_file(&context, params.0, &container))
    ))
});

plugin_host_fn!(
pub read_instance_file(user_data: PluginContext; params: Wire<ReadInstanceFileParamsDto>) -> HostReply<InstanceFileBytesDto> {
    let context = PluginContext::snapshot(&user_data)?;
    let container = context.upgrade_container()?;

    Ok(to_extism_res::<InstanceFileBytesDto>(
        block_on(handle_read_instance_file(&context, params.0, &container)).map(InstanceFileBytesDto)
    ))
});

#[cfg(test)]
mod tests {
    use crate::features::minecraft::GameVersion;
    use std::{
        sync::{
            Arc,
            atomic::{AtomicBool, Ordering},
        },
        time::Duration,
    };

    use aether_core_plugin_api::v0::{HostError, ModLoaderDto};
    use async_trait::async_trait;
    use dashmap::DashMap;
    use tempfile::TempDir;

    use crate::features::events::test_support::NoOpEmitter;
    use crate::features::instance::{
        ChangeContentStateUseCase, ContentFileView, Instance, InstanceBuilder, InstanceError,
        InstanceLocks, Updater,
        infra::{FsContentFileService, FsInstanceFileService},
    };
    use crate::features::minecraft::ModLoader;
    use crate::features::plugins::test_support::{calling_plugin, updater_of};
    use crate::features::settings::LocationInfo;
    use crate::test_support::{link_dir, link_file};

    use super::*;
    use crate::features::instance::InstanceName;

    const PLUGIN_ID: &str = "test-plugin";

    fn plugin_id() -> PluginId {
        PluginId::from_static(PLUGIN_ID)
    }

    const INSTANCE_ID: &str = "inst-1";
    const MAX_FILE_BYTES: u64 = 64 * 1024 * 1024;

    /// Stands in for `GetInstanceUseCase`: knows about exactly one instance.
    struct OneInstance;

    #[async_trait]
    impl GetInstanceUseCasePort for OneInstance {
        async fn execute(&self, instance_id: InstanceId) -> Result<Instance, InstanceError> {
            if instance_id.as_str() == INSTANCE_ID {
                Ok(InstanceBuilder::new(
                    InstanceId::try_from(INSTANCE_ID).unwrap(),
                    InstanceName::parse("Test").unwrap(),
                    GameVersion::from_static("1.20.1"),
                    ModLoader::Vanilla,
                )
                .build())
            } else {
                Err(InstanceError::NotFound {
                    instance_id: instance_id.into(),
                })
            }
        }
    }

    /// The real file service over a temp directory, with the instance directory already made —
    /// the same arrangement the host function sees in production.
    async fn setup() -> (TempDir, Arc<LocationInfo>, FsInstanceFileService) {
        let temp_dir = TempDir::new().expect("Failed to create temp dir");
        let location_info = Arc::new(LocationInfo::new(
            temp_dir.path().join("settings"),
            temp_dir.path().to_path_buf(),
        ));
        let service = FsInstanceFileService::new(
            location_info.clone(),
            crate::shared::limits::PluginSandboxLimits::default().max_instance_file_bytes,
        );
        service
            .create_instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
            .await
            .expect("create_instance_dir should succeed");
        (temp_dir, location_info, service)
    }

    fn write_params(
        instance_id: &str,
        relative_path: &str,
        bytes: &[u8],
    ) -> WriteInstanceFileParamsDto {
        WriteInstanceFileParamsDto {
            instance_id: instance_id.to_owned(),
            relative_path: relative_path.to_owned(),
            bytes: bytes.to_vec(),
        }
    }

    fn read_params(instance_id: &str, relative_path: &str) -> ReadInstanceFileParamsDto {
        ReadInstanceFileParamsDto {
            instance_id: instance_id.to_owned(),
            relative_path: relative_path.to_owned(),
        }
    }

    #[tokio::test]
    async fn should_write_the_file_inside_the_instance_directory_when_the_id_is_known() {
        let (_temp_dir, location_info, service) = setup().await;

        write_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            write_params(INSTANCE_ID, "mods/example.jar", b"jar bytes"),
            &OneInstance,
            &service,
        )
        .await
        .expect("write_instance_file should succeed");

        let written = location_info
            .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
            .join("mods")
            .join("example.jar");
        assert!(
            written.exists(),
            "the file must appear inside the instance directory"
        );
        assert_eq!(tokio::fs::read(&written).await.unwrap(), b"jar bytes");
    }

    #[tokio::test]
    async fn should_read_back_what_was_written_when_the_file_exists() {
        let (_temp_dir, _location_info, service) = setup().await;

        write_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            write_params(INSTANCE_ID, "mods/a.jar", b"jar bytes"),
            &OneInstance,
            &service,
        )
        .await
        .unwrap();

        let bytes = read_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            read_params(INSTANCE_ID, "mods/a.jar"),
            &OneInstance,
            &service,
        )
        .await
        .expect("read_instance_file should succeed");

        assert_eq!(bytes, b"jar bytes");
    }

    #[tokio::test]
    async fn should_refuse_a_write_when_the_instance_id_is_unknown() {
        let (temp_dir, _location_info, service) = setup().await;

        let err = write_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            write_params("no-such-instance", "pack.toml", b"pwned"),
            &OneInstance,
            &service,
        )
        .await
        .expect_err("an unknown instance id must be refused");
        assert!(err.to_string().contains("not found"), "{err}");

        assert!(
            !temp_dir
                .path()
                .join("instances")
                .join("no-such-instance")
                .exists(),
            "a refused write must not have created the directory"
        );
    }

    #[tokio::test]
    async fn should_refuse_a_write_over_the_memory_of_the_plugin_when_it_is_under_the_sandbox_cap()
    {
        let (_temp_dir, location_info, service) = setup().await;

        let err = write_instance_file_with(
            &plugin_id(),
            4,
            write_params(INSTANCE_ID, "big.bin", b"12345"),
            &OneInstance,
            &service,
        )
        .await
        .expect_err("a payload over the plugin's cap must be refused");

        assert!(
            matches!(
                err.raw.as_ref(),
                crate::ErrorKind::InstanceError(InstanceError::FileTooLarge {
                    size: 5,
                    limit: 4,
                    ..
                })
            ),
            "{err}"
        );
        assert!(
            !location_info
                .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
                .join("big.bin")
                .exists()
        );
    }

    #[tokio::test]
    async fn should_refuse_a_read_over_the_memory_of_the_plugin_when_it_is_under_the_sandbox_cap() {
        let (_temp_dir, _location_info, service) = setup().await;
        write_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            write_params(INSTANCE_ID, "mods/big.jar", b"12345"),
            &OneInstance,
            &service,
        )
        .await
        .unwrap();

        let err = read_instance_file_with(
            &plugin_id(),
            4,
            read_params(INSTANCE_ID, "mods/big.jar"),
            &OneInstance,
            &service,
        )
        .await
        .expect_err("a file over the plugin's cap must not be handed to it");

        assert!(
            matches!(
                err.raw.as_ref(),
                crate::ErrorKind::InstanceError(InstanceError::FileTooLarge {
                    size: 5,
                    limit: 4,
                    ..
                })
            ),
            "{err}"
        );
    }

    #[tokio::test]
    async fn should_refuse_a_write_when_the_path_traverses_out_of_the_instance() {
        let (temp_dir, _location_info, service) = setup().await;

        for path in ["../escaped.txt", "mods/../../escaped.txt"] {
            write_instance_file_with(
                &plugin_id(),
                MAX_FILE_BYTES,
                write_params(INSTANCE_ID, path, b"pwned"),
                &OneInstance,
                &service,
            )
            .await
            .expect_err("a traversal path must be refused");
        }

        assert!(
            !temp_dir
                .path()
                .join("instances")
                .join("escaped.txt")
                .exists(),
            "nothing may be written outside the instance"
        );
    }

    #[tokio::test]
    async fn should_refuse_a_wasi_path_when_writing_instead_of_resolving_it() {
        let (temp_dir, _location_info, service) = setup().await;

        // These host functions take an id plus a relative path, so the WASI spellings a plugin
        // uses elsewhere must not work here.
        for path in [
            "/instances/inst-1/pack.toml",
            "/mnt/d/instances/inst-1/pack.toml",
        ] {
            write_instance_file_with(
                &plugin_id(),
                MAX_FILE_BYTES,
                write_params(INSTANCE_ID, path, b"pwned"),
                &OneInstance,
                &service,
            )
            .await
            .expect_err("a WASI path must be refused");
        }

        let instance_dir = temp_dir.path().join("instances").join(INSTANCE_ID);
        assert!(
            !instance_dir.join("pack.toml").exists()
                && !instance_dir.join("instances").exists()
                && !instance_dir.join("mnt").exists(),
            "a refused WASI-path write must not create the file"
        );
    }

    #[tokio::test]
    async fn should_refuse_a_read_when_the_instance_id_is_unknown() {
        let (_temp_dir, _location_info, service) = setup().await;

        let err = read_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            read_params("no-such-instance", "mods/a.jar"),
            &OneInstance,
            &service,
        )
        .await
        .expect_err("an unknown instance id must be refused");
        assert!(err.to_string().contains("not found"), "{err}");
    }

    #[tokio::test]
    async fn should_refuse_a_plugin_write_when_the_path_is_in_instance_metadata() {
        let (_temp_dir, location_info, service) = setup().await;

        // The core's own metadata file: rewriting it would let a plugin restate the install
        // stage or the loader of an instance.
        let metadata_file =
            location_info.instance_metadata_file(&InstanceId::try_from(INSTANCE_ID).unwrap());
        tokio::fs::create_dir_all(metadata_file.parent().unwrap())
            .await
            .unwrap();
        tokio::fs::write(&metadata_file, b"real metadata")
            .await
            .unwrap();

        write_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            write_params(INSTANCE_ID, ".metadata/instance.json", b"pwned"),
            &OneInstance,
            &service,
        )
        .await
        .expect_err("a plugin must not write into `.metadata`");

        assert_eq!(
            tokio::fs::read(&metadata_file).await.unwrap(),
            b"real metadata",
            "the refused write must not have touched the file"
        );
    }

    #[tokio::test]
    async fn should_allow_a_plugin_write_when_the_path_is_in_its_own_metadata_subdirectory() {
        let (_temp_dir, location_info, service) = setup().await;

        // Where the core itself puts a plugin's per-instance state, and where packwiz keeps
        // `packwiz.toml`.
        let relative_path = format!(".metadata/plugins/{PLUGIN_ID}/packwiz.toml");

        write_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            write_params(INSTANCE_ID, &relative_path, b"pack_path = \"x\""),
            &OneInstance,
            &service,
        )
        .await
        .expect("a plugin owns its own subdirectory of `.metadata`");

        let written = location_info
            .instance_plugin_dir(&InstanceId::try_from(INSTANCE_ID).unwrap(), &plugin_id())
            .join("packwiz.toml");
        assert!(
            written.exists(),
            "the file must land in the plugin's own directory"
        );
    }

    #[tokio::test]
    async fn should_refuse_a_plugin_write_when_the_path_is_in_another_plugins_directory() {
        let (_temp_dir, location_info, service) = setup().await;

        write_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            write_params(
                INSTANCE_ID,
                ".metadata/plugins/other-plugin/settings.toml",
                b"pwned",
            ),
            &OneInstance,
            &service,
        )
        .await
        .expect_err("one plugin must not write into another's directory");

        let other = location_info
            .instance_plugin_dir(
                &InstanceId::try_from(INSTANCE_ID).unwrap(),
                &PluginId::from_static("other-plugin"),
            )
            .join("settings.toml");
        assert!(
            !other.exists(),
            "the refused write must not land in the other plugin's directory"
        );
    }

    /// What the plugin is answered when it reads `relative_path` of the known instance.
    async fn read_answer(
        service: &FsInstanceFileService,
        relative_path: &str,
    ) -> Result<Vec<u8>, HostError> {
        read_answer_in(INSTANCE_ID, service, relative_path).await
    }

    async fn read_answer_in(
        instance_id: &str,
        service: &FsInstanceFileService,
        relative_path: &str,
    ) -> Result<Vec<u8>, HostError> {
        read_instance_file_with(
            &plugin_id(),
            MAX_FILE_BYTES,
            read_params(instance_id, relative_path),
            &OneInstance,
            service,
        )
        .await
        .map_err(|err| HostError::from(err.raw.as_ref()))
    }

    #[tokio::test]
    async fn should_answer_a_forbidden_read_the_same_when_the_file_exists_and_when_it_does_not() {
        let (_temp_dir, location_info, service) = setup().await;
        let instance_dir = location_info.instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap());

        for path in ["logs/latest.log", ".metadata/instance.json"] {
            let missing = read_answer(&service, path).await.expect_err(path);

            let file = instance_dir.join(path);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(&file, b"secret").unwrap();
            let present = read_answer(&service, path).await.expect_err(path);

            assert!(
                matches!(missing, HostError::AccessDenied { .. }),
                "{path}: {missing:?}"
            );
            assert_eq!(missing, present);
        }
    }

    #[tokio::test]
    async fn should_deny_a_forbidden_read_by_its_path_when_the_instance_is_unknown() {
        let (_temp_dir, _location_info, service) = setup().await;

        let err = read_answer_in("no-such-instance", &service, "logs/latest.log")
            .await
            .expect_err("the path is refused before the instance is looked up");

        assert!(matches!(err, HostError::AccessDenied { .. }), "{err:?}");
    }

    #[tokio::test]
    async fn should_tell_not_found_when_an_allowed_file_does_not_exist() {
        let (_temp_dir, _location_info, service) = setup().await;

        for path in [
            "mods/a.jar",
            "test-plugin.json",
            ".metadata/plugins/test-plugin/settings.toml",
        ] {
            let err = read_answer(&service, path).await.expect_err(path);
            assert!(matches!(err, HostError::NotFound { .. }), "{path}: {err:?}");
        }
    }

    /// An allowed path that leads to a log or out of the instance is refused, and the answer
    /// names no path of the host.
    #[tokio::test]
    async fn should_deny_a_read_without_the_host_path_when_a_link_is_on_the_path() {
        let (temp_dir, location_info, service) = setup().await;
        let instance_dir = location_info.instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap());
        let logs = instance_dir.join("logs");
        let outside = temp_dir.path().join("outside");
        for dir in [&logs, &outside] {
            std::fs::create_dir_all(dir).unwrap();
            std::fs::write(dir.join("latest.log"), b"secret").unwrap();
        }
        std::fs::create_dir_all(instance_dir.join("shaderpacks")).unwrap();
        std::fs::create_dir_all(instance_dir.join(".metadata").join("plugins")).unwrap();
        // Relative: an absolute target is refused even where links are followed.
        link_dir(Path::new("logs"), &instance_dir.join("mods"));
        link_file(
            &Path::new("logs").join("latest.log"),
            &instance_dir.join(format!("{PLUGIN_ID}.json")),
        );
        link_dir(&outside, &instance_dir.join("resourcepacks"));
        link_dir(
            &logs,
            &instance_dir
                .join(".metadata")
                .join("plugins")
                .join(PLUGIN_ID),
        );
        link_file(
            &logs.join("latest.log"),
            &instance_dir.join("shaderpacks").join("in.zip"),
        );
        link_file(
            &outside.join("latest.log"),
            &instance_dir.join("shaderpacks").join("out.zip"),
        );

        for path in [
            "mods/latest.log",
            "test-plugin.json",
            "resourcepacks/latest.log",
            ".metadata/plugins/test-plugin/latest.log",
            "shaderpacks/in.zip",
            "shaderpacks/out.zip",
        ] {
            let err = read_answer(&service, path).await.expect_err(path);

            let HostError::AccessDenied { message } = &err else {
                panic!("{path}: {err:?}");
            };
            let host_dir = temp_dir.path().file_name().unwrap().to_string_lossy();
            assert!(!message.contains(&*host_dir), "{path}: {message}");
        }
    }

    /// The user may keep an instance on another disk: its own directory is trusted.
    #[tokio::test]
    async fn should_read_the_file_when_the_instance_directory_itself_is_a_link() {
        let (temp_dir, location_info, service) = setup().await;
        let instance_dir = location_info.instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap());
        let moved = temp_dir.path().join("moved");
        std::fs::create_dir_all(moved.join("mods")).unwrap();
        std::fs::write(moved.join("mods").join("a.jar"), b"jar bytes").unwrap();
        std::fs::remove_dir(&instance_dir).unwrap();
        link_dir(&moved, &instance_dir);

        let bytes = read_answer(&service, "mods/a.jar").await;

        assert_eq!(bytes.unwrap(), b"jar bytes");
    }

    /// Stands in for a storage that would find an instance under any id, as one planted outside
    /// `instances/` would be found: only the id check stands between it and the call.
    struct AnyInstance;

    #[async_trait]
    impl GetInstanceUseCasePort for AnyInstance {
        async fn execute(&self, _instance_id: InstanceId) -> Result<Instance, InstanceError> {
            Ok(InstanceBuilder::new(
                InstanceId::generate(),
                InstanceName::parse("Test").unwrap(),
                GameVersion::from_static("1.20.1"),
                ModLoader::Vanilla,
            )
            .build())
        }
    }

    #[derive(Default)]
    struct RecordingContent {
        called: AtomicBool,
    }

    #[async_trait]
    impl ListContentUseCasePort for RecordingContent {
        async fn execute(
            &self,
            _instance_id: InstanceId,
        ) -> Result<DashMap<String, ContentFileView>, InstanceError> {
            self.called.store(true, Ordering::SeqCst);
            Ok(DashMap::new())
        }
    }

    #[async_trait]
    impl ChangeContentStateUseCasePort for RecordingContent {
        async fn execute(&self, _input: ChangeContentState) -> Result<(), InstanceError> {
            self.called.store(true, Ordering::SeqCst);
            Ok(())
        }
    }

    /// `../plugins/x` and an absolute path both lead out of `instances/`.
    fn escaping_ids(temp_dir: &TempDir) -> Vec<String> {
        vec![
            "../plugins/x".to_owned(),
            "..\\plugins\\x".to_owned(),
            temp_dir
                .path()
                .join("plugins")
                .join("x")
                .to_string_lossy()
                .into_owned(),
        ]
    }

    #[tokio::test]
    async fn should_refuse_to_change_contents_when_the_instance_id_leaves_instances() {
        let (temp_dir, _location_info, _service) = setup().await;

        for id in escaping_ids(&temp_dir) {
            for action in [ContentStateAction::Enable, ContentStateAction::Disable] {
                let change = RecordingContent::default();
                handle_change_contents(
                    &plugin_id(),
                    id.clone(),
                    vec!["verification.json".to_owned()],
                    action,
                    &AnyInstance,
                    &change,
                )
                .await
                .expect_err("an id outside `instances/` must be refused");
                assert!(!change.called.load(Ordering::SeqCst), "{id}");
            }
        }
    }

    #[tokio::test]
    async fn should_refuse_the_whole_list_when_a_content_path_leaves_the_instance() {
        for hostile in ["../x", "mods/../../x", ".metadata/instance.json"] {
            let change = RecordingContent::default();

            let err = handle_change_contents(
                &plugin_id(),
                INSTANCE_ID.to_owned(),
                vec!["mods/a.jar".to_owned(), hostile.to_owned()],
                ContentStateAction::Disable,
                &OneInstance,
                &change,
            )
            .await
            .expect_err(hostile);

            assert!(
                matches!(
                    err.raw.as_ref(),
                    crate::ErrorKind::InstanceError(InstanceError::InvalidRelativePath { .. })
                ),
                "{hostile}: {err:?}"
            );
            assert!(!change.called.load(Ordering::SeqCst), "{hostile}");
        }
    }

    #[tokio::test]
    async fn should_refuse_to_change_contents_when_the_instance_is_unknown() {
        let change = RecordingContent::default();

        handle_change_contents(
            &plugin_id(),
            "no-such-instance".to_owned(),
            vec!["mods/a.jar".to_owned()],
            ContentStateAction::Disable,
            &OneInstance,
            &change,
        )
        .await
        .expect_err("an unknown instance must be refused");
        assert!(!change.called.load(Ordering::SeqCst));
    }

    #[tokio::test]
    async fn should_change_contents_when_the_instance_is_known() {
        let change = RecordingContent::default();

        handle_change_contents(
            &plugin_id(),
            INSTANCE_ID.to_owned(),
            vec!["mods/a.jar".to_owned()],
            ContentStateAction::Disable,
            &OneInstance,
            &change,
        )
        .await
        .expect("a known instance is accepted");
        assert!(change.called.load(Ordering::SeqCst));
    }

    /// The updater of a pack with a disabled file, as packwiz does it: enabled for the update,
    /// disabled again after it. The same change asked for by another plugin meanwhile is refused.
    #[tokio::test]
    async fn should_change_contents_under_the_lock_of_the_update_when_the_updater_asks() {
        let (_temp_dir, location_info, _service) = setup().await;
        let instance_id = InstanceId::try_from(INSTANCE_ID).unwrap();
        let mods = location_info.instance_dir(&instance_id).join("mods");
        tokio::fs::create_dir_all(&mods).await.unwrap();
        tokio::fs::write(mods.join("a.jar.disabled"), b"data")
            .await
            .unwrap();

        let locks = Arc::new(InstanceLocks::new());
        let use_case = ChangeContentStateUseCase::new(
            Arc::new(NoOpEmitter),
            Arc::new(FsContentFileService::new(location_info)),
            locks.clone(),
        )
        .with_lock_wait(Duration::from_millis(20));
        let (sender, steps) = std::sync::mpsc::channel();
        let plugin = calling_plugin(&plugin_id(), {
            let mods = mods.clone();
            move || {
                let change = |plugin_id: &PluginId, action| {
                    let result = block_on(handle_change_contents(
                        plugin_id,
                        INSTANCE_ID.to_owned(),
                        vec!["mods/a.jar".to_owned()],
                        action,
                        &OneInstance,
                        &use_case,
                    ));
                    (result.is_ok(), mods.join("a.jar").exists())
                };
                let other = PluginId::from_static("other");
                sender
                    .send([
                        change(&other, ContentStateAction::Enable),
                        change(&plugin_id(), ContentStateAction::Enable),
                        change(&plugin_id(), ContentStateAction::Disable),
                    ])
                    .unwrap();
            }
        });

        let lock = locks.lock(&instance_id).await;
        updater_of(plugin).update(&lock).await.unwrap();

        assert_eq!(
            steps.recv().unwrap(),
            [(false, false), (true, true), (true, false)]
        );
        assert!(mods.join("a.jar.disabled").exists());
        drop(lock);
        assert!(locks.try_lock(&instance_id).is_ok());
    }

    #[tokio::test]
    async fn should_refuse_to_list_content_when_the_instance_id_leaves_instances() {
        let (temp_dir, _location_info, _service) = setup().await;

        for id in escaping_ids(&temp_dir) {
            let list = RecordingContent::default();
            handle_list_content(id.clone(), &AnyInstance, &list)
                .await
                .expect_err("an id outside `instances/` must be refused");
            assert!(!list.called.load(Ordering::SeqCst), "{id}");
        }

        let list = RecordingContent::default();
        handle_list_content("no-such-instance".to_owned(), &OneInstance, &list)
            .await
            .expect_err("an unknown instance must be refused");
        assert!(!list.called.load(Ordering::SeqCst));
    }

    #[tokio::test]
    async fn should_refuse_the_plugin_dir_when_the_instance_id_is_not_a_known_instance() {
        let (temp_dir, location_info, _service) = setup().await;

        for id in escaping_ids(&temp_dir) {
            handle_instance_plugin_get_dir(&plugin_id(), &id, &location_info, &AnyInstance)
                .await
                .expect_err("an id outside `instances/` must be refused");
        }

        handle_instance_plugin_get_dir(
            &plugin_id(),
            "no-such-instance",
            &location_info,
            &OneInstance,
        )
        .await
        .expect_err("an unknown instance must be refused");

        let dir =
            handle_instance_plugin_get_dir(&plugin_id(), INSTANCE_ID, &location_info, &OneInstance)
                .await
                .expect("a known instance is accepted");
        assert_eq!(
            dir,
            format!("/instances/{INSTANCE_ID}/.metadata/plugins/{PLUGIN_ID}")
        );
    }

    #[tokio::test]
    async fn should_refuse_the_instance_dir_when_the_instance_id_leaves_instances() {
        let (temp_dir, location_info, _service) = setup().await;

        for id in escaping_ids(&temp_dir) {
            handle_instance_get_dir(&id, &location_info, &AnyInstance)
                .await
                .expect_err("an id outside `instances/` must be refused");
        }

        handle_instance_get_dir("no-such-instance", &location_info, &OneInstance)
            .await
            .expect_err("an unknown instance must be refused");

        assert_eq!(
            handle_instance_get_dir(INSTANCE_ID, &location_info, &OneInstance)
                .await
                .unwrap(),
            format!("/instances/{INSTANCE_ID}")
        );
    }

    fn dto_with_icon(icon_path: Option<&str>) -> NewInstanceDto {
        NewInstanceDto {
            name: "Pack".to_owned(),
            game_version: "1.21".to_owned(),
            mod_loader: ModLoaderDto::Vanilla,
            loader_version: None,
            icon_path: icon_path.map(str::to_owned),
            skip_install_instance: None,
            pack_info: None,
        }
    }

    #[tokio::test]
    async fn should_translate_the_icon_to_a_host_path_when_it_is_in_the_plugin_cache() {
        let (_temp_dir, location_info, _service) = setup().await;
        let cache = location_info.plugin_cache_dir(&plugin_id());
        std::fs::create_dir_all(&cache).unwrap();
        std::fs::write(cache.join("icon.png"), b"png").unwrap();

        let new_instance = new_instance_from_plugin(
            &plugin_id(),
            dto_with_icon(Some("/cache/icon.png")),
            &location_info,
        )
        .expect("an icon in the plugin cache is accepted");

        let icon = new_instance.icon_path.expect("the icon is kept");
        assert!(
            std::path::Path::new(&icon).ends_with("icon.png")
                && std::path::Path::new(&icon).is_absolute(),
            "{icon}"
        );
    }

    #[tokio::test]
    async fn should_refuse_the_icon_when_it_is_a_host_path() {
        let (temp_dir, location_info, _service) = setup().await;
        let secret = temp_dir.path().join("secret.png");
        std::fs::write(&secret, b"png").unwrap();

        for icon in [
            secret.to_string_lossy().into_owned(),
            "/cache/../../secret.png".to_owned(),
        ] {
            new_instance_from_plugin(&plugin_id(), dto_with_icon(Some(&icon)), &location_info)
                .expect_err("an icon outside the plugin cache must be refused");
        }
    }

    #[tokio::test]
    async fn should_refuse_the_icon_when_its_path_is_not_plain_names() {
        let (_temp_dir, location_info, _service) = setup().await;
        let cache = location_info.plugin_cache_dir(&plugin_id());
        std::fs::create_dir_all(&cache).unwrap();
        std::fs::write(cache.join("icon.png"), b"png").unwrap();

        // The file is there; only the spelling is refused.
        for icon in [
            "/cache/./icon.png",
            "/cache//icon.png",
            r"/cache\icon.png",
            "/cache/icon.png/",
        ] {
            let err =
                new_instance_from_plugin(&plugin_id(), dto_with_icon(Some(icon)), &location_info)
                    .expect_err(icon);

            assert!(
                matches!(
                    err.raw.as_ref(),
                    crate::ErrorKind::PluginError(
                        crate::features::plugins::PluginError::AccessViolation { .. }
                    )
                ),
                "{icon}: {err:?}"
            );
        }
    }

    fn dto_with_pack_of(provider_plugin_id: &str, capability_id: &str) -> NewInstanceDto {
        NewInstanceDto {
            pack_info: Some(aether_core_plugin_api::v0::PackInfoDto {
                provider_id: aether_core_plugin_api::v0::ProviderIdDto {
                    plugin_id: provider_plugin_id.to_owned(),
                    capability_id: capability_id.to_owned(),
                },
                modpack_id: "pack".to_owned(),
                version_id: "1.0.0".to_owned(),
            }),
            ..dto_with_icon(None)
        }
    }

    /// The provider id picks the plugin that updates the instance and hears of its launches: one
    /// of another plugin's, or of the launcher's own providers, would hand the instance to it.
    #[tokio::test]
    async fn should_refuse_a_pack_as_access_denied_when_its_provider_is_another_plugins() {
        let (_temp_dir, location_info, _service) = setup().await;

        for (other_plugin, capability) in [("other-plugin", "packwiz"), ("aether", "modrinth")] {
            let err = new_instance_from_plugin(
                &plugin_id(),
                dto_with_pack_of(other_plugin, capability),
                &location_info,
            )
            .expect_err(other_plugin);

            assert!(
                matches!(
                    err.raw.as_ref(),
                    crate::ErrorKind::PluginError(PluginError::ForeignProvider {
                        plugin_id,
                        provider_id,
                    }) if plugin_id.as_str() == PLUGIN_ID
                        && provider_id.to_string() == format!("{other_plugin}#{capability}")
                ),
                "{other_plugin}: {err:?}"
            );
            assert!(
                matches!(
                    aether_core_plugin_api::v0::HostError::from(err.raw.as_ref()),
                    aether_core_plugin_api::v0::HostError::AccessDenied { .. }
                ),
                "{other_plugin}: {err:?}"
            );
        }
    }

    #[tokio::test]
    async fn should_keep_the_pack_when_its_provider_is_the_plugins_own() {
        let (_temp_dir, location_info, _service) = setup().await;

        let new_instance = new_instance_from_plugin(
            &plugin_id(),
            dto_with_pack_of(PLUGIN_ID, "packwiz"),
            &location_info,
        )
        .expect("a provider of the plugin's own is accepted");

        let pack_info = new_instance.pack_info.expect("the pack is kept");
        assert_eq!(
            pack_info.provider_id.to_string(),
            format!("{PLUGIN_ID}#packwiz")
        );
        assert_eq!(pack_info.modpack_id.as_str(), "pack");
    }

    #[tokio::test]
    async fn should_keep_no_icon_when_the_plugin_names_none() {
        let (_temp_dir, location_info, _service) = setup().await;

        let new_instance =
            new_instance_from_plugin(&plugin_id(), dto_with_icon(None), &location_info).unwrap();

        assert_eq!(new_instance.icon_path, None);
    }
}
