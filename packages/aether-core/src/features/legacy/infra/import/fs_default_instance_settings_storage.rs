use std::path::{Path, PathBuf};

use async_trait::async_trait;
use serde::Deserialize;
use tracing::warn;

use crate::{
    features::settings::{
        DefaultInstanceSettings, DefaultInstanceSettingsStorage, Hooks, MemoryMb, MemorySettings,
        SettingsError, WindowSettings,
        infra::{MemorySettingsV1, WindowSizeV1, fs::models::DefaultInstanceSettingsV1},
    },
    shared::{
        io::infra::read_json_async,
        json_store::{domain::UpdateAction, infra::JsonValueStore},
    },
};

/// The `instance_settings.json` of 0.8: read-only, frozen. It has no `window` object (the
/// resolution is top-level, no fullscreen flag) and its hooks are optional strings.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DefaultInstanceSettingsV0 {
    launch_args: Vec<String>,
    env_vars: Vec<(String, String)>,
    memory: MemorySettingsV1,
    game_resolution: WindowSizeV1,
    hooks: HooksV0,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct HooksV0 {
    pre_launch: Option<String>,
    wrapper: Option<String>,
    post_exit: Option<String>,
}

impl From<DefaultInstanceSettingsV0> for DefaultInstanceSettings {
    fn from(v: DefaultInstanceSettingsV0) -> Self {
        let memory = MemoryMb::new(v.memory.maximum).unwrap_or_else(|err| {
            warn!("Invalid memory.maximum in the 0.8 settings file: {err}; using the default");
            MemoryMb::default()
        });
        Self::new(
            v.launch_args,
            v.env_vars,
            MemorySettings::new(memory),
            WindowSettings::new(false, v.game_resolution.into()),
            Hooks::new(
                v.hooks.pre_launch.unwrap_or_default(),
                v.hooks.wrapper.unwrap_or_default(),
                v.hooks.post_exit.unwrap_or_default(),
            ),
        )
    }
}

pub struct FsDefaultInstanceSettingsStorage {
    store: JsonValueStore<DefaultInstanceSettingsV1>,
    path: PathBuf,
}

impl FsDefaultInstanceSettingsStorage {
    pub fn new(settings_dir: &Path) -> Self {
        let path = settings_dir.join("instance_settings.json");
        Self {
            store: JsonValueStore::new(path.clone()),
            path,
        }
    }

    pub fn get_file_path(&self) -> PathBuf {
        self.path.clone()
    }
}

#[async_trait]
impl DefaultInstanceSettingsStorage for FsDefaultInstanceSettingsStorage {
    async fn get(&self) -> Result<DefaultInstanceSettings, SettingsError> {
        // The 0.8 format first: it needs `gameResolution`, which the current format lacks, so
        // a current file never parses as 0.8. The file is only read, never rewritten.
        if let Ok(v0) = read_json_async::<DefaultInstanceSettingsV0>(&self.path).await {
            warn!("Reading 0.8 default instance settings at {:?}", self.path);
            return Ok(v0.into());
        }
        Ok(self.store.read_or_default().await?.into())
    }

    async fn upsert(
        &self,
        settings: DefaultInstanceSettings,
    ) -> Result<DefaultInstanceSettings, SettingsError> {
        self.store
            .write(&DefaultInstanceSettingsV1::from(&settings))
            .await?;
        Ok(settings)
    }

    async fn update_mut(
        &self,
        f: Box<dyn for<'a> FnOnce(&'a mut DefaultInstanceSettings) -> UpdateAction<()> + Send>,
    ) -> Result<DefaultInstanceSettings, SettingsError> {
        let settings: DefaultInstanceSettings = self
            .store
            .update_with_default(move |dto| {
                let mut domain_settings = DefaultInstanceSettings::from(dto.clone());
                match f(&mut domain_settings) {
                    UpdateAction::Save(()) => {
                        *dto = DefaultInstanceSettingsV1::from(&domain_settings);
                        UpdateAction::Save(domain_settings)
                    }
                    UpdateAction::NoChanges(()) => UpdateAction::NoChanges(domain_settings),
                }
            })
            .await?;
        Ok(settings)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn should_read_a_v0_8_default_instance_settings_file() {
        let dir = tempfile::tempdir().unwrap();
        let storage = FsDefaultInstanceSettingsStorage::new(dir.path());
        let json = r#"{"launchArgs":["-XX:+UseG1GC"],"envVars":[["KEY","value"]],"memory":{"maximum":4096},"gameResolution":[1280,720],"hooks":{"preLaunch":"echo pre","wrapper":null,"postExit":null}}"#;
        std::fs::write(storage.get_file_path(), json).unwrap();

        let settings = storage.get().await.unwrap();

        assert_eq!(settings.launch_args(), ["-XX:+UseG1GC"]);
        assert_eq!(
            settings.env_vars(),
            [("KEY".to_string(), "value".to_string())]
        );
        assert_eq!(settings.memory().maximum().get(), 4096);
        assert_eq!(settings.window().game_resolution().width(), 1280);
        assert_eq!(settings.window().game_resolution().height(), 720);
        assert!(!settings.window().force_fullscreen());
        assert_eq!(settings.hooks().pre_launch(), "echo pre");
        assert_eq!(settings.hooks().wrapper(), "");
        assert_eq!(settings.hooks().post_exit(), "");
        assert_eq!(
            std::fs::read_to_string(storage.get_file_path()).unwrap(),
            json
        );
    }
}
