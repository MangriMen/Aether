use crate::features::plugins::infra::extism::Wire;
use aether_core_plugin_api::v0::{
    ImportSourceDto, ListOptionalFilesParamsDto, PluginImportInstanceDto,
};
use async_trait::async_trait;

use crate::features::{
    instance::{
        ImportOutcome, Importer, ImporterCapabilityMetadata, InstanceError, InstanceId,
        OptionalFilesChoice, OptionalPackFiles,
    },
    plugins::{PluginCallError, PluginError, PluginHandle, PluginImporterCapability},
};

use crate::features::plugins::infra::extism::models::PluginInstanceExt;
use crate::features::plugins::infra::optional_pack_files::list_optional_files;
use crate::features::plugins::infra::pack_instances::deploying_packs;
use crate::features::plugins::infra::plugin_utils::to_wasi_path;
use crate::features::plugins::infra::refusal::refusal;
use crate::shared::web_url::{HttpUrl, InvalidUrl};

/// Whether `input` is written as an address, not a path: it starts with `http://` or `https://`
/// (the scheme in any case). This only classifies; [`import_source`] checks an address is valid.
/// Any other `scheme://` is left to the path normalization, as is a Windows drive (`C://`).
fn is_url(input: &str) -> bool {
    input.split_once("://").is_some_and(|(scheme, _)| {
        scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https")
    })
}

/// What the plugin is given for `input`: an address as written (path normalization would turn
/// `https://` into `https:/`), once it is a valid `http(s)` URL, otherwise the normalized path.
/// An address that is not valid (credentials, spaces, no host) is an error, not a path.
fn import_source(input: &str) -> Result<ImportSourceDto, InvalidUrl> {
    if is_url(input) {
        HttpUrl::parse(input)?;
        Ok(ImportSourceDto::Url {
            url: input.to_owned(),
        })
    } else {
        Ok(ImportSourceDto::File {
            path: to_wasi_path(input),
        })
    }
}

pub struct PluginImporterProxy {
    instance: PluginHandle,
    capability: PluginImporterCapability,
}

impl PluginImporterProxy {
    pub fn new(instance: PluginHandle, capability: PluginImporterCapability) -> Self {
        Self {
            instance,
            capability,
        }
    }

    fn failed(&self, reason: String) -> InstanceError {
        InstanceError::ImportFailed {
            plugin_id: self.instance.id().to_string(),
            capability_id: self.capability.id.to_string(),
            reason,
        }
    }
}

#[async_trait]
impl Importer for PluginImporterProxy {
    fn metadata(&self) -> &ImporterCapabilityMetadata {
        &self.capability
    }

    async fn list_optional_files(&self, path: &str) -> Result<OptionalPackFiles, InstanceError> {
        let source = import_source(path).map_err(|err| self.failed(err.to_string()))?;

        list_optional_files(
            &self.instance,
            self.capability.list_optional_files.as_deref(),
            ListOptionalFilesParamsDto::Source {
                importer_id: self.capability.id.to_string(),
                source,
            },
        )
        .await
    }

    async fn import(
        &self,
        path: &str,
        optional_files: Option<OptionalFilesChoice>,
    ) -> ImportOutcome {
        let plugin_id = self.instance.id();
        let failed = |reason| self.failed(reason);

        // Normalize Windows paths to WASI-compatible /mnt/<letter>/... format; a URL is not a
        // path and goes to the plugin as is
        let source = match import_source(path) {
            Ok(source) => source,
            Err(err) => {
                return ImportOutcome {
                    pack_instances: Vec::new(),
                    result: Err(failed(err.to_string())),
                };
            }
        };
        let params = PluginImportInstanceDto {
            importer_id: self.capability.id.to_string(),
            source,
            optional_files,
        };
        let handler = self.capability.handler.clone();
        let deploying = plugin_id.to_owned();

        // The importer makes the instance and fills it in one call: nothing works on its pack
        // instances once the call is over.
        let called = self
            .instance
            .run(&self.capability.handler, move |plugin| {
                plugin.supports(&handler).then(|| {
                    deploying_packs(&deploying, || plugin.call::<_, ()>(&handler, Wire(params)))
                })
            })
            .await;
        let (called, pack_instances) = match called {
            Ok(Some((result, instances))) => (result.map(Some), instances),
            Ok(None) => (Ok(None), Vec::new()),
            Err(err) => (Err(err), Vec::new()),
        };

        let result = match called {
            Ok(Some(())) => Ok(()),
            Err(PluginError::Stopped { plugin_id }) => Err(InstanceError::PluginNotRunning {
                plugin_id: plugin_id.into(),
            }),
            Err(err) => {
                tracing::error!("Error importing instance by plugin '{plugin_id}': {err:?}");
                Err(refusal(&err)
                    .or_else(|| manual_downloads_needed(&err, &pack_instances))
                    .unwrap_or_else(|| failed(err.to_string())))
            }
            Ok(None) => {
                tracing::error!(
                    "Plugin '{}' promised handler '{}' for capability '{}', but function not found",
                    plugin_id,
                    self.capability.handler,
                    self.capability.id
                );
                Err(failed(format!(
                    "the plugin has no function '{}'",
                    self.capability.handler
                )))
            }
        };
        ImportOutcome {
            pack_instances,
            result,
        }
    }
}

