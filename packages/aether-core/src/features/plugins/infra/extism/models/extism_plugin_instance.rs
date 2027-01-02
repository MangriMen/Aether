use super::PluginInstanceExt;
use crate::features::instance::{PackReport, PluginId};
use crate::features::plugins::infra::extism::host_functions::sanitize_log_message;
use crate::features::plugins::infra::extism::{Wire, read_pack_report};
use crate::features::plugins::{
    PluginCallError, PluginError, PluginInstance, PluginInternalEvent,
    infra::extism::call_error::classify_call_error,
};

/// The export a WASI command starts by. Never called, though a plugin names its handlers itself:
/// after it Extism sets the instance up anew and opens the plugin's folders by their paths once
/// more. The folders are checked before a load only, and by then the plugin has run and may have
/// changed where they lead.
const COMMAND_ENTRY_POINT: &str = "_start";

#[derive(Debug)]
pub(crate) struct ExtismPluginInstance {
    id: PluginId,
    inner: extism::Plugin,
}

impl ExtismPluginInstance {
    pub(crate) fn new(plugin: extism::Plugin, id: PluginId) -> Self {
        Self { inner: plugin, id }
    }
}

impl PluginInstance for ExtismPluginInstance {
    fn get_id(&self) -> PluginId {
        self.id.clone()
    }
    fn supports(&self, name: &str) -> bool {
        name != COMMAND_ENTRY_POINT && self.inner.function_exists(name)
    }

    fn call_bytes<'b>(&'b mut self, name: &str, args: &[u8]) -> Result<&'b [u8], PluginError> {
        let failed = |error| PluginError::FunctionCallFailed {
            function_name: name.to_owned(),
            plugin_id: self.id.clone(),
            error,
        };

        // Extism reports a missing export with the same code as an error the plugin returned,
        // so it is ruled out before the call rather than told apart after it.
        if !self.supports(name) {
            return Err(failed(PluginCallError::MissingFunction));
        }

        self.inner
            .call_get_error_code(name, args)
            .map_err(|(error, code)| {
                tracing::debug!(
                    "Call to \"{name}\" in plugin \"{}\" failed with code {code}: {}",
                    self.id,
                    sanitize_log_message(&format!("{error:?}"))
                );
                failed(classify_call_error(&error, code))
            })
    }

    fn handle_event(&mut self, event: &PluginInternalEvent) -> Result<PackReport, PluginError> {
        let handle = "handle_event";

        if !self.supports(handle) {
            return Ok(PackReport::default());
        }

        let dto: aether_core_plugin_api::v0::PluginInternalEventDto = event.into();
        let answer = self.call::<Wire<_>, &[u8]>(handle, Wire(dto))?;
        if !matches!(event, PluginInternalEvent::BeforeInstanceLaunch { .. }) {
            return Ok(PackReport::default());
        }
        read_pack_report(answer).map_err(|err| PluginError::FunctionCallFailed {
            function_name: handle.to_owned(),
            plugin_id: self.id.clone(),
            error: PluginCallError::Codec(err.to_string()),
        })
    }
}

#[cfg(test)]
mod tests {
    use extism::{Manifest, PluginBuilder, Wasm};

    use super::*;

    #[test]
    fn should_not_call_the_command_entry_point_when_the_plugin_exports_it() {
        const PLUGIN: &str = r#"(module
            (func (export "_start"))
            (func (export "import")))"#;
        let plugin = PluginBuilder::new(Manifest::new([Wasm::data(PLUGIN.as_bytes().to_vec())]))
            .build()
            .unwrap();
        let mut instance = ExtismPluginInstance::new(plugin, PluginId::from_static("test"));

        assert!(!instance.supports("_start"));
        assert!(matches!(
            instance.call_bytes("_start", &[]),
            Err(PluginError::FunctionCallFailed {
                error: PluginCallError::MissingFunction,
                ..
            })
        ));
        assert!(instance.call_bytes("import", &[]).is_ok());
    }
}
