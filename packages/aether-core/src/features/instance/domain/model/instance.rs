use chrono::{DateTime, Utc};

use crate::{
    features::{
        instance::InstanceSnapshot,
        java::JavaPath,
        minecraft::{GameVersion, LoaderVersionPreference, ModLoader},
        settings::{Hooks, MemorySettings, WindowSettings},
    },
    shared::overridable::domain::Overridable,
};

use super::{InstanceId, InstanceInstallStage, InstanceName, PackInfo, PendingPack};

#[derive(Debug, Clone)]
pub struct Instance {
    id: InstanceId,

    name: InstanceName,
    icon_path: Option<String>,
    /// The number its cube is drawn from; `None` when that is the id.
    cube_seed: Option<u32>,

    pub install_stage: InstanceInstallStage,

    // Metadata
    pub game_version: GameVersion,
    pub loader: ModLoader,
    pub loader_version: Option<LoaderVersionPreference>,

    // Launch arguments
    pub java_path: Overridable<String>,
    pub launch_args: Overridable<Vec<String>>,
    pub env_vars: Overridable<Vec<(String, String)>>,

    // Runtime settings
    pub memory: Overridable<MemorySettings>,

    // Window settings
    pub window: Overridable<WindowSettings>,

    // Timestamps
    pub created: DateTime<Utc>,
    pub modified: DateTime<Utc>,
    pub last_played: Option<DateTime<Utc>>,

    // Stats
    pub time_played: u64,
    pub recent_time_played: u64,

    // Hooks
    pub hooks: Overridable<Hooks>,

    pub pack_info: Option<PackInfo>,
    /// Set while the pack is still to be delivered; see [`PendingPack`].
    pub pending_pack: Option<PendingPack>,
}

impl Instance {
    /// Everything the instance is made of is in place, its pack included.
    pub fn mark_installed(&mut self) {
        self.install_stage = InstanceInstallStage::Installed;
        self.pending_pack = None;
    }

    pub fn id(&self) -> &InstanceId {
        &self.id
    }

    pub fn name(&self) -> &InstanceName {
        &self.name
    }

    pub fn icon_path(&self) -> Option<&str> {
        self.icon_path.as_deref()
    }

    pub fn cube_seed(&self) -> Option<u32> {
        self.cube_seed
    }

    pub fn rename(&mut self, new_name: InstanceName) -> bool {
        if self.name == new_name {
            return false;
        }

        self.name = new_name;
        self.mark_modified();

        true
    }

    pub fn set_icon(&mut self, icon_id: Option<String>) {
        self.icon_path = icon_id;
        self.mark_modified();
    }

    pub fn set_cube_seed(&mut self, cube_seed: u32) -> bool {
        if self.cube_seed == Some(cube_seed) {
            return false;
        }

        self.cube_seed = Some(cube_seed);
        self.mark_modified();

        true
    }

    fn mark_modified(&mut self) {
        self.modified = Utc::now();
    }

    pub fn update_java_path_active(&mut self, is_active: bool) -> bool {
        if self.java_path.is_active != is_active {
            self.java_path.is_active = is_active;
            return true;
        }
        false
    }

    /// `None` clears the path.
    pub fn update_java_path_data(&mut self, path: Option<JavaPath>) -> bool {
        let data = path.map_or_default(String::from);
        if self.java_path.data != data {
            self.java_path.data = data;
            return true;
        }
        false
    }

    /// The Java runtime this instance is set to use instead of the one its game needs: the path
    /// when the override is on and holds a usable path. A stored path that is not a [`JavaPath`]
    /// (the file was edited by hand) is ignored with a warning.
    pub fn java_path_override(&self) -> Option<JavaPath> {
        if !self.java_path.is_active || self.java_path.data.is_empty() {
            return None;
        }
        match JavaPath::parse(&self.java_path.data) {
            Ok(path) => Some(path),
            Err(err) => {
                tracing::warn!(
                    instance = %self.id,
                    error = %err,
                    "Ignoring the Java path of the instance"
                );
                None
            }
        }
    }

    pub fn update_launch_args_active(&mut self, is_active: bool) -> bool {
        if self.launch_args.is_active != is_active {
            self.launch_args.is_active = is_active;
            return true;
        }
        false
    }

    pub fn update_launch_args_data(&mut self, data: Vec<String>) -> bool {
        if self.launch_args.data != data {
            self.launch_args.data = data;
            return true;
        }
        false
    }