/// The error of an import that stopped at files only the user can download. It names the instance
/// the import has created, when that is one: with several, which to go on with is not known.
fn manual_downloads_needed(
    err: &PluginError,
    pack_instances: &[InstanceId],
) -> Option<InstanceError> {
    let PluginError::FunctionCallFailed {
        plugin_id, error, ..
    } = err
    else {
        return None;
    };
    let PluginCallError::ManualDownloadsNeeded { downloads, details } =
        error.without_files_changed()
    else {
        return None;
    };

    Some(InstanceError::ManualDownloadsNeeded {
        plugin_id: plugin_id.to_string(),
        instance_id: match pack_instances {
            [instance_id] => Some(instance_id.clone()),
            _ => None,
        },
        downloads: downloads.clone(),
        details: details.clone(),
    })
}

#[cfg(test)]
mod tests {
    use aether_core_plugin_api::v0::wire;
    use extism::{Function, Manifest, PluginBuilder, UserData, Wasm};

    use super::*;
    use crate::features::instance::{CapabilityId, PluginId};
    use crate::features::{
        instance::{CapabilityMetadata, PackReport},
        plugins::infra::{
            extism::models::ExtismPluginInstance,
            pack_instances::{is_deploying_packs, record_pack_instance},
            refusal::failing_plugin::{COMMAND_DENIED, HOST_REFUSED, NOT_FOUND, failing},
        },
        plugins::test_support::{answering_plugin, one_optional_file},
        plugins::{CommandApprovalRefusal, PluginInstance, PluginInternalEvent},
    };

    #[rstest::rstest]
    #[case::uppercase_scheme("HTTP://")]
    #[case::credentials("https://user:tok@example.com/pack.toml")]
    #[case::whitespace("https://example.com/my pack.toml")]
    #[case::empty_host("https:///pack.toml")]
    fn should_refuse_the_input_when_it_is_an_address_but_not_a_valid_url(#[case] input: &str) {
        assert!(is_url(input));
        assert!(import_source(input).is_err());
    }

    #[test]
    fn should_keep_an_uppercase_scheme_address_as_written_when_it_is_valid() {
        let input = "HTTPS://example.com/pack.toml";

        assert_eq!(
            import_source(input).unwrap(),
            ImportSourceDto::Url {
                url: input.to_owned()
            }
        );
    }

    #[rstest::rstest]
    #[case::drive("C://packs//pack.toml")]
    #[case::file_scheme("file:///c/pack.toml")]
    fn should_normalize_the_input_as_a_path_when_it_is_not_an_http_address(#[case] input: &str) {
        assert_eq!(
            import_source(input).unwrap(),
            ImportSourceDto::File {
                path: to_wasi_path(input)
            }
        );
    }

    #[test]
    fn should_pass_the_address_through_unchanged_when_it_is_a_valid_https_url() {
        let input = "https://example.com/pack.toml";

        assert_eq!(
            import_source(input).unwrap(),
            ImportSourceDto::Url {
                url: input.to_owned()
            }
        );
    }

    fn importer() -> PluginImporterProxy {
        importer_ending("(i32.const 0)")
    }

