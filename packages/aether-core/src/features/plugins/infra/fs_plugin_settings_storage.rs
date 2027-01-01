use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;

use crate::{
    features::{
        instance::PluginId,
        plugins::{PluginError, PluginSettings, PluginSettingsEditor, PluginSettingsStorage},
        settings::LocationInfo,
    },
    shared::io::{
        domain::IoError,
        infra::{read_async, read_toml_async, write_replacing_async},
    },
};

use super::{
    PluginSettingsV1,
    plugin_settings_text::{with_settings, without_access},
};

pub struct FsPluginSettingsStorage {
    location_info: Arc<LocationInfo>,
}

impl FsPluginSettingsStorage {
    pub async fn read<T>(&self, path: &Path) -> Result<Option<T>, PluginError>
    where
        T: serde::de::DeserializeOwned,
    {
        if !path.exists() {
            return Ok(None);
        }

        let value = read_toml_async::<T>(path).await?;

        Ok(Some(value))
    }

    async fn write_text(&self, plugin_id: &PluginId, text: String) -> Result<(), PluginError> {
        let path = self.get_plugin_settings_path(plugin_id);
        Ok(write_replacing_async(&path, text.into_bytes()).await?)
    }
}

impl FsPluginSettingsStorage {
    pub fn new(location_info: Arc<LocationInfo>) -> Self {
        Self { location_info }
    }

    fn get_plugin_settings_path(&self, plugin_id: &PluginId) -> PathBuf {
        self.location_info.plugin_settings(plugin_id)
    }
}

async fn read_text(path: &Path) -> Result<String, IoError> {
    String::from_utf8(read_async(path).await?)
        .map_err(|err| IoError::DeserializationError(err.to_string()))
}

/// `text` changed to give `settings`, or the settings alone when there is no text or it cannot be
/// changed so.
fn edited_text(
    plugin_id: &PluginId,
    text: Option<&str>,
    settings: &PluginSettings,
) -> Result<String, IoError> {
    if let Some(text) = text {
        match with_settings(text, settings) {
            Ok(edited) => return Ok(edited),
            Err(err) => tracing::warn!(
                "Settings of plugin '{plugin_id}' are written anew, without the comments and \
                 unknown keys the file had: {err}"
            ),
        }
    }

    toml::to_string(&PluginSettingsV1::from(settings.clone()))
        .map_err(|err| IoError::SerializationError(err.to_string()))
}

#[async_trait]
impl PluginSettingsStorage for FsPluginSettingsStorage {
    async fn get(&self, plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        let dto: Option<PluginSettingsV1> =
            self.read(&self.get_plugin_settings_path(plugin_id)).await?;
        Ok(dto.map(PluginSettings::from))
    }

    async fn upsert(
        &self,
        plugin_id: &PluginId,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        let text = self.get_text(plugin_id).await;
        let edited = edited_text(plugin_id, text.as_deref(), settings)?;
        if text.as_ref() == Some(&edited) {
            return Ok(());
        }
        self.write_text(plugin_id, edited).await
    }

    async fn get_text(&self, plugin_id: &PluginId) -> Option<String> {
        read_text(&self.get_plugin_settings_path(plugin_id))
            .await
            .ok()
    }

    async fn upsert_over(
        &self,
        plugin_id: &PluginId,
        text: Option<&str>,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        self.write_text(plugin_id, edited_text(plugin_id, text, settings)?)
            .await
    }
}

