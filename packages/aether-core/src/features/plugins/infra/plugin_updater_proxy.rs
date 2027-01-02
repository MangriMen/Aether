use crate::features::plugins::infra::extism::{Wire, read_pack_report};
use aether_core_plugin_api::v0::{ListOptionalFilesParamsDto, UpdateInstanceParamsDto};
use async_trait::async_trait;

use crate::features::{
    instance::{
        InstanceError, InstanceGame, InstanceId, InstanceLockGuard, OptionalFilesChoice,
        OptionalPackFiles, PackReport, Updater, UpdaterCapabilityMetadata, UpdaterFailure,
    },
    plugins::{
        PluginCallError, PluginError, PluginHandle, PluginUpdaterCapability, lending_instance_lock,
    },
};

use crate::features::plugins::infra::extism::models::PluginInstanceExt;
use crate::features::plugins::infra::optional_pack_files::list_optional_files;
use crate::features::plugins::infra::refusal::refusal;

pub struct PluginUpdaterProxy {
    instance: PluginHandle,
    capability: PluginUpdaterCapability,
}

impl PluginUpdaterProxy {
    pub fn new(instance: PluginHandle, capability: PluginUpdaterCapability) -> Self {
        Self {
            instance,
            capability,
        }
    }
}

#[async_trait]
impl Updater for PluginUpdaterProxy {
    fn metadata(&self) -> &UpdaterCapabilityMetadata {
        &self.capability
    }

    async fn list_optional_files(
        &self,
        instance_id: &InstanceId,
    ) -> Result<OptionalPackFiles, InstanceError> {
        list_optional_files(
            &self.instance,
            self.capability.list_optional_files.as_deref(),
            ListOptionalFilesParamsDto::Instance {
                instance_id: instance_id.to_string(),
            },
        )
        .await
    }

    async fn update(
        &self,
        lock: &InstanceLockGuard,
        game: InstanceGame,
        optional_files: Option<OptionalFilesChoice>,
    ) -> Result<PackReport, UpdaterFailure> {
        let plugin_id = self.instance.id();
        let failed = |source: PluginError| InstanceError::UpdateFailed {
            modpack_id: self.capability.id.to_string(),
            source: Box::new(source),
        };
        let call_failed = |error: PluginCallError| {
            failed(PluginError::FunctionCallFailed {
                function_name: self.capability.handler.clone(),
                plugin_id: plugin_id.clone(),
                error,
            })
        };

        let handler = self.capability.handler.clone();
        let params = UpdateInstanceParamsDto {
            instance_id: lock.instance_id().as_str().to_owned(),
            game: game.into(),
            optional_files,
        };
        let called = plugin_id.clone();
        let lock = lock.share();

        let result = self
            .instance
            .run(&self.capability.handler, move |plugin| {
                plugin.supports(&handler).then(|| {
                    lending_instance_lock(&called, lock, || {
                        plugin.call::<_, Vec<u8>>(&handler, Wire(params))
                    })
                })
            })
            .await
            .and_then(Option::transpose);

        match result {
            // The plugin did update the files: which game they are for is not known now.
            Ok(Some(answer)) => read_pack_report(&answer).map_err(|err| {
                tracing::error!("Could not read the answer of updater '{plugin_id}': {err}");
                UpdaterFailure {
                    error: call_failed(PluginCallError::Codec(err.to_string())),
                    files_changed: true,
                }
            }),
            Err(PluginError::Stopped { plugin_id }) => Err(InstanceError::PluginNotRunning {
                plugin_id: plugin_id.into(),
            }
            .into()),
            Err(err) => {
                tracing::error!("Error updating instance by plugin '{plugin_id}': {err:?}");
                Err(UpdaterFailure {
                    files_changed: may_have_changed_files(&err),
                    error: refusal(&err).unwrap_or_else(|| failed(err)),
                })
            }
            Ok(None) => {
                tracing::error!(
                    "Plugin '{}' promised handler '{}' for capability '{}', but function not found",
                    plugin_id,
                    self.capability.handler,
                    self.capability.id
                );
                Err(call_failed(PluginCallError::MissingFunction).into())
            }
        }
    }
}

