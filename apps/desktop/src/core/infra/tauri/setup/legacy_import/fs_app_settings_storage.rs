use std::path::PathBuf;

use aether_core::shared::{io::infra::read_json_async, json_store::infra::JsonValueStore};
use async_trait::async_trait;
use log::warn;
use serde::{Deserialize, Serialize};

use crate::features::settings::{
    ActionOnInstanceLaunch, AppSettings, AppSettingsError, AppSettingsStorage, WindowEffect,
};

/// DTO for `AppSettings` serialization in FS storage.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettingsV1 {
    pub action_on_instance_launch: ActionOnInstanceLaunchV1,
    pub is_actual_transparent: bool,
    pub transparent: bool,
    pub window_effect: WindowEffectV1,
}

impl Default for AppSettingsV1 {
    fn default() -> Self {
        Self {
            action_on_instance_launch: ActionOnInstanceLaunchV1::Nothing,
            is_actual_transparent: false,
            transparent: false,
            window_effect: WindowEffectV1::Off,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ActionOnInstanceLaunchV1 {
    Nothing,
    Hide,
    Close,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WindowEffectV1 {
    Off,
    MicaLight,
    MicaDark,
    Mica,
    Acrylic,
}

/// The `aether_settings.json` of 0.8: read-only, frozen. Same as V1 without `isActualTransparent`
/// (the enums are spelled the same). `deny_unknown_fields` keeps a V1 file from being read as
/// this and losing that field.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct AppSettingsV0 {
    action_on_instance_launch: ActionOnInstanceLaunchV1,
    transparent: bool,
    window_effect: WindowEffectV1,
}

impl From<AppSettingsV0> for AppSettingsV1 {
    fn from(v: AppSettingsV0) -> Self {
        Self {
            action_on_instance_launch: v.action_on_instance_launch,
            // 0.8 had no such field: the transparency the window was created with is what
            // the user had set, so take it from `transparent`.
            is_actual_transparent: v.transparent,
            transparent: v.transparent,
            window_effect: v.window_effect,
        }
    }
}

impl From<AppSettings> for AppSettingsV1 {
    fn from(v: AppSettings) -> Self {
        Self {
            action_on_instance_launch: match v.action_on_instance_launch {
                ActionOnInstanceLaunch::Nothing => ActionOnInstanceLaunchV1::Nothing,
                ActionOnInstanceLaunch::Hide => ActionOnInstanceLaunchV1::Hide,
                ActionOnInstanceLaunch::Close => ActionOnInstanceLaunchV1::Close,
            },
            is_actual_transparent: v.is_actual_transparent,
            transparent: v.transparent,
            window_effect: match v.window_effect {
                WindowEffect::Off => WindowEffectV1::Off,
                WindowEffect::MicaLight => WindowEffectV1::MicaLight,
                WindowEffect::MicaDark => WindowEffectV1::MicaDark,
                WindowEffect::Mica => WindowEffectV1::Mica,
                WindowEffect::Acrylic => WindowEffectV1::Acrylic,
            },
        }
    }
}

impl From<AppSettingsV1> for AppSettings {
    fn from(v: AppSettingsV1) -> Self {
        Self {
            action_on_instance_launch: match v.action_on_instance_launch {
                ActionOnInstanceLaunchV1::Nothing => ActionOnInstanceLaunch::Nothing,
                ActionOnInstanceLaunchV1::Hide => ActionOnInstanceLaunch::Hide,
                ActionOnInstanceLaunchV1::Close => ActionOnInstanceLaunch::Close,
            },
            is_actual_transparent: v.is_actual_transparent,
            transparent: v.transparent,
            window_effect: match v.window_effect {
                WindowEffectV1::Off => WindowEffect::Off,
                WindowEffectV1::MicaLight => WindowEffect::MicaLight,
                WindowEffectV1::MicaDark => WindowEffect::MicaDark,
                WindowEffectV1::Mica => WindowEffect::Mica,
                WindowEffectV1::Acrylic => WindowEffect::Acrylic,
            },
        }
    }
}

pub struct FsAppSettingsStorage {
    store: JsonValueStore<AppSettingsV1>,
    path: PathBuf,
}

impl FsAppSettingsStorage {
    #[must_use]
    pub fn new(path: PathBuf) -> Self {
        Self {
            store: JsonValueStore::new(path.clone()),
            path,
        }
    }

    pub fn get_file_path(&self) -> PathBuf {
        self.path.clone()
    }

    /// Reads the file as it is, where `get` falls back to the defaults for a file it cannot parse.
    pub async fn read_strict(&self) -> Result<AppSettings, AppSettingsError> {
        if let Ok(v0) = read_json_async::<AppSettingsV0>(&self.path).await {
            return Ok(AppSettingsV1::from(v0).into());
        }
        let dto: AppSettingsV1 = self.store.read().await.map_err(AppSettingsError::from)?;
        Ok(dto.into())
    }
}

#[async_trait]
impl AppSettingsStorage for FsAppSettingsStorage {
    async fn get(&self) -> Result<AppSettings, AppSettingsError> {
        let dto: AppSettingsV1 = self.store.read_or_default().await.unwrap_or_else(|err| {
            warn!("Failed to read settings: {err}");
            AppSettingsV1::default()
        });
        Ok(dto.into())
    }

    async fn upsert(&self, settings: AppSettings) -> Result<(), AppSettingsError> {
        let dto: AppSettingsV1 = settings.into();
        Ok(self
            .store
            .write(&dto)
            .await
            .map_err(AppSettingsError::from)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    // ── AppSettingsV1 conversion tests ──

    // What `get` falls back to when the settings cannot be read; no other test reaches it.
    #[test]
    fn app_settings_v1_default() {
        let dto = AppSettingsV1::default();
        assert_eq!(
            dto.action_on_instance_launch,
            ActionOnInstanceLaunchV1::Nothing
        );
        assert!(!dto.transparent);
        assert_eq!(dto.window_effect, WindowEffectV1::Off);
    }

    #[test]
    fn app_settings_to_v1_roundtrip_default() {
        let domain = AppSettings::default();
        let dto: AppSettingsV1 = domain.into();
        let back: AppSettings = dto.into();
        assert_eq!(
            back.action_on_instance_launch,
            ActionOnInstanceLaunch::Nothing
        );
        assert!(!back.transparent);
        assert!(!back.is_actual_transparent);
        assert_eq!(back.window_effect, WindowEffect::Off);
    }

    #[test]
    fn app_settings_to_v1_roundtrip_custom() {
        let domain = AppSettings {
            action_on_instance_launch: ActionOnInstanceLaunch::Close,
            is_actual_transparent: true,
            transparent: true,
            window_effect: WindowEffect::Acrylic,
        };
        let dto: AppSettingsV1 = domain.into();
        let back: AppSettings = dto.into();
        assert_eq!(
            back.action_on_instance_launch,
            ActionOnInstanceLaunch::Close
        );
        assert!(back.transparent);
        assert!(back.is_actual_transparent);
        assert_eq!(back.window_effect, WindowEffect::Acrylic);
    }

    // ── ActionOnInstanceLaunchV1 conversion ──

    // Explicit expected variants, so a swapped mapping (Hide <-> Close) fails; the exhaustive
    // `match` in the `From` impls only guarantees that every variant is mapped.
    #[rstest]
    #[case::nothing(ActionOnInstanceLaunch::Nothing, ActionOnInstanceLaunchV1::Nothing)]
    #[case::hide(ActionOnInstanceLaunch::Hide, ActionOnInstanceLaunchV1::Hide)]
    #[case::close(ActionOnInstanceLaunch::Close, ActionOnInstanceLaunchV1::Close)]
    fn action_domain_to_v1(
        #[case] domain: ActionOnInstanceLaunch,
        #[case] expected: ActionOnInstanceLaunchV1,
    ) {
        let dto: AppSettingsV1 = AppSettings {
            action_on_instance_launch: domain,
            ..Default::default()
        }
        .into();
        assert_eq!(dto.action_on_instance_launch, expected);
    }

    #[rstest]
    #[case::nothing(ActionOnInstanceLaunchV1::Nothing, ActionOnInstanceLaunch::Nothing)]
    #[case::hide(ActionOnInstanceLaunchV1::Hide, ActionOnInstanceLaunch::Hide)]
    #[case::close(ActionOnInstanceLaunchV1::Close, ActionOnInstanceLaunch::Close)]
    fn action_v1_to_domain(
        #[case] dto: ActionOnInstanceLaunchV1,
        #[case] expected: ActionOnInstanceLaunch,
    ) {
        let domain: AppSettings = AppSettingsV1 {
            action_on_instance_launch: dto,
            ..Default::default()
        }
        .into();
        assert_eq!(domain.action_on_instance_launch, expected);
    }

    // ── WindowEffectV1 conversion ──

    #[rstest]
    #[case::off(WindowEffect::Off, WindowEffectV1::Off)]
    #[case::mica_light(WindowEffect::MicaLight, WindowEffectV1::MicaLight)]
    #[case::mica_dark(WindowEffect::MicaDark, WindowEffectV1::MicaDark)]
    #[case::mica(WindowEffect::Mica, WindowEffectV1::Mica)]
    #[case::acrylic(WindowEffect::Acrylic, WindowEffectV1::Acrylic)]
    fn window_effect_domain_to_v1(#[case] domain: WindowEffect, #[case] expected: WindowEffectV1) {
        let dto: AppSettingsV1 = AppSettings {
            window_effect: domain,
            ..Default::default()
        }
        .into();
        assert_eq!(dto.window_effect, expected);
    }

    #[rstest]
    #[case::off(WindowEffectV1::Off, WindowEffect::Off)]
    #[case::mica_light(WindowEffectV1::MicaLight, WindowEffect::MicaLight)]
    #[case::mica_dark(WindowEffectV1::MicaDark, WindowEffect::MicaDark)]
    #[case::mica(WindowEffectV1::Mica, WindowEffect::Mica)]
    #[case::acrylic(WindowEffectV1::Acrylic, WindowEffect::Acrylic)]
    fn window_effect_v1_to_domain(#[case] dto: WindowEffectV1, #[case] expected: WindowEffect) {
        let domain: AppSettings = AppSettingsV1 {
            window_effect: dto,
            ..Default::default()
        }
        .into();
        assert_eq!(domain.window_effect, expected);
    }

    // ── JSON serialization ──

    #[test]
    fn app_settings_v1_serialize_camel_case() {
        let dto = AppSettingsV1 {
            action_on_instance_launch: ActionOnInstanceLaunchV1::Hide,
            is_actual_transparent: false,
            transparent: true,
            window_effect: WindowEffectV1::Mica,
        };
        let json = serde_json::to_string(&dto).unwrap();
        assert!(json.contains("isActualTransparent"), "camelCase: {json}");
        assert!(json.contains("windowEffect"), "camelCase: {json}");
        assert!(json.contains("actionOnInstanceLaunch"), "camelCase: {json}");
    }

    #[test]
    fn app_settings_v1_deserialize_camel_case() {
        let json = r#"{
            "actionOnInstanceLaunch": "hide",
            "isActualTransparent": false,
            "transparent": true,
            "windowEffect": "mica"
        }"#;
        let dto: AppSettingsV1 = serde_json::from_str(json).unwrap();
        assert_eq!(
            dto.action_on_instance_launch,
            ActionOnInstanceLaunchV1::Hide
        );
        assert!(dto.transparent);
        assert_eq!(dto.window_effect, WindowEffectV1::Mica);
    }

    #[tokio::test]
    async fn should_read_a_v0_8_app_settings_file() {
        let dir = tempfile::tempdir().unwrap();
        let storage = FsAppSettingsStorage::new(dir.path().join("aether_settings.json"));
        std::fs::write(
            storage.get_file_path(),
            r#"{"actionOnInstanceLaunch":"hide","transparent":true,"windowEffect":"mica_dark"}"#,
        )
        .unwrap();

        let settings = storage.read_strict().await.unwrap();

        assert_eq!(
            settings.action_on_instance_launch,
            ActionOnInstanceLaunch::Hide
        );
        assert!(settings.transparent);
        assert!(settings.is_actual_transparent);
        assert_eq!(settings.window_effect, WindowEffect::MicaDark);
    }

    // ── Enum serialization ──

    #[rstest]
    #[case::nothing(ActionOnInstanceLaunchV1::Nothing, "\"nothing\"")]
    #[case::hide(ActionOnInstanceLaunchV1::Hide, "\"hide\"")]
    #[case::close(ActionOnInstanceLaunchV1::Close, "\"close\"")]
    fn action_v1_serialize_snake_case(
        #[case] value: ActionOnInstanceLaunchV1,
        #[case] expected: &str,
    ) {
        assert_eq!(serde_json::to_string(&value).unwrap(), expected);
    }

    #[rstest]
    #[case::mica_light(WindowEffectV1::MicaLight, "\"mica_light\"")]
    #[case::mica_dark(WindowEffectV1::MicaDark, "\"mica_dark\"")]
    #[case::acrylic(WindowEffectV1::Acrylic, "\"acrylic\"")]
    fn window_effect_v1_serialize_snake_case(
        #[case] value: WindowEffectV1,
        #[case] expected: &str,
    ) {
        assert_eq!(serde_json::to_string(&value).unwrap(), expected);
    }
}
