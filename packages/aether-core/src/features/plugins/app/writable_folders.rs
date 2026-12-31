use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use tokio::sync::Mutex;

use crate::features::{
    instance::PluginId,
    plugins::{
        AllowedPath, AllowedPathRejection, PluginError, PluginRegistry, PluginSettingsStorage,
        core_folders, leads_out_of_bounds, partition_mountable, writable_folders,
    },
    settings::LocationInfo,
};

use super::ports::WritableFolderStorage;

/// Knows where any plugin may have left a link, so that a folder reached through one is not taken
/// for the folder the user gave.
///
/// The settings alone do not tell: a link stays when the plugin loses the folder it is in or is
/// removed, and a running plugin keeps its folders until it stops, whatever is saved meanwhile.
/// So every folder a plugin was ever loaded with to write to is remembered for good. The record
/// begins with the folders all installed plugins had by then: earlier launchers kept none.
pub(crate) struct WritableFolders {
    plugin_registry: Arc<PluginRegistry>,
    /// As they are on disk: earlier launchers gave plugins folders without asking, so the user
    /// may not have agreed to what a plugin has already written to.
    plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
    storage: Arc<dyn WritableFolderStorage>,
    location_info: Arc<LocationInfo>,
    /// Held while the record is changed: it is saved whole.
    record: Mutex<()>,
}

impl WritableFolders {
    pub(crate) fn new(
        plugin_registry: Arc<PluginRegistry>,
        plugin_settings_storage: Arc<dyn PluginSettingsStorage>,
        storage: Arc<dyn WritableFolderStorage>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            plugin_registry,
            plugin_settings_storage,
            storage,
            location_info,
            record: Mutex::new(()),
        }
    }

    /// The host folders some plugin can write to by its settings, or could once, and the caches
    /// every plugin has. `plugin_id` is the one a folder is checked for.
    pub(crate) async fn all(&self, plugin_id: &PluginId) -> Result<Vec<PathBuf>, PluginError> {
        let core_folders = core_folders(&self.location_info, plugin_id);
        let remembered = self.storage.load().await?.unwrap_or_default();
        let mut folders = remembered.into_iter().collect::<Vec<_>>();
        folders.retain(|folder| !leads_out_of_bounds(folder, &core_folders));
        folders.push(self.location_info.plugin_caches_dir());
        folders.extend(self.in_settings().await);

        Ok(folders)
    }

    /// Those of a plugin's `folders` it does not get, as the way to them goes through a link a
    /// plugin may have made.
    pub(super) async fn behind_links(
        &self,
        plugin_id: &PluginId,
        folders: &[AllowedPath],
    ) -> Result<Vec<AllowedPath>, PluginError> {
        if folders.is_empty() {
            return Ok(Vec::new());
        }

        let core_folders = core_folders(&self.location_info, plugin_id);
        let writable = self.all(plugin_id).await?;
        let (_, refused) = partition_mountable(folders, &core_folders, &writable);
        Ok(refused
            .into_iter()
            .filter(|(_, reason)| *reason == AllowedPathRejection::HostLinkReplaceable)
            .map(|(path, _)| path.clone())
            .collect())
    }

    async fn in_settings(&self) -> Vec<PathBuf> {
        let mut folders = Vec::new();
        for plugin_id in self.plugin_registry.get_ids() {
            match self.plugin_settings_storage.get(&plugin_id).await {
                Ok(settings) => folders.extend(writable_folders(
                    &settings.unwrap_or_default().allowed_paths,
                    &core_folders(&self.location_info, &plugin_id),
                )),
                // A plugin does not load with them, and one broken file must not keep every other
                // plugin from its folders.
                Err(err) => tracing::warn!(
                    "Could not read which folders plugin '{plugin_id}' may write to: {err}"
                ),
            }
        }

        folders
    }

    /// Begins the record if there is none. Once the installed plugins are known, and before the
    /// user can take a folder from one or remove it.
    pub(crate) async fn begin(&self) -> Result<(), PluginError> {
        self.remember(&[]).await
    }

    /// Remembers those of `mounted` that a plugin is about to get to write to. Before it gets
    /// them: what is not remembered cannot be told from the user's own later.
    pub(crate) async fn remember(&self, mounted: &[&AllowedPath]) -> Result<(), PluginError> {
        let writable = mounted
            .iter()
            .filter(|path| !path.read_only)
            .map(|path| real_path(Path::new(&path.host)));

        let _record = self.record.lock().await;
        let saved = self.storage.load().await?;
        let mut known = if let Some(known) = &saved {
            known.clone()
        } else {
            let had = self.in_settings().await;
            had.iter().map(|folder| real_path(folder)).collect()
        };
        known.extend(writable);

        if saved.as_ref() == Some(&known) {
            return Ok(());
        }
        self.storage.save(&known).await
    }
}