    /// Exports `import`, which calls the host function `create` once, as an importer calls
    /// `instance_create`, and ends with the instruction `end`.
    ///
    /// `create` does what `instance_create` does with an instance for a pack: records it when
    /// its plugin is deploying one. It runs inside the plugin's call, on the call's thread.
    fn importer_ending(end: &str) -> PluginImporterProxy {
        let wat = format!(
            r#"(module
                (import "extism:host/user" "create" (func $create (result i64)))
                (func (export "import") (result i32)
                    (drop (call $create))
                    {end}))"#
        );
        let create = Function::new(
            "create",
            [],
            [extism::ValType::I64],
            UserData::new(()),
            |_, _, outputs, _| {
                if is_deploying_packs(&PluginId::from_static("packwiz")) {
                    record_pack_instance(
                        &PluginId::from_static("packwiz"),
                        &InstanceId::try_from("pack").unwrap(),
                    );
                }
                outputs[0] = extism::Val::I64(0);
                Ok(())
            },
        );
        let plugin = PluginBuilder::new(Manifest::new([Wasm::data(wat.into_bytes())]))
            .with_functions([create])
            .build()
            .expect("the test plugin should load");

        importer_of(PluginHandle::new(ExtismPluginInstance::new(
            plugin,
            PluginId::from_static("packwiz"),
        )))
    }

    fn importer_of(plugin: PluginHandle) -> PluginImporterProxy {
        PluginImporterProxy::new(
            plugin,
            PluginImporterCapability {
                metadata: ImporterCapabilityMetadata {
                    base: CapabilityMetadata {
                        id: CapabilityId::from_static("packwiz"),
                        name: "Packwiz".into(),
                        description: None,
                        icon: None,
                    },
                    field_label: None,
                    supported_extensions: Vec::new(),
                    pick_folder: false,
                },
                handler: "import".into(),
                list_optional_files: None,
            },
        )
    }

    #[test]
    fn should_tell_a_url_from_a_path_when_given_either() {
        assert!(is_url("https://example.com/pack.toml"));
        assert!(is_url("http://example.com/pack.toml"));
        assert!(is_url("HTTPS://example.com/pack.toml"));
        assert!(!is_url("ftp://example.com/pack.toml"));
        assert!(!is_url("file:///c/pack.toml"));
        assert!(!is_url(r"C:\packs\pack.toml"));
        assert!(!is_url("C://packs//pack.toml"));
        assert!(!is_url("/mnt/c/pack.toml"));
        assert!(!is_url("pack.toml"));
    }

    #[tokio::test]
    async fn should_ask_for_the_optional_files_and_pass_the_choice_on_when_importing() {
        let id = PluginId::from_static("packwiz");
        let (plugin, calls) = answering_plugin(&id, wire::encode(&one_optional_file()).unwrap());
        let mut proxy = importer_of(plugin);
        proxy.capability.list_optional_files = Some("list".into());
        let choice = OptionalFilesChoice::from([("map".to_owned(), false)]);

        let listed = proxy.list_optional_files("pack.toml").await.unwrap();
        let outcome = proxy.import("pack.toml", Some(choice.clone())).await;

        assert_eq!(listed.files[0].id, "map");
        outcome.result.unwrap();
        let calls = calls.lock().unwrap();
        let [(list, asked), (import, imported)] = &calls[..] else {
            panic!("{calls:?}");
        };
        assert_eq!((list.as_str(), import.as_str()), ("list", "import"));
        let source = import_source("pack.toml").unwrap();
        assert_eq!(
            wire::decode::<ListOptionalFilesParamsDto>(asked).unwrap(),
            ListOptionalFilesParamsDto::Source {
                importer_id: "packwiz".to_owned(),
                source: source.clone(),
            }
        );
        let imported: PluginImportInstanceDto = wire::decode(imported).unwrap();
        assert_eq!(imported.source, source);
        assert_eq!(imported.optional_files, Some(choice));
    }

    /// The instance the plugin creates in its host function comes back from the import: the
    /// deployment is seen across the plugin's call, on the blocking pool.
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_give_back_the_pack_instances_when_they_were_created_during_the_import() {
        let outcome = importer().import("pack.toml", None).await;

        outcome.result.unwrap();
        assert_eq!(
            outcome.pack_instances,
            [InstanceId::try_from("pack").unwrap()]
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_give_back_the_pack_instances_when_the_import_fails_after_creating_them() {
        let outcome = importer_ending("(unreachable)")
            .import("pack.toml", None)
            .await;

        assert!(
            matches!(&outcome.result, Err(InstanceError::ImportFailed { .. })),
            "{outcome:?}"
        );
        assert_eq!(
            outcome.pack_instances,
            [InstanceId::try_from("pack").unwrap()]
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_keep_the_reason_when_the_plugin_lacks_the_handler() {
        let mut proxy = importer();
        proxy.capability.handler = "missing".into();

        let err = proxy.import("pack.toml", None).await.result.unwrap_err();

        assert!(
            matches!(&err, InstanceError::ImportFailed { reason, .. } if reason.contains("missing")),
            "{err}"
        );
        assert!(err.to_string().contains("missing"), "{err}");
    }

    /// An importer that stops at a file to download by hand once it has created these instances.
    struct StoppedAtDownloads {
        created: &'static [&'static str],
        files_changed: bool,
    }

    impl PluginInstance for StoppedAtDownloads {
        fn get_id(&self) -> PluginId {
            PluginId::from_static("packwiz")
        }

        fn supports(&self, _: &str) -> bool {
            true
        }

        fn call_bytes<'b>(&'b mut self, name: &str, _: &[u8]) -> Result<&'b [u8], PluginError> {
            for id in self.created {
                record_pack_instance(&self.get_id(), &InstanceId::try_from(*id).unwrap());
            }
            let error = PluginCallError::ManualDownloadsNeeded {
                downloads: Vec::new(),
                details: "get them".to_owned(),
            };
            Err(PluginError::FunctionCallFailed {
                function_name: name.to_owned(),
                plugin_id: self.get_id(),
                error: if self.files_changed {
                    PluginCallError::FilesChanged(Box::new(error))
                } else {
                    error
                },
            })
        }

        fn handle_event(&mut self, _: &PluginInternalEvent) -> Result<PackReport, PluginError> {
            unimplemented!()
        }
    }

    /// The user goes on with an update of that instance, so they have to be told which it is.
    #[tokio::test]
    async fn should_name_the_only_instance_when_the_import_stops_at_files_to_download() {
        for (created, files_changed, named) in [
            (&["pack"][..], false, Some("pack")),
            (&["pack"], true, Some("pack")),
            (&[], false, None),
            (&["pack", "other"], false, None),
        ] {
            let plugin = StoppedAtDownloads {
                created,
                files_changed,
            };
            let outcome = importer_of(PluginHandle::new(plugin))
                .import("pack.toml", None)
                .await;

            let Err(InstanceError::ManualDownloadsNeeded {
                instance_id,
                details,
                ..
            }) = outcome.result
            else {
                panic!("the files should be told: {outcome:?}");
            };
            assert_eq!(instance_id.map(|id| id.to_string()).as_deref(), named);
            assert_eq!(details, "get them");
        }
    }

    fn failing_importer(message: &str) -> PluginImporterProxy {
        importer_of(failing(
            &PluginId::from_static("packwiz"),
            &["import"],
            message,
        ))
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_name_the_refused_host_when_the_importer_reports_one() {
        let err = failing_importer(HOST_REFUSED)
            .import("pack.toml", None)
            .await
            .result
            .unwrap_err();

        assert!(
            matches!(&err, InstanceError::PluginHostNotAllowed { plugin_id, host, details }
                if plugin_id == "packwiz" && host == "cdn.example" && details == "cdn refused"),
            "{err:?}"
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn should_tell_why_the_command_did_not_run_when_the_importer_reports_a_refused_one() {
        let err = failing_importer(COMMAND_DENIED)
            .import("pack.toml", None)
            .await
            .result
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
    async fn should_keep_the_text_of_any_other_failure_of_the_importer() {
        let err = failing_importer(NOT_FOUND)
            .import("pack.toml", None)
            .await
            .result
            .unwrap_err();

        assert!(
            matches!(&err, InstanceError::ImportFailed { reason, .. } if reason.contains("got 404")),
            "{err:?}"
        );
    }
}