/// Whether the plugin says so, or was cut off and could not say: a crash or a limit may have come
/// halfway through the files.
fn may_have_changed_files(err: &PluginError) -> bool {
    matches!(
        err,
        PluginError::FunctionCallFailed {
            error: PluginCallError::FilesChanged(_)
                | PluginCallError::Trap(_)
                | PluginCallError::Timeout
                | PluginCallError::OutOfFuel
                | PluginCallError::OutOfMemory,
            ..
        }
    )
}

#[cfg(test)]
mod tests {
    use std::{sync::mpsc, time::Duration};

    use aether_core_plugin_api::v0::wire;
    use extism::{Manifest, PluginBuilder, Wasm};

    use super::*;
    use crate::features::instance::{InstanceId, InstanceLocks, PluginId};
    use crate::features::minecraft::{GameVersion, ModLoader};
    use crate::features::plugins::infra::extism::models::ExtismPluginInstance;
    use crate::features::plugins::infra::refusal::failing_plugin::{
        COMMAND_DENIED, COMMAND_DENIED_HALFWAY, HOST_REFUSED, NOT_FOUND, failing,
    };
    use crate::features::plugins::{
        CommandApprovalRefusal,
        test_support::{answering_plugin, calling_plugin, one_optional_file, updater_of},
    };

    fn failing_updater(message: &str) -> PluginUpdaterProxy {
        updater_of(failing(
            &PluginId::from_static("packwiz"),
            &["update"],
            message,
        ))
    }

    fn instance() -> InstanceLockGuard {
        InstanceLocks::new().try_lock(&pack()).unwrap()
    }

    fn pack() -> InstanceId {
        InstanceId::try_from("pack").unwrap()
    }

    fn game() -> InstanceGame {
        InstanceGame {
            game_version: GameVersion::from_static("1.21.1"),
            mod_loader: ModLoader::Fabric,
            loader_version: None,
        }
    }

    async fn failure(updater: PluginUpdaterProxy) -> UpdaterFailure {
        updater.update(&instance(), game(), None).await.unwrap_err()
    }

