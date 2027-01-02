use aether_core_plugin_api::v0::{ListOptionalFilesParamsDto, OptionalPackFilesDto};

use crate::features::{
    instance::{InstanceError, OptionalPackFiles},
    plugins::{
        PluginError, PluginHandle,
        infra::{
            extism::{Wire, models::PluginInstanceExt},
            refusal::refusal,
        },
    },
};

/// Asks the plugin, by the `handler` its importer or updater declares, what of a pack the user may
/// leave out. Empty without a handler. A host or a command refused to the plugin is told as such:
/// for an import this is the first call that goes to the network, where the user can allow it.
pub(super) async fn list_optional_files(
    plugin: &PluginHandle,
    handler: Option<&str>,
    params: ListOptionalFilesParamsDto,
) -> Result<OptionalPackFiles, InstanceError> {
    let Some(handler) = handler else {
        return Ok(OptionalPackFiles::default());
    };

    let function = handler.to_owned();
    let called = plugin
        .run(handler, move |plugin| {
            plugin.call::<_, Wire<OptionalPackFilesDto>>(&function, Wire(params))
        })
        .await
        .flatten();

    match called {
        Ok(Wire(files)) => Ok(files.into()),
        Err(PluginError::Stopped { plugin_id }) => Err(InstanceError::PluginNotRunning {
            plugin_id: plugin_id.into(),
        }),
        Err(err) => {
            tracing::error!(
                "Plugin '{}' could not list the optional files of a pack: {err:?}",
                plugin.id()
            );
            Err(
                refusal(&err).unwrap_or_else(|| InstanceError::OptionalFilesNotListed {
                    source: Box::new(err),
                }),
            )
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::{
        instance::PluginId,
        plugins::{
            PluginCallError,
            infra::refusal::failing_plugin::{HOST_REFUSED, NOT_FOUND, failing},
        },
    };

    /// The answer of a plugin that exports only `list`, and fails there with `message`.
    async fn listed(
        handler: Option<&str>,
        message: &str,
    ) -> Result<OptionalPackFiles, InstanceError> {
        list_optional_files(
            &failing(&PluginId::from_static("packwiz"), &["list"], message),
            handler,
            ListOptionalFilesParamsDto::Instance {
                instance_id: "pack".to_owned(),
            },
        )
        .await
    }

    fn call_error(err: &InstanceError) -> &PluginCallError {
        match err {
            InstanceError::OptionalFilesNotListed { source } => match source.as_ref() {
                PluginError::FunctionCallFailed { error, .. } => error,
                other => panic!("{other:?}"),
            },
            other => panic!("{other:?}"),
        }
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_list_nothing_when_the_plugin_declares_no_handler() {
        assert_eq!(
            listed(None, NOT_FOUND).await.unwrap(),
            OptionalPackFiles::default()
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_tell_why_when_the_plugin_cannot_list_the_files() {
        let failed = listed(Some("list"), NOT_FOUND).await.unwrap_err();
        let missing = listed(Some("not_exported"), NOT_FOUND).await.unwrap_err();

        assert!(matches!(
            call_error(&failed),
            PluginCallError::Plugin(message) if message == "got 404"
        ));
        assert!(matches!(
            call_error(&missing),
            PluginCallError::MissingFunction
        ));
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_tell_that_the_plugin_is_not_running_when_it_has_been_stopped() {
        let plugin = failing(&PluginId::from_static("packwiz"), &["list"], NOT_FOUND);
        plugin.retire(|_| ()).await.unwrap();

        let err = list_optional_files(
            &plugin,
            Some("list"),
            ListOptionalFilesParamsDto::Instance {
                instance_id: "pack".to_owned(),
            },
        )
        .await
        .unwrap_err();

        assert!(
            matches!(&err, InstanceError::PluginNotRunning { plugin_id } if plugin_id == "packwiz"),
            "{err:?}"
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_name_the_refused_host_when_the_listing_needs_it() {
        let err = listed(Some("list"), HOST_REFUSED).await.unwrap_err();

        assert!(
            matches!(&err, InstanceError::PluginHostNotAllowed { host, .. } if host == "cdn.example"),
            "{err:?}"
        );
    }
}