#[async_trait]
impl PluginSettingsEditor for FsPluginSettingsStorage {
    async fn withdraw_access(
        &self,
        plugin_id: &PluginId,
        withdrawn: &PluginSettings,
        agreed: &PluginSettings,
    ) -> Result<(), PluginError> {
        let path = self.get_plugin_settings_path(plugin_id);
        let text = read_text(&path).await?;
        let edited = without_access(&text, withdrawn, agreed)?;

        self.write_text(plugin_id, edited).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::plugins::{CommandApproval, CommandIdentity, partition_mountable};

    fn storage_with_file(
        text: &str,
    ) -> (
        tempfile::TempDir,
        FsPluginSettingsStorage,
        PluginId,
        PathBuf,
    ) {
        let root = tempfile::tempdir().unwrap();
        let storage = FsPluginSettingsStorage::new(Arc::new(LocationInfo::new(
            root.path().join("settings"),
            root.path().join("config"),
        )));
        let plugin_id = PluginId::from_static("packwiz");
        let file = storage.get_plugin_settings_path(&plugin_id);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(&file, text).unwrap();
        (root, storage, plugin_id, file)
    }

    #[tokio::test]
    async fn should_keep_a_bad_folder_in_the_file_when_an_unrelated_upsert_is_saved() {
        let root = tempfile::tempdir().unwrap();
        let storage = FsPluginSettingsStorage::new(Arc::new(LocationInfo::new(
            root.path().join("settings"),
            root.path().join("config"),
        )));
        let plugin_id = PluginId::from_static("packwiz");
        let file = storage.get_plugin_settings_path(&plugin_id);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        let good = root.path().join("good");
        std::fs::create_dir_all(&good).unwrap();
        std::fs::write(
            &file,
            format!(
                "allowedHosts = []\nallowedPaths = [\n  {{ host = {good:?}, plugin = \"/good\" }},\n  \
                 {{ host = \"/home/u/a\", plugin = \"/cache\", readOnly = false }},\n]\n"
            ),
        )
        .unwrap();

        let mut settings = storage.get(&plugin_id).await.unwrap().unwrap();
        settings.allowed_hosts.push("example.com".to_owned());
        storage.upsert(&plugin_id, &settings).await.unwrap();

        let reread = storage.get(&plugin_id).await.unwrap().unwrap();
        assert_eq!(reread.allowed_hosts, ["example.com"]);
        assert_eq!(reread.allowed_paths.len(), 1);
        assert_eq!(reread.ignored_paths.len(), 1);
        assert_eq!(reread.ignored_paths[0].path.host, "/home/u/a");
        assert_eq!(reread.ignored_paths[0].path.plugin, "/cache");
        assert!(!reread.ignored_paths[0].path.read_only);

        // The ignored entry is kept, not granted: only the valid folder is mounted.
        let (mountable, _) = partition_mountable(&reread.allowed_paths, &[], &[]);
        assert_eq!(mountable.len(), 1);
        assert_eq!(mountable[0].plugin.as_str(), "/good");
    }

    /// Two entries of one folder in another order cannot be had by adding and removing.
    #[tokio::test]
    async fn should_write_the_file_anew_when_it_cannot_be_changed_in_place() {
        let (_root, storage, plugin_id, file) = storage_with_file(
            "# mine\nallowedHosts = [\"evil.example.com\"]\nallowedPaths = [[\"C:/a\", \"/first\"], [\"C:/a\", \"/second\"]]\n",
        );

        let mut settings = storage.get(&plugin_id).await.unwrap().unwrap();
        settings.allowed_hosts.clear();
        settings.allowed_paths.reverse();
        storage.upsert(&plugin_id, &settings).await.unwrap();

        let text = std::fs::read_to_string(&file).unwrap();
        let written = toml::to_string(&PluginSettingsV1::from(settings)).unwrap();
        assert_eq!(text, written);
    }

    #[tokio::test]
    async fn should_not_change_the_file_when_the_same_settings_are_saved_again() {
        let text = "\u{feff}# mine\r\nallowedPaths = [ [\"C:/a\", \"/a\"] ,\n]\nallowedHosts=['a.example.com']\nmyOwnKey = 1";
        let (_root, storage, plugin_id, file) = storage_with_file(text);

        let settings = storage.get(&plugin_id).await.unwrap().unwrap();
        storage.upsert(&plugin_id, &settings).await.unwrap();

        assert_eq!(std::fs::read_to_string(&file).unwrap(), text);
    }

    #[tokio::test]
    async fn should_keep_command_approvals_when_the_settings_are_saved_and_read_again() {
        let root = tempfile::tempdir().unwrap();
        let storage = FsPluginSettingsStorage::new(Arc::new(LocationInfo::new(
            root.path().join("settings"),
            root.path().join("config"),
        )));
        let plugin_id = PluginId::from_static("packwiz");
        let mut settings = PluginSettings::default();
        settings.command_approvals.push(CommandApproval {
            identity: CommandIdentity {
                jar_sha256: "ab".repeat(32),
                jvm_options: vec!["-Xmx1G".to_owned()],
                command_sha256: "ef".repeat(32),
                files_sha256: "01".repeat(32),
            },
            plugin_sha256: "cd".repeat(32),
            jar: "/cache/installer.jar".to_owned(),
            current_dir: "C:/pack".to_owned(),
            approved_at: chrono::DateTime::from_timestamp(1_700_000_000, 0).unwrap(),
        });

        storage.upsert(&plugin_id, &settings).await.unwrap();
        let reread = storage.get(&plugin_id).await.unwrap().unwrap();

        assert_eq!(reread.command_approvals, settings.command_approvals);
        let text = std::fs::read_to_string(storage.get_plugin_settings_path(&plugin_id)).unwrap();
        assert!(text.contains("[[commandApprovals]]"), "{text}");
    }

    #[tokio::test]
    async fn should_not_write_a_command_approvals_table_when_there_are_none() {
        let root = tempfile::tempdir().unwrap();
        let storage = FsPluginSettingsStorage::new(Arc::new(LocationInfo::new(
            root.path().join("settings"),
            root.path().join("config"),
        )));
        let plugin_id = PluginId::from_static("packwiz");

        storage
            .upsert(&plugin_id, &PluginSettings::default())
            .await
            .unwrap();

        let text = std::fs::read_to_string(storage.get_plugin_settings_path(&plugin_id)).unwrap();
        assert!(!text.contains("commandApprovals"), "{text}");
        assert!(!text.contains("localHosts"), "{text}");
    }

    #[tokio::test]
    async fn should_keep_local_hosts_and_drop_one_it_did_not_write_when_read_again() {
        let root = tempfile::tempdir().unwrap();
        let storage = FsPluginSettingsStorage::new(Arc::new(LocationInfo::new(
            root.path().join("settings"),
            root.path().join("config"),
        )));
        let plugin_id = PluginId::from_static("packwiz");
        let file = storage.get_plugin_settings_path(&plugin_id);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(
            &file,
            "allowedHosts = []\nallowedPaths = []\n\
             localHosts = [\"192.168.1.10:8080\", \"*.lan\", \"[::1]\", \"8.8.8.8\"]\n",
        )
        .unwrap();

        let settings = storage.get(&plugin_id).await.unwrap().unwrap();
        let local_hosts: Vec<String> = settings
            .local_hosts
            .iter()
            .map(ToString::to_string)
            .collect();
        assert_eq!(local_hosts, ["192.168.1.10:8080", "[::1]"]);

        storage.upsert(&plugin_id, &settings).await.unwrap();
        let text = std::fs::read_to_string(&file).unwrap();
        assert!(
            text.contains(r#"localHosts = ["192.168.1.10:8080", "[::1]"]"#),
            "{text}"
        );
    }
}
