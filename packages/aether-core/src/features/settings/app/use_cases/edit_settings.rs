use std::sync::Arc;

use async_trait::async_trait;

use crate::features::settings::{
    Settings, SettingsError, SettingsStorage,
    app::{EditSettings, ports::EditSettingsUseCasePort},
};
use crate::shared::update_action::UpdateAction;

pub struct EditSettingsUseCase {
    settings_storage: Arc<dyn SettingsStorage>,
}

impl EditSettingsUseCase {
    pub fn new(settings_storage: Arc<dyn SettingsStorage>) -> Self {
        Self { settings_storage }
    }
}

#[async_trait]
impl EditSettingsUseCasePort for EditSettingsUseCase {
    async fn execute(&self, edit_settings: EditSettings) -> Result<Settings, SettingsError> {
        edit_settings.validate()?;

        self.settings_storage
            .update_mut(Box::new(move |settings| {
                UpdateAction::from_changed(edit_settings.apply_to(settings))
            }))
            .await
    }
}

#[cfg(test)]
mod tests {
    use rstest::rstest;
    use tokio::sync::Mutex;

    use super::*;
    use crate::features::settings::MaxConcurrentDownloads;
    use crate::features::{
        instance::{InvalidId, PlatformId, ProviderIdError},
        settings::app::EditPlatformProvider,
    };

    struct FixedSettings(Mutex<Settings>);

    #[async_trait]
    impl SettingsStorage for FixedSettings {
        async fn get(&self) -> Result<Settings, SettingsError> {
            Ok(self.0.lock().await.clone())
        }

        async fn upsert(&self, settings: Settings) -> Result<Settings, SettingsError> {
            *self.0.lock().await = settings.clone();
            Ok(settings)
        }

        async fn update_mut(
            &self,
            f: Box<dyn for<'a> FnOnce(&'a mut Settings) -> UpdateAction<()> + Send>,
        ) -> Result<Settings, SettingsError> {
            let mut guard = self.0.lock().await;
            f(&mut guard);
            Ok(guard.clone())
        }
    }

    fn edit(platform: &str, provider_id: &str) -> EditSettings {
        EditSettings {
            max_concurrent_downloads: None,
            platform_provider: Some(EditPlatformProvider {
                platform: PlatformId::try_from(platform).unwrap(),
                provider_id: Some(provider_id.to_owned()),
            }),
        }
    }

    async fn run(edit_settings: EditSettings) -> (Result<Settings, SettingsError>, Settings) {
        let storage = Arc::new(FixedSettings(Mutex::new(Settings::default())));
        let result = EditSettingsUseCase::new(storage.clone())
            .execute(edit_settings)
            .await;
        let stored = storage.get().await.unwrap();
        (result, stored)
    }

    #[tokio::test]
    async fn should_keep_the_download_limit_when_the_edit_does_not_carry_it() {
        let limit = MaxConcurrentDownloads::new(3).unwrap();
        let mut settings = Settings::default();
        settings.set_max_concurrent_downloads(limit);
        let storage = Arc::new(FixedSettings(Mutex::new(settings)));

        EditSettingsUseCase::new(storage.clone())
            .execute(edit("curseforge", "cf-plugin#curseforge"))
            .await
            .unwrap();

        assert_eq!(
            storage.get().await.unwrap().max_concurrent_downloads(),
            limit
        );
    }

    #[rstest]
    #[case::malformed_provider_id(
        "curseforge",
        "not a provider id",
        ProviderIdError::Format("not a provider id".to_owned())
    )]
    #[case::part_is_not_an_id(
        "curseforge",
        "Bad Id#cap",
        ProviderIdError::InvalidPart(InvalidId { kind: "plugin", value: "Bad Id".to_owned() })
    )]
    #[tokio::test]
    async fn should_refuse_a_provider_choice_when_it_is_invalid(
        #[case] platform: &str,
        #[case] provider_id: &str,
        #[case] expected: ProviderIdError,
    ) {
        let (result, stored) = run(edit(platform, provider_id)).await;

        assert!(matches!(
            result,
            Err(SettingsError::InvalidPlatformProvider { platform: ref got, ref reason })
                if got == platform && *reason == expected
        ));
        assert!(stored.platform_providers().is_empty());
    }

    #[tokio::test]
    async fn should_save_a_provider_choice_when_it_is_valid() {
        let (result, stored) = run(edit("curseforge", "cf-plugin#curseforge")).await;

        assert!(result.is_ok());
        assert_eq!(
            stored
                .platform_providers()
                .get(&PlatformId::from_static("curseforge"))
                .map(String::as_str),
            Some("cf-plugin#curseforge")
        );
    }
}