    pub fn update_env_vars_active(&mut self, is_active: bool) -> bool {
        if self.env_vars.is_active != is_active {
            self.env_vars.is_active = is_active;
            return true;
        }
        false
    }

    pub fn update_env_vars_data(&mut self, data: Vec<(String, String)>) -> bool {
        if self.env_vars.data != data {
            self.env_vars.data = data;
            return true;
        }
        false
    }

    pub fn update_memory_active(&mut self, is_active: bool) -> bool {
        if self.memory.is_active != is_active {
            self.memory.is_active = is_active;
            return true;
        }
        false
    }

    pub fn update_memory_data(&mut self, data: MemorySettings) -> bool {
        if self.memory.data != data {
            self.memory.data = data;
            return true;
        }
        false
    }

    pub fn update_window_active(&mut self, is_active: bool) -> bool {
        if self.window.is_active != is_active {
            self.window.is_active = is_active;
            return true;
        }
        false
    }

    pub fn update_window_data(&mut self, data: WindowSettings) -> bool {
        if self.window.data != data {
            self.window.data = data;
            return true;
        }
        false
    }

    pub fn update_hooks_active(&mut self, is_active: bool) -> bool {
        if self.hooks.is_active != is_active {
            self.hooks.is_active = is_active;
            return true;
        }
        false
    }

    // Помнишь, мы перенесли update_hooks внутрь самих Hooks?
    // Теперь это просто проброс чистого метода
    pub fn update_hooks_data(
        &mut self,
        pre_launch: Option<String>,
        wrapper: Option<String>,
        post_exit: Option<String>,
    ) -> bool {
        self.hooks.data.update_hooks(pre_launch, wrapper, post_exit)
    }

    pub fn from_snapshot(snapshot: InstanceSnapshot) -> Self {
        Self {
            id: snapshot.id,

            name: snapshot.name,

            icon_path: snapshot.icon_path,
            cube_seed: snapshot.cube_seed,

            install_stage: snapshot.install_stage,

            game_version: snapshot.game_version,
            loader: snapshot.loader,
            loader_version: snapshot.loader_version,

            java_path: snapshot.java_path,
            launch_args: snapshot.launch_args,
            env_vars: snapshot.env_vars,

            memory: snapshot.memory,

            window: snapshot.window,

            created: snapshot.created,
            modified: snapshot.modified,
            last_played: snapshot.last_played,

            time_played: snapshot.time_played,
            recent_time_played: snapshot.recent_time_played,

            hooks: snapshot.hooks,

            pack_info: snapshot.pack_info,
            pending_pack: snapshot.pending_pack,
        }
    }

    pub fn snapshot(&self) -> InstanceSnapshot {
        InstanceSnapshot {
            id: self.id.clone(),

            name: self.name.clone(),

            icon_path: self.icon_path.clone(),
            cube_seed: self.cube_seed,

            install_stage: self.install_stage,

            game_version: self.game_version.clone(),
            loader: self.loader,
            loader_version: self.loader_version.clone(),

            java_path: self.java_path.clone(),
            launch_args: self.launch_args.clone(),
            env_vars: self.env_vars.clone(),

            memory: self.memory.clone(),

            window: self.window.clone(),

            created: self.created,
            modified: self.modified,
            last_played: self.last_played,

            time_played: self.time_played,
            recent_time_played: self.recent_time_played,

            hooks: self.hooks.clone(),

            pack_info: self.pack_info.clone(),
            pending_pack: self.pending_pack.clone(),
        }
    }
}

pub struct InstanceBuilder {
    id: InstanceId,
    name: InstanceName,

    game_version: GameVersion,
    loader: ModLoader,
    loader_version: Option<LoaderVersionPreference>,

    icon_path: Option<String>,
    cube_seed: Option<u32>,

    pack_info: Option<PackInfo>,
}

impl InstanceBuilder {
    pub fn new(
        id: InstanceId,
        name: InstanceName,
        game_version: GameVersion,
        loader: ModLoader,
    ) -> Self {
        Self {
            name,
            id,
            game_version,
            loader,
            icon_path: None,
            cube_seed: None,
            loader_version: None,
            pack_info: None,
        }
    }

    #[must_use]
    pub fn with_loader_version(mut self, loader_version: Option<LoaderVersionPreference>) -> Self {
        self.loader_version = loader_version;
        self
    }

