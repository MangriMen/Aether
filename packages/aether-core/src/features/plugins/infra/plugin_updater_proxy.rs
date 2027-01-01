use crate::features::plugins::infra::extism::Wire;
use aether_core_plugin_api::v0::UpdateInstanceParamsDto;
use async_trait::async_trait;

use crate::features::{
    instance::{InstanceError, InstanceLockGuard, Updater, UpdaterCapabilityMetadata},
    plugins::{PluginError, PluginHandle, PluginUpdaterCapability, lending_instance_lock},
};

use crate::features::plugins::infra::extism::models::PluginInstanceExt;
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

    async fn update(&self, lock: &InstanceLockGuard) -> Result<(), InstanceError> {
        let plugin_id = self.instance.id();
        let failed = || InstanceError::UpdateFailed {
            modpack_id: self.capability.id.to_string(),
        };

        let handler = self.capability.handler.clone();
        let params = UpdateInstanceParamsDto {
            instance_id: lock.instance_id().as_str().to_owned(),
        };
        let called = plugin_id.clone();
        let lock = lock.share();

        let result = self
            .instance
            .run(&self.capability.handler, move |plugin| {
                plugin.supports(&handler).then(|| {
                    lending_instance_lock(&called, lock, || {
                        plugin.call::<_, ()>(&handler, Wire(params))
                    })
                })
            })
            .await
            .and_then(Option::transpose);

        match result {
            Ok(Some(())) => Ok(()),
            Err(PluginError::Stopped { plugin_id }) => Err(InstanceError::PluginNotRunning {
                plugin_id: plugin_id.into(),
            }),
            Err(err) => {
                tracing::error!("Error updating instance by plugin '{plugin_id}': {err:?}");
                Err(refusal(&err).unwrap_or_else(failed))
            }
            Ok(None) => {
                tracing::error!(
                    "Plugin '{}' promised handler '{}' for capability '{}', but function not found",
                    plugin_id,
                    self.capability.handler,
                    self.capability.id
                );
                Err(failed())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use std::{sync::mpsc, time::Duration};

    use super::*;
    use crate::features::instance::{InstanceId, InstanceLocks, PluginId};
    use crate::features::plugins::infra::refusal::failing_plugin::{
        COMMAND_DENIED, HOST_REFUSED, NOT_FOUND, failing,
    };
    use crate::features::plugins::{
        CommandApprovalRefusal,
        test_support::{calling_plugin, updater_of},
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

        let caller = tokio::spawn(async move { updater.update(&lock).await });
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
        let err = failing_updater(HOST_REFUSED)
            .update(&instance())
            .await
            .unwrap_err();

        assert!(
            matches!(&err, InstanceError::PluginHostNotAllowed { plugin_id, host, details }
                if plugin_id == "packwiz" && host == "cdn.example" && details == "cdn refused"),
            "{err:?}"
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_tell_why_the_command_did_not_run_when_the_updater_reports_a_refused_one() {
        let err = failing_updater(COMMAND_DENIED)
            .update(&instance())
            .await
            .unwrap_err();

        assert!(
            matches!(&err, InstanceError::PluginCommandNotApproved { plugin_id, reason, details }
                if plugin_id == "packwiz"
                    && *reason == CommandApprovalRefusal::Denied
                    && details == "java refused"),
            "{err:?}"
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_report_a_failed_update_when_the_updater_fails_another_way() {
        let err = failing_updater(NOT_FOUND)
            .update(&instance())
            .await
            .unwrap_err();

        assert!(
            matches!(&err, InstanceError::UpdateFailed { modpack_id } if modpack_id == "packwiz"),
            "{err:?}"
        );
    }
}