/// Where `folder` really is: a link of the user's on the way may lead elsewhere later.
fn real_path(folder: &Path) -> PathBuf {
    dunce::canonicalize(folder).unwrap_or_else(|_| folder.to_path_buf())
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::*;
    use crate::features::{
        events::test_support::NoOpEmitter,
        plugins::test_support::{MemoryWritableFolders, NoPluginSettings},
    };
    use crate::test_support::link_dir;

    fn folders(storage: &Arc<MemoryWritableFolders>) -> WritableFolders {
        WritableFolders::new(
            Arc::new(PluginRegistry::new(Arc::new(NoOpEmitter))),
            Arc::new(NoPluginSettings),
            Arc::clone(storage) as Arc<dyn WritableFolderStorage>,
            Arc::new(LocationInfo::new("settings".into(), "config".into())),
        )
    }

    #[tokio::test]
    async fn should_remember_only_the_folders_a_plugin_may_write_to() {
        let root = tempfile::tempdir().unwrap();
        let (read, written) = (root.path().join("read"), root.path().join("written"));
        std::fs::create_dir_all(&read).unwrap();
        std::fs::create_dir_all(&written).unwrap();
        let to_read = AllowedPath::read_only_folder(&read).unwrap();
        let to_write = AllowedPath {
            read_only: false,
            ..AllowedPath::read_only_folder(&written).unwrap()
        };
        let storage = Arc::default();

        folders(&storage)
            .remember(&[&to_read, &to_write])
            .await
            .unwrap();

        // Another launcher run, with no plugin left in it.
        let all = folders(&storage)
            .all(&PluginId::from_static("other"))
            .await
            .unwrap();
        assert!(all.contains(&dunce::canonicalize(&written).unwrap()));
        assert!(!all.contains(&dunce::canonicalize(&read).unwrap()));
    }

    /// Else one plugin could have every link of the user's refused to all of them, for good.
    #[tokio::test]
    async fn should_leave_out_a_remembered_folder_when_it_became_a_link_to_the_root() {
        let root = tempfile::tempdir().unwrap();
        let outer = dunce::canonicalize(root.path()).unwrap();
        let inner = outer.join("inner");
        link_dir(outer.ancestors().last().unwrap(), &inner);
        let storage = Arc::new(MemoryWritableFolders(std::sync::Mutex::new(Some(
            BTreeSet::from([outer.clone(), inner.clone()]),
        ))));

        let all = folders(&storage)
            .all(&PluginId::from_static("other"))
            .await
            .unwrap();

        assert!(all.contains(&outer));
        assert!(!all.contains(&inner));
    }

    #[tokio::test]
    async fn should_count_the_caches_of_plugins_when_no_plugin_was_given_a_folder() {
        let all = folders(&Arc::default())
            .all(&PluginId::from_static("other"))
            .await
            .unwrap();

        let cache = LocationInfo::new("settings".into(), "config".into())
            .plugin_cache_dir(&PluginId::from_static("any"));
        assert_eq!(all, [cache.parent().unwrap()]);
    }
}
