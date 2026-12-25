use std::collections::HashMap;

use aether_core::features::{
    instance::{PlatformId, ProviderId, ProviderIdError},
    settings::{
        EditPlatformProvider, EditSettings, MaxConcurrentDownloads, Settings, SettingsError,
    },
};
use serde::{Deserialize, Serialize};
use serde_with::{DisplayFromStr, serde_as};
use specta::Type;

use crate::features::instance::infra::ProviderIdDto;

#[serde_as]
#[derive(Debug, Serialize, Deserialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct SettingsDto {
    #[specta(type = String)]
    #[serde_as(as = "DisplayFromStr")]
    max_concurrent_downloads: usize,

    /// Platform → the provider chosen to serve it. `None` is a stored choice that cannot be
    /// read: it still counts as a choice, so it is reported rather than left out.
    platform_providers: HashMap<String, Option<ProviderIdDto>>,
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
    pub provider_id: Option<ProviderIdDto>,
}

impl From<Settings> for SettingsDto {
    fn from(value: Settings) -> Self {
        Self {
            max_concurrent_downloads: value.max_concurrent_downloads().get(),
            platform_providers: value
                .platform_providers()
                .iter()
                .map(|(platform, provider)| {
                    let provider = provider
                        .parse::<ProviderId>()
                        .inspect_err(|err| {
                            tracing::warn!(
                                "Unreadable provider choice for platform \"{platform}\": {err}"
                            );
                        })
                        .ok()
                        .map(ProviderIdDto::from);
                    (platform.to_string(), provider)
                })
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
                let invalid = |err| SettingsError::InvalidPlatformProvider {
                    platform: choice.platform.clone(),
                    reason: ProviderIdError::InvalidPart(err),
                };
                let platform = PlatformId::try_from(choice.platform.as_str()).map_err(invalid)?;
                let provider_id = choice
                    .provider_id
                    .map(|id| ProviderId::from_parts(&id.plugin_id, &id.capability_id))
                    .transpose()
                    .map_err(invalid)?;
                Ok::<_, SettingsError>(EditPlatformProvider {
                    platform,
                    provider_id,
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

    fn provider(plugin_id: &str, capability_id: &str) -> ProviderIdDto {
        ProviderIdDto {
            plugin_id: plugin_id.to_owned(),
            capability_id: capability_id.to_owned(),
        }
    }

    #[test]
    fn should_refuse_a_provider_when_a_part_is_not_an_id() {
        for (plugin_id, capability_id) in [("Bad Id", "cap"), ("plugin", "a#b"), ("", "cap")] {
            let mut dto = edit("curseforge");
            dto.platform_provider.as_mut().unwrap().provider_id =
                Some(provider(plugin_id, capability_id));

            let result = EditSettings::try_from(dto);

            assert!(matches!(
                result,
                Err(SettingsError::InvalidPlatformProvider {
                    platform: ref got,
                    reason: ProviderIdError::InvalidPart(_),
                }) if got == "curseforge"
            ));
        }
    }

    #[test]
    fn should_report_an_unreadable_stored_choice_as_none() {
        let settings = Settings::default().with_platform_providers(HashMap::from([
            (PlatformId::from_static("curseforge"), "broken".to_owned()),
            (PlatformId::from_static("modrinth"), "plugin#cap".to_owned()),
        ]));

        let dto = SettingsDto::from(settings);

        assert_eq!(
            dto.platform_providers,
            HashMap::from([
                ("curseforge".to_owned(), None),
                ("modrinth".to_owned(), Some(provider("plugin", "cap"))),
            ])
        );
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
