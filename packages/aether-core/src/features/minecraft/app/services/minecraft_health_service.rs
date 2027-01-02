use std::{path::Path, sync::Arc};

use async_trait::async_trait;

use crate::{
    features::{
        java::{JavaPath, JavaQueryService},
        minecraft::{
            GameVersion, LoaderVersionPreference, LoaderVersionService, MinecraftApplicationError,
            MinecraftDownloader, MinecraftHealthService, ModLoader, VersionManifestService,
            get_compatible_java_version, library_path, parse_rules, resolve_minecraft_version,
            vanilla, version_jar_name,
        },
        settings::LocationInfo,
    },
    shared::request_client::Retries,
};

#[derive(Debug, Clone)]
pub struct MinecraftHealthParams {
    pub game_version: GameVersion,
    pub loader: ModLoader,
    pub loader_version: Option<LoaderVersionPreference>,
    pub java_path: Option<JavaPath>,
}

pub struct MinecraftFileHealthService {
    loader_version_resolver: Arc<dyn LoaderVersionService>,
    get_version_manifest_use_case: Arc<dyn VersionManifestService>,
    minecraft_downloader: Arc<dyn MinecraftDownloader>,
    get_java_use_case: Arc<dyn JavaQueryService>,
    location_info: Arc<LocationInfo>,
}

impl MinecraftFileHealthService {
    pub fn new(
        loader_version_resolver: Arc<dyn LoaderVersionService>,
        get_version_manifest_use_case: Arc<dyn VersionManifestService>,
        minecraft_downloader: Arc<dyn MinecraftDownloader>,
        get_java_use_case: Arc<dyn JavaQueryService>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            loader_version_resolver,
            get_version_manifest_use_case,
            minecraft_downloader,
            get_java_use_case,
            location_info,
        }
    }
}

#[async_trait]
impl MinecraftHealthService for MinecraftFileHealthService {
    async fn verify_files(
        &self,
        params: MinecraftHealthParams,
    ) -> Result<bool, MinecraftApplicationError> {
        let MinecraftHealthParams {
            game_version,
            loader,
            loader_version,
            java_path,
        } = params;

        // --- Step 1: Resolve version manifest (from cache) ---
        let version_manifest = self
            .get_version_manifest_use_case
            .execute(Retries::Full, Some(&game_version))
            .await?;
        let (version, minecraft_updated) =
            resolve_minecraft_version(&game_version, &version_manifest)?;

        // --- Step 2: Resolve loader version (from cache) ---
        let loader_version = self
            .loader_version_resolver
            .resolve(&game_version, &loader, loader_version.as_ref())
            .await?;

        let version_jar = version_jar_name(
            &version.id,
            loader_version.as_ref().map(|it| it.id.as_str()),
        )?;

        // --- Step 3: Fetch version info (from cache or network) ---
        // If offline, return Ok(true) to skip check rather than crash
        let Ok(version_info) = self
            .minecraft_downloader
            .get_version_info(&version, loader_version.as_ref(), None, None)
            .await
        else {
            return Ok(true);
        };

        // --- Step 4: Check Java binary ---
        let java_ok = if let Some(java_path) = java_path.as_ref() {
            java_path.as_path().exists()
        } else {
            let compatible_version = get_compatible_java_version(&version_info);
            match self.get_java_use_case.execute(compatible_version).await {
                Ok(java) => Path::new(java.path()).exists(),
                Err(_) => false,
            }
        };

        if !java_ok {
            return Ok(false);
        }

        // --- Step 5: Check client.jar ---
        let client_path = self.location_info.version_jar_path(&version_jar);

        if !client_path.exists() {
            return Ok(false);
        }

        // --- Step 6: Check every library (with rules filtering) ---
        let libraries_dir = self.location_info.libraries_dir();
        let java_arch = "unknown"; // conservative — matches most rules

        for library in &version_info.libraries {
            if !should_check_library(library, java_arch, minecraft_updated) {
                continue;
            }

            // A coordinate that cannot be a path is for the install to report.
            let Ok(lib_path_part) = library_path(&library.name) else {
                continue;
            };

            let lib_path = libraries_dir.join(&lib_path_part);
            if !lib_path.exists() {
                return Ok(false);
            }
        }

        // --- Step 7: Check asset index exists ---
        let index_path = self
            .location_info
            .assets_index_dir()
            .join(format!("{}.json", version_info.asset_index.id));

        if !index_path.exists() {
            return Ok(false);
        }

        // The game is given this directory, and the launch fails without it.
        if version_info.assets_layout() == vanilla::AssetsLayout::SharedNames
            && !self.location_info.legacy_assets_dir().exists()
        {
            return Ok(false);
        }

        // --- Step 8: Check the log config the version names ---
        // Installs from before it was downloaded are brought up to date this way.
        if let Some((_, file)) = version_info.client_log_config()
            && !self
                .location_info
                .log_config_path(&file.id)
                .is_some_and(|path| path.exists())
        {
            return Ok(false);
        }

        Ok(true)
    }
}

/// Mirrors the filtering logic from `LibrariesService::should_download_library`
/// to avoid checking irrelevant libraries (e.g. native-only on wrong OS).
fn should_check_library(
    library: &vanilla::Library,
    java_arch: &str,
    minecraft_updated: bool,
) -> bool {
    if let Some(rules) = &library.rules
        && !parse_rules(rules, java_arch, minecraft_updated)
    {
        return false;
    }

    // A natives-only library has no main jar to look for.
    library.downloadable && !library.is_natives_only()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn library(json: serde_json::Value) -> vanilla::Library {
        serde_json::from_value(json).unwrap()
    }

    #[test]
    fn should_not_check_the_jar_of_a_natives_only_library() {
        let natives_only = library(serde_json::json!({
            "name": "g:natives:1",
            "natives": { "linux": "natives-linux" },
            "downloads": { "classifiers": {
                "natives-linux": { "path": "n.jar", "sha1": "0", "size": 3, "url": "https://x/n.jar" }
            } }
        }));
        assert!(!should_check_library(&natives_only, "x64", true));

        let plain = library(serde_json::json!({ "name": "g:a:1" }));
        assert!(should_check_library(&plain, "x64", true));
    }
}
