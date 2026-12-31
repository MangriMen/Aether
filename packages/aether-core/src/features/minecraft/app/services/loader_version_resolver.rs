use crate::{
    features::minecraft::{
        GameVersion, LoaderVersionPreference, LoaderVersionService, MinecraftDomainError,
        ModLoader, modded,
    },
    shared::request_client::Retries,
};

use super::super::ports::{MetadataStorage, StandsIn};

use std::sync::Arc;

pub struct LoaderVersionResolver {
    metadata_storage: Arc<dyn MetadataStorage>,
}

#[async_trait::async_trait]
impl LoaderVersionService for LoaderVersionResolver {
    async fn resolve(
        &self,
        game_version: &GameVersion,
        loader: &ModLoader,
        loader_version: Option<&LoaderVersionPreference>,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
        self.resolve_build(game_version, *loader, loader_version, false)
            .await
    }

    async fn resolve_for_keeps(
        &self,
        game_version: &GameVersion,
        loader: &ModLoader,
        loader_version: Option<&LoaderVersionPreference>,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
        self.resolve_build(game_version, *loader, loader_version, true)
            .await
    }

    async fn try_get_default(
        &self,
        game_version: &GameVersion,
        loader: &ModLoader,
    ) -> Result<Option<LoaderVersionPreference>, MinecraftDomainError> {
        if matches!(loader, ModLoader::Vanilla) {
            return Ok(None);
        }

        let loader_version_manifest = self
            .metadata_storage
            // The default is stored with the instance: an old list is no answer to fall
            // back on without a full try.
            .get_loader_version_manifest(*loader, Retries::Full, Some(&|_| false))
            .await?;

        let default_preferences = [
            LoaderVersionPreference::Stable,
            LoaderVersionPreference::Latest,
        ];

        for preference in default_preferences {
            if resolve_loader_version(game_version, *loader, &preference, &loader_version_manifest)
                .is_ok()
            {
                return Ok(Some(preference));
            }
        }

        Err(MinecraftDomainError::DefaultLoaderNotFound)
    }
}

impl LoaderVersionResolver {
    pub fn new(metadata_storage: Arc<dyn MetadataStorage>) -> Self {
        Self { metadata_storage }
    }

    async fn resolve_build(
        &self,
        game_version: &GameVersion,
        loader: ModLoader,
        loader_version: Option<&LoaderVersionPreference>,
        for_keeps: bool,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
        if loader == ModLoader::Vanilla {
            return Ok(None);
        }

        let Some(loader_version) = loader_version else {
            return Err(MinecraftDomainError::LoaderVersionRequired);
        };

        // An exact build is the same in any list that has it. Which one is the newest or the
        // newest stable only the source knows: an old list has neither when it is for keeps,
        // and for a mere start the newest list is asked for, briefly.
        let exact = matches!(loader_version, LoaderVersionPreference::Exact(_));
        let has_build = |manifest: &modded::Manifest| {
            exact && resolve_loader_version(game_version, loader, loader_version, manifest).is_ok()
        };
        let stands_in: StandsIn<'_, modded::Manifest> = (exact || for_keeps).then_some(&has_build);

        let loader_version_manifest = self
            .metadata_storage
            .get_loader_version_manifest(loader, Retries::Full, stands_in)
            .await?;

        resolve_loader_version(
            game_version,
            loader,
            loader_version,
            &loader_version_manifest,
        )
    }

    pub async fn resolve(
        &self,
        game_version: &GameVersion,
        loader: &ModLoader,
        loader_version: Option<&LoaderVersionPreference>,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
        LoaderVersionService::resolve(self, game_version, loader, loader_version).await
    }

    pub async fn try_get_default(
        &self,
        game_version: &GameVersion,
        loader: &ModLoader,
    ) -> Result<Option<LoaderVersionPreference>, MinecraftDomainError> {
        LoaderVersionService::try_get_default(self, game_version, loader).await
    }
}