    #[must_use]
    pub fn with_icon(mut self, icon: Option<String>) -> Self {
        self.icon_path = icon;
        self
    }

    #[must_use]
    pub fn with_cube_seed(mut self, cube_seed: Option<u32>) -> Self {
        self.cube_seed = cube_seed;
        self
    }

    #[must_use]
    pub fn with_pack_info(mut self, info: Option<PackInfo>) -> Self {
        self.pack_info = info;
        self
    }

    #[must_use]
    pub fn build(self) -> Instance {
        let now = Utc::now();
        Instance {
            id: self.id,

            name: self.name,

            icon_path: self.icon_path,
            cube_seed: self.cube_seed,

            game_version: self.game_version,
            loader: self.loader,
            loader_version: self.loader_version,

            install_stage: InstanceInstallStage::NotInstalled,

            created: now,
            modified: now,

            // All other fields are default
            java_path: Overridable::new_disabled_default(),
            launch_args: Overridable::new_disabled_default(),
            env_vars: Overridable::new_disabled_default(),

            memory: Overridable::new_disabled_default(),

            window: Overridable::new_disabled_default(),

            last_played: None,

            time_played: 0,
            recent_time_played: 0,

            hooks: Overridable::new_disabled_default(),

            pack_info: self.pack_info,
            pending_pack: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::instance::InstanceInstallStage;
    use crate::features::settings::{MemoryMb, WindowSettings, WindowSize};
    use rstest::rstest;

    fn make_built_instance(name: &str) -> Instance {
        InstanceBuilder::new(
            InstanceId::generate(),
            InstanceName::parse(name).unwrap(),
            GameVersion::from_static("1.20.1"),
            ModLoader::Fabric,
        )
        .build()
    }

    fn make_full_instance(name: &str) -> Instance {
        let id = InstanceId::generate();
        let now = Utc::now();
        Instance {
            id: id.clone(),
            name: InstanceName::parse(name).unwrap(),
            icon_path: Some("icon.png".into()),
            cube_seed: Some(7),
            install_stage: InstanceInstallStage::Installed,
            game_version: GameVersion::from_static("1.20.1"),
            loader: ModLoader::Fabric,
            loader_version: Some(LoaderVersionPreference::Stable),
            java_path: Overridable::new("java17".into(), true),
            launch_args: Overridable::new(vec!["-Xmx2G".into()], true),
            env_vars: Overridable::new(vec![("VAR".into(), "val".into())], true),
            memory: Overridable::new(MemorySettings::new(MemoryMb::new(4096).unwrap()), true),
            window: Overridable::new(
                WindowSettings::new(false, WindowSize::new(1920, 1080)),
                true,
            ),
            hooks: Overridable::new(
                Hooks::new("pre.sh".into(), "wrap.sh".into(), "post.sh".into()),
                true,
            ),
            created: now,
            modified: now,
            last_played: None,
            time_played: 0,
            recent_time_played: 0,
            pack_info: None,
            pending_pack: None,
        }
    }

    // ── rename ──

    #[rstest]
    #[case::name_differs("old_name", "new_name", true, "new_name")]
    #[case::name_unchanged("same", "same", false, "same")]
    // the same name after a trim
    #[case::name_differs_only_by_surrounding_spaces("name", "  name  ", false, "name")]
    fn should_report_whether_the_name_changed_when_renamed(
        #[case] old_name: &str,
        #[case] new_name: &str,
        #[case] changed: bool,
        #[case] expected_name: &str,
    ) {
        let mut instance = make_built_instance(old_name);
        let result = instance.rename(InstanceName::parse(new_name).unwrap());
        assert_eq!(result, changed);
        assert_eq!(instance.name().as_str(), expected_name);
    }

    #[test]
    fn should_keep_modified_when_renamed_to_the_same_name_after_trim() {
        let mut instance = make_built_instance("name");
        instance.modified -= chrono::Duration::seconds(1);
        let before = instance.modified;
        assert!(!instance.rename(InstanceName::parse("  name ").unwrap()));
        assert_eq!(instance.modified, before);
    }

    #[test]
    fn should_update_modified_when_renamed() {
        let mut instance = make_built_instance("old");
        instance.modified -= chrono::Duration::seconds(1);
        let before = instance.modified;
        instance.rename(InstanceName::parse("new").unwrap());
        assert!(instance.modified > before);
    }

    // ── set_icon ──

    #[test]
    fn should_set_icon_when_given_a_path() {
        let mut instance = make_built_instance("name");
        instance.set_icon(Some("new_icon.png".into()));
        assert_eq!(instance.icon_path(), Some("new_icon.png"));
    }

    #[test]
    fn should_clear_icon_when_set_to_none() {
        let mut instance = make_full_instance("name");
        instance.set_icon(None);
        assert_eq!(instance.icon_path(), None);
    }

    // ── snapshot roundtrip ──

    #[test]
    fn should_roundtrip_when_converted_through_snapshot() {
        let original = make_full_instance("test");
        let snapshot = original.snapshot();
        let restored = Instance::from_snapshot(snapshot);

        assert_eq!(original.id(), restored.id());
        assert_eq!(original.name(), restored.name());
        assert_eq!(original.icon_path(), restored.icon_path());
        assert_eq!(original.cube_seed(), restored.cube_seed());
        assert_eq!(original.install_stage, restored.install_stage);
        assert_eq!(original.game_version, restored.game_version);
        assert_eq!(original.loader, restored.loader);
        assert_eq!(original.loader_version, restored.loader_version);
        assert_eq!(original.java_path.data, restored.java_path.data);
        assert_eq!(original.java_path.is_active, restored.java_path.is_active);
        assert_eq!(original.launch_args.data, restored.launch_args.data);
        assert_eq!(original.env_vars.data, restored.env_vars.data);
        assert_eq!(original.memory.data, restored.memory.data);
        assert_eq!(original.window.data, restored.window.data);
        assert_eq!(
            original.hooks.data.pre_launch(),
            restored.hooks.data.pre_launch()
        );
        assert_eq!(original.hooks.data.wrapper(), restored.hooks.data.wrapper());
        assert_eq!(
            original.hooks.data.post_exit(),
            restored.hooks.data.post_exit()
        );
        assert_eq!(original.time_played, restored.time_played);
    }

    // ── update_*_active — one representative ──

    #[test]
    fn should_update_java_path_active_when_the_flag_changes() {
        let mut instance = make_built_instance("name");
        assert!(!instance.java_path.is_active);
        assert!(instance.update_java_path_active(true));
        assert!(instance.java_path.is_active);
        assert!(!instance.update_java_path_active(true));
    }

    fn java_path() -> JavaPath {
        JavaPath::try_from(std::env::temp_dir().join("java").as_path()).unwrap()
    }

    #[test]
    fn should_update_java_path_data_when_the_path_changes() {
        let mut instance = make_built_instance("name");
        assert!(instance.update_java_path_data(Some(java_path())));
        assert_eq!(instance.java_path.data, java_path().as_str());
        assert!(!instance.update_java_path_data(Some(java_path())));
        assert!(instance.update_java_path_data(None));
        assert!(instance.java_path.data.is_empty());
    }

    #[test]
    fn should_use_the_java_path_only_when_the_override_is_on() {
        let mut instance = make_built_instance("name");
        instance.update_java_path_data(Some(java_path()));
        assert_eq!(instance.java_path_override(), None);

        instance.update_java_path_active(true);
        assert_eq!(instance.java_path_override(), Some(java_path()));
    }

    #[test]
    fn should_ignore_the_java_path_when_it_is_stored_relative() {
        let mut instance = make_built_instance("name");
        instance.java_path = Overridable::new("java17".to_string(), true);

        assert_eq!(instance.java_path_override(), None);
    }

    // ── InstanceBuilder ──

    #[test]
    fn should_build_instance_with_defaults_when_no_options_are_given() {
        let instance = make_built_instance("test");
        assert_eq!(instance.install_stage, InstanceInstallStage::NotInstalled);
        assert!(!instance.java_path.is_active);
        assert!(instance.launch_args.data.is_empty());
        assert_eq!(instance.time_played, 0);
    }

    #[test]
    fn should_build_instance_when_optional_fields_are_given() {
        let instance = InstanceBuilder::new(
            InstanceId::try_from("id").unwrap(),
            InstanceName::parse("name").unwrap(),
            GameVersion::from_static("1.20"),
            ModLoader::Forge,
        )
        .with_loader_version(Some(LoaderVersionPreference::Latest))
        .with_icon(Some("icon.png".into()))
        .build();

        assert_eq!(
            instance.loader_version,
            Some(LoaderVersionPreference::Latest)
        );
        assert_eq!(instance.icon_path(), Some("icon.png"));
    }
}
