use std::collections::HashMap;

use aether_core::features::{
    instance::{PlatformId, ProviderIdError},
    settings::{
        EditPlatformProvider, EditSettings, MaxConcurrentDownloads, Settings, SettingsError,
    },
};
use serde::{Deserialize, Serialize};
use serde_with::{DisplayFromStr, serde_as};
use specta::Type;

#[serde_as]
#[derive(Debug, Serialize, Deserialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct SettingsDto {
    #[specta(type = String)]
    #[serde_as(as = "DisplayFromStr")]
    max_concurrent_downloads: usize,

    /// Platform → id of the provider chosen to serve it.
    platform_providers: HashMap<String, String>,
}

#[serde_as]
#[derive(Debug, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EditSettingsDto {
    /// Absent leaves the limit as it is.
    #[specta(type = Option<String>)]
    #[serde(default)]
    #[serde_as(as = "Option<DisplayFromStr>")]
    pub max_concurrent_downloads: Option<usize>,

    /// Choose the provider serving a platform; absent leaves the choices as they are.
    #[serde(default)]
    pub platform_provider: Option<EditPlatformProviderDto>,
}

#[derive(Debug, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EditPlatformProviderDto {
    pub platform: String,

    /// `None` drops the choice, so the platform falls back to the default rule.
    pub provider_id: Option<String>,
}

impl From<Settings> for SettingsDto {
    fn from(value: Settings) -> Self {
        Self {
            max_concurrent_downloads: value.max_concurrent_downloads().get(),
            platform_providers: value
                .platform_providers()
                .iter()
                .map(|(platform, provider)| (platform.to_string(), provider.clone()))
                .collect(),
        }
    }
}
impl TryFrom<EditSettingsDto> for EditSettings {
    type Error = SettingsError;

    fn try_from(value: EditSettingsDto) -> Result<Self, Self::Error> {
        let platform_provider = value
            .platform_provider
            .map(|choice| {
                let platform = PlatformId::try_from(choice.platform.as_str()).map_err(|err| {
                    SettingsError::InvalidPlatformProvider {
                        platform: choice.platform.clone(),
                        reason: ProviderIdError::InvalidPart(err),
                    }
                })?;
                Ok::<_, SettingsError>(EditPlatformProvider {
                    platform,
                    provider_id: choice.provider_id,
                })
            })
            .transpose()?;

        let max_concurrent_downloads = value
            .max_concurrent_downloads
            .map(MaxConcurrentDownloads::new)
            .transpose()
            .map_err(|_| SettingsError::InvalidMaxConcurrentDownloads)?;

        Ok(Self {
            max_concurrent_downloads,
            platform_provider,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn edit(platform: &str) -> EditSettingsDto {
        EditSettingsDto {
            max_concurrent_downloads: Some(10),
            platform_provider: Some(EditPlatformProviderDto {
                platform: platform.to_owned(),
                provider_id: None,
            }),
        }
    }

    #[test]
    fn should_refuse_a_platform_when_it_is_not_a_platform_id() {
        for platform in ["", "Modrinth"] {
            let result = EditSettings::try_from(edit(platform));

            assert!(matches!(
                result,
                Err(SettingsError::InvalidPlatformProvider {
                    platform: ref got,
                    reason: ProviderIdError::InvalidPart(_),
                }) if got == platform
            ));
        }
    }

    #[test]
    fn should_refuse_zero_concurrent_downloads() {
        let mut dto = edit("modrinth");
        dto.max_concurrent_downloads = Some(0);

        let result = EditSettings::try_from(dto);

        assert!(matches!(
            result,
            Err(SettingsError::InvalidMaxConcurrentDownloads)
        ));
    }

    #[test]
    fn should_leave_the_download_limit_alone_when_it_is_absent() {
        let dto: EditSettingsDto = serde_json::from_str("{}").unwrap();

        let result = EditSettings::try_from(dto).unwrap();

        assert!(result.max_concurrent_downloads.is_none());
    }

    #[test]
    fn should_accept_a_platform_when_it_is_a_platform_id() {
        let result = EditSettings::try_from(edit("modrinth")).unwrap();

        assert_eq!(
            result.platform_provider.unwrap().platform.as_str(),
            "modrinth"
        );
    }
}