pub(super) fn resolve_loader_version(
    game_version: &str,
    loader: ModLoader,
    loader_version_preference: &LoaderVersionPreference,
    loader_version_manifest: &modded::Manifest,
) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
    if matches!(loader, ModLoader::Vanilla) {
        return Ok(None);
    }

    let found_game_version = loader_version_manifest
        .game_versions
        .iter()
        .find(|x| x.id.replace(modded::DUMMY_REPLACE_STRING, game_version) == game_version)
        .ok_or(MinecraftDomainError::VersionForLoaderNotFound {
            loader_version_preference: loader_version_preference.clone(),
        })?;

    Ok(Some(
        find_loader_version(
            loader_version_manifest
                .loaders_of(found_game_version)
                .ok_or(MinecraftDomainError::VersionForLoaderNotFound {
                    loader_version_preference: loader_version_preference.clone(),
                })?,
            loader_version_preference,
        )
        .cloned()?,
    ))
}

fn find_loader_version<'a>(
    loaders: &'a [modded::LoaderVersion],
    preference: &LoaderVersionPreference,
) -> Result<&'a modded::LoaderVersion, MinecraftDomainError> {
    match preference {
        LoaderVersionPreference::Latest => loaders.first(),
        LoaderVersionPreference::Stable => loaders.iter().find(|x| x.stable),
        LoaderVersionPreference::Exact(id) => loaders.iter().find(|x| x.id == id.as_str()),
    }
    .ok_or(MinecraftDomainError::LoaderNotFound {
        loader_version_preference: preference.clone(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn loader(id: &str, stable: bool) -> modded::LoaderVersion {
        modded::LoaderVersion {
            id: id.to_string(),
            url: format!("https://meta/{id}"),
            stable,
        }
    }

    fn grouped_manifest() -> modded::Manifest {
        modded::Manifest {
            game_versions: vec![
                modded::Version {
                    id: "1.21".to_string(),
                    stable: true,
                    loaders: vec![],
                    version_group: Some("v1".to_string()),
                },
                modded::Version {
                    id: "26.3".to_string(),
                    stable: true,
                    loaders: vec![],
                    version_group: Some("v2".to_string()),
                },
                modded::Version {
                    id: "1.8".to_string(),
                    stable: true,
                    loaders: vec![loader("own", true)],
                    version_group: None,
                },
                modded::Version {
                    id: "1.7".to_string(),
                    stable: true,
                    loaders: vec![],
                    version_group: Some("missing".to_string()),
                },
            ],
            version_groups: vec![
                modded::VersionGroup {
                    id: "v1".to_string(),
                    loaders: vec![loader("0.30.0-beta", false), loader("0.29.0", true)],
                },
                modded::VersionGroup {
                    id: "v2".to_string(),
                    loaders: vec![loader("0.31.0", true)],
                },
            ],
        }
    }

    fn resolve(
        game_version: &str,
        preference: &LoaderVersionPreference,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
        resolve_loader_version(
            game_version,
            ModLoader::Quilt,
            preference,
            &grouped_manifest(),
        )
    }

    #[test]
    fn should_take_loaders_from_the_group_when_a_game_version_has_one() {
        let latest = resolve("1.21", &LoaderVersionPreference::Latest);
        let stable = resolve("1.21", &LoaderVersionPreference::Stable);
        let other_group = resolve("26.3", &LoaderVersionPreference::Latest);

        assert_eq!(latest.unwrap().unwrap().id, "0.30.0-beta");
        assert_eq!(stable.unwrap().unwrap().id, "0.29.0");
        assert_eq!(other_group.unwrap().unwrap().id, "0.31.0");
    }

    #[test]
    fn should_take_own_loaders_when_a_game_version_has_no_group() {
        let resolved = resolve("1.8", &LoaderVersionPreference::Latest);

        assert_eq!(resolved.unwrap().unwrap().id, "own");
    }

    #[test]
    fn should_pick_the_stable_own_loader_when_a_game_version_has_no_group() {
        let manifest = modded::Manifest {
            game_versions: vec![modded::Version {
                id: "1.8".to_string(),
                stable: true,
                loaders: vec![loader("beta", false), loader("release", true)],
                version_group: None,
            }],
            version_groups: vec![],
        };

        let resolved = resolve_loader_version(
            "1.8",
            ModLoader::Quilt,
            &LoaderVersionPreference::Stable,
            &manifest,
        );

        assert_eq!(resolved.unwrap().unwrap().id, "release");
    }

    #[test]
    fn should_fail_when_the_group_of_a_game_version_does_not_exist() {
        let resolved = resolve("1.7", &LoaderVersionPreference::Latest);

        assert!(matches!(
            resolved,
            Err(MinecraftDomainError::VersionForLoaderNotFound { .. })
        ));
    }
}