    /// A plugin whose `update` answers the one byte `answer`.
    fn answering(answer: u8) -> PluginUpdaterProxy {
        let wat = format!(
            r#"(module
            (import "extism:host/env" "alloc" (func $alloc (param i64) (result i64)))
            (import "extism:host/env" "store_u8" (func $store_u8 (param i64 i32)))
            (import "extism:host/env" "output_set" (func $output_set (param i64 i64)))
            (func (export "update") (result i32)
                (local $offset i64)
                (local.set $offset (call $alloc (i64.const 1)))
                (call $store_u8 (local.get $offset) (i32.const {answer}))
                (call $output_set (local.get $offset) (i64.const 1))
                (i32.const 0)))"#
        );
        updater_in(wat)
    }

    fn updater_in(wat: String) -> PluginUpdaterProxy {
        let id = PluginId::from_static("packwiz");
        let plugin = PluginBuilder::new(Manifest::new([Wasm::data(wat.into_bytes())]))
            .build()
            .unwrap();
        updater_of(PluginHandle::new(ExtismPluginInstance::new(plugin, id)))
    }

    #[tokio::test]
    async fn should_ask_for_the_optional_files_and_pass_the_choice_on_when_updating() {
        let id = PluginId::from_static("packwiz");
        let (plugin, calls) = answering_plugin(&id, wire::encode(&one_optional_file()).unwrap());
        let updater = updater_of(plugin);
        let choice = OptionalFilesChoice::from([("map".to_owned(), false)]);

        let listed = updater.list_optional_files(&pack()).await.unwrap();
        updater
            .update(&instance(), game(), Some(choice.clone()))
            .await
            .unwrap();

        assert_eq!(listed.files[0].id, "map");
        let calls = calls.lock().unwrap();
        let [(list, asked), (update, input)] = &calls[..] else {
            panic!("{calls:?}");
        };
        assert_eq!(
            (list.as_str(), update.as_str()),
            ("list_optional_files", "update")
        );
        assert_eq!(
            wire::decode::<ListOptionalFilesParamsDto>(asked).unwrap(),
            ListOptionalFilesParamsDto::Instance {
                instance_id: "pack".to_owned(),
            }
        );
        let params: UpdateInstanceParamsDto = wire::decode(input).unwrap();
        assert_eq!(params.optional_files, Some(choice));
    }

    /// The mods are in by then, and may be for another game.
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_count_the_files_as_changed_when_the_answer_cannot_be_read() {
        const TRUE: u8 = 0xc3;
        const NIL: u8 = 0xc0;

        let failure = failure(answering(TRUE)).await;

        assert!(failure.files_changed);
        assert!(matches!(failure.error, InstanceError::UpdateFailed { .. }));
        assert_eq!(
            answering(NIL)
                .update(&instance(), game(), None)
                .await
                .unwrap(),
            PackReport::default()
        );
    }

    /// A crashed plugin cannot tell how far it got.
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_count_the_files_as_changed_when_the_updater_crashes() {
        let crashing =
            updater_in(r#"(module (func (export "update") (result i32) unreachable))"#.to_owned());

        assert!(failure(crashing).await.files_changed);
        assert!(!failure(failing_updater(NOT_FOUND)).await.files_changed);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_keep_the_refusal_when_the_updater_had_changed_files() {
        let halfway = failure(failing_updater(COMMAND_DENIED_HALFWAY)).await;

        assert!(halfway.files_changed);
        assert!(matches!(
            halfway.error,
            InstanceError::PluginCommandNotApproved { .. }
        ));
        assert!(!failure(failing_updater(COMMAND_DENIED)).await.files_changed);
    }

    /// The plugin still changes the instance's files then: nobody else may.
    #[tokio::test]
    async fn should_keep_the_instance_locked_until_the_call_ends_when_the_caller_is_dropped() {
        let (started, call_started) = tokio::sync::oneshot::channel();
        let (release, released) = mpsc::channel::<()>();
        let mut started = Some(started);
        // Sync, which a receiver alone is not.
        let released = std::sync::Mutex::new(released);
        let updater = updater_of(calling_plugin(
            &PluginId::from_static("packwiz"),
            move || {
                started.take().unwrap().send(()).unwrap();
                // Let go after a while anyway: a failed test must not hang the runtime's drop.
                let _ = released
                    .lock()
                    .unwrap()
                    .recv_timeout(Duration::from_secs(5));
            },
        ));
        let locks = InstanceLocks::new();
        let lock = locks.try_lock(&pack()).unwrap();

        let caller = tokio::spawn(async move { updater.update(&lock, game(), None).await });
        call_started.await.unwrap();
        caller.abort();
        assert!(caller.await.unwrap_err().is_cancelled());

        assert!(locks.try_lock(&pack()).is_err());
        release.send(()).unwrap();
        assert!(
            locks
                .lock_within(&pack(), Duration::from_secs(5))
                .await
                .is_some()
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_name_the_refused_host_when_the_updater_reports_one() {
        let err = failure(failing_updater(HOST_REFUSED)).await.error;

        assert!(
            matches!(&err, InstanceError::PluginHostNotAllowed { plugin_id, host, details }
                if plugin_id == "packwiz" && host == "cdn.example" && details == "cdn refused"),
            "{err:?}"
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_tell_why_the_command_did_not_run_when_the_updater_reports_a_refused_one() {
        let err = failure(failing_updater(COMMAND_DENIED)).await.error;

        assert!(
            matches!(&err, InstanceError::PluginCommandNotApproved { plugin_id, reason, details }
                if plugin_id == "packwiz"
                    && *reason == CommandApprovalRefusal::Denied
                    && details == "java refused"),
            "{err:?}"
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_report_why_the_update_failed_when_the_updater_fails_another_way() {
        let err = failure(failing_updater(NOT_FOUND)).await.error;

        assert!(
            matches!(
                &err,
                InstanceError::UpdateFailed { modpack_id, source }
                    if modpack_id == "packwiz"
                        && matches!(
                            &**source,
                            PluginError::FunctionCallFailed {
                                error: PluginCallError::Plugin(message),
                                ..
                            } if message == "got 404"
                        )
            ),
            "{err:?}"
        );
    }
}
