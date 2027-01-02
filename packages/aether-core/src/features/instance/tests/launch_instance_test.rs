//! `LaunchInstanceUseCase` with a plugin that tells of the pack before the launch: which game is
//! started, and what the instance is left in when it cannot be.

use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};

use async_trait::async_trait;
use tempfile::TempDir;
use tokio::sync::mpsc;
use uuid::Uuid;

use super::install_instance_test::Games;
use crate::{
    features::{
        auth::{Credential, Username},
        events::{Event, InstanceEventType, ProgressBarId, test_support::ChannelEmitter},
        instance::{
            ApplyPackReport, ChangeInstanceGameUseCase, InstanceBuilder, InstanceError,
            InstanceGame, InstanceId, InstanceInstallService, InstanceInstallStage, InstanceLocks,
            InstanceName, InstanceStorage, LaunchCancellations, LaunchInstanceUseCase, PackInfo,
            PackReport, PendingPack, PluginId, infra::SqliteInstanceStorage,
        },
        minecraft::{
            GameVersion, GetMinecraftLaunchCommandParams, LaunchSettings, LoaderVersionId,
            LoaderVersionPreference, LoaderVersionService, MinecraftApplicationError,
            MinecraftDomainError, MinecraftHealthParams, MinecraftHealthService,
            MinecraftLaunchCommand, MinecraftLaunchCommandService, ModLoader, modded,
        },
        plugins::{
            PluginCallError, PluginError, PluginHandle, PluginInstance, PluginInternalEvent,
            test_support::registry_of,
        },
        process::{
            KillScope, LaunchGate, MinecraftProcessMetadata, ProcessError, ProcessStartService,
        },
        settings::{
            DefaultInstanceSettings, DefaultInstanceSettingsStorage, LocationInfo, SettingsError,
        },
    },
    shared::update_action::UpdateAction,
};

fn plugin_id() -> PluginId {
    PluginId::from_static("packwiz")
}

fn instance_id() -> InstanceId {
    InstanceId::try_from("pack").unwrap()
}

fn fabric(game_version: &'static str, loader_version: &'static str) -> InstanceGame {
    InstanceGame {
        game_version: GameVersion::from_static(game_version),
        mod_loader: ModLoader::Fabric,
        loader_version: Some(LoaderVersionPreference::Exact(
            LoaderVersionId::from_static(loader_version),
        )),
    }
}

/// What the instance runs before the launch.
fn old_game() -> InstanceGame {
    fabric("1.21.1", "0.16.9")
}

fn new_game() -> InstanceGame {
    fabric("1.21.1", "0.16.10")
}

/// Tells `report` before a launch, once `meanwhile` is through; fails without a report.
struct TellingPlugin {
    report: Option<PackReport>,
    meanwhile: Box<dyn Fn() + Send + Sync>,
    told: Arc<Mutex<Vec<InstanceGame>>>,
}

impl PluginInstance for TellingPlugin {
    fn get_id(&self) -> PluginId {
        plugin_id()
    }
    fn supports(&self, _: &str) -> bool {
        true
    }
    fn call_bytes<'b>(&'b mut self, _: &str, _: &[u8]) -> Result<&'b [u8], PluginError> {
        unimplemented!("a launch only tells events")
    }
    fn handle_event(&mut self, event: &PluginInternalEvent) -> Result<PackReport, PluginError> {
        let PluginInternalEvent::BeforeInstanceLaunch { game, .. } = event else {
            return Ok(PackReport::default());
        };
        self.told.lock().unwrap().push(game.clone());
        (self.meanwhile)();
        self.report
            .clone()
            .ok_or_else(|| PluginError::FunctionCallFailed {
                function_name: "handle_event".to_owned(),
                plugin_id: plugin_id(),
                error: PluginCallError::Plugin("no network".to_owned()),
            })
    }
}

/// Installs nothing, and notes the stage it is asked in.
#[derive(Default)]
struct Install {
    storage: Mutex<Option<Arc<SqliteInstanceStorage>>>,
    stages: Mutex<Vec<InstanceInstallStage>>,
    fails: AtomicBool,
}

#[async_trait]
impl InstanceInstallService for Install {
    async fn execute(
        &self,
        _: InstanceId,
        _: bool,
        _: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        unimplemented!("the game is healthy")
    }

    async fn execute_for_pack(
        &self,
        instance_id: InstanceId,
        _: Option<&ProgressBarId>,
    ) -> Result<(), InstanceError> {
        let storage = self.storage.lock().unwrap().clone().unwrap();
        let instance = storage.get(&instance_id).await?;
        self.stages.lock().unwrap().push(instance.install_stage);
        if self.fails.load(Ordering::SeqCst) {
            return Err(InstanceError::CapabilityOperationError);
        }
        Ok(())
    }
}

/// Names the loader version of [`old_game`] the stable one, while it can be reached.
#[derive(Default)]
struct LoaderVersions {
    unreachable: AtomicBool,
}

#[async_trait]
impl LoaderVersionService for LoaderVersions {
    async fn resolve(
        &self,
        _: &GameVersion,
        _: &ModLoader,
        preference: Option<&LoaderVersionPreference>,
    ) -> Result<Option<modded::LoaderVersion>, MinecraftDomainError> {
        if self.unreachable.load(Ordering::SeqCst) {
            return Err(MinecraftDomainError::DefaultLoaderNotFound);
        }
        let id = match preference {
            Some(LoaderVersionPreference::Stable) => "0.16.9",
            _ => return Ok(None),
        };
        Ok(Some(modded::LoaderVersion {
            id: id.to_owned(),
            url: String::new(),
            stable: true,
        }))
    }

    async fn try_get_default(
        &self,
        _: &GameVersion,
        _: &ModLoader,
    ) -> Result<Option<LoaderVersionPreference>, MinecraftDomainError> {
        unimplemented!("the reports name a loader version")
    }
}

struct Healthy;

#[async_trait]
impl MinecraftHealthService for Healthy {
    async fn verify_files(
        &self,
        _: MinecraftHealthParams,
    ) -> Result<bool, MinecraftApplicationError> {
        Ok(true)
    }
}

/// Notes the games it made a command for.
#[derive(Default)]
struct Commands(Mutex<Vec<InstanceGame>>);

#[async_trait]
impl MinecraftLaunchCommandService for Commands {
    async fn execute(
        &self,
        params: GetMinecraftLaunchCommandParams,
        _: LaunchSettings,
        _: Credential,
    ) -> Result<MinecraftLaunchCommand, MinecraftApplicationError> {
        self.0.lock().unwrap().push(InstanceGame {
            game_version: params.game_version,
            mod_loader: params.loader,
            loader_version: params.loader_version,
        });
        Ok(MinecraftLaunchCommand {
            command: tokio::process::Command::new("java"),
            wrapped: false,
            secrets: vec![],
        })
    }
}

struct Started;

#[async_trait]
impl ProcessStartService for Started {
    async fn execute(
        &self,
        instance_id: InstanceId,
        _: tokio::process::Command,
        _: KillScope,
        _: String,
        _: Vec<String>,
    ) -> Result<MinecraftProcessMetadata, ProcessError> {
        Ok(MinecraftProcessMetadata::new(instance_id))
    }
}

struct NoDefaults;

#[async_trait]
impl DefaultInstanceSettingsStorage for NoDefaults {
    async fn get(&self) -> Result<DefaultInstanceSettings, SettingsError> {
        Ok(DefaultInstanceSettings::default())
    }
    async fn upsert(
        &self,
        _: DefaultInstanceSettings,
    ) -> Result<DefaultInstanceSettings, SettingsError> {
        unimplemented!()
    }
    async fn update_mut(
        &self,
        _: Box<dyn for<'a> FnOnce(&'a mut DefaultInstanceSettings) -> UpdateAction<()> + Send>,
    ) -> Result<DefaultInstanceSettings, SettingsError> {
        unimplemented!()
    }
}

struct Fixture {
    _temp: TempDir,
    storage: Arc<SqliteInstanceStorage>,
    loader_versions: Arc<LoaderVersions>,
    install: Arc<Install>,
    commands: Arc<Commands>,
    told: Arc<Mutex<Vec<InstanceGame>>>,
    plugin: PluginHandle,
    events: mpsc::UnboundedReceiver<Event>,
    use_case: LaunchInstanceUseCase,
}

impl Fixture {
    async fn telling(report: PackReport) -> Self {
        Self::new(Some(report), false).await
    }

    /// An installed instance of a pack whose plugin tells `report` of it. With `called_off`, the
    /// user calls the launch off while the plugin is at it.
    async fn new(report: Option<PackReport>, called_off: bool) -> Self {
        let temp = TempDir::new().unwrap();
        let storage = Arc::new(SqliteInstanceStorage::in_memory().await);
        let game = old_game();
        let mut instance = InstanceBuilder::new(
            instance_id(),
            InstanceName::parse("Pack").unwrap(),
            game.game_version,
            game.mod_loader,
        )
        .with_pack_info(Some(PackInfo {
            provider_id: "packwiz#packwiz".parse().unwrap(),
            modpack_id: "pack".try_into().unwrap(),
            version_id: "1.0".to_owned(),
        }))
        .build();
        instance.loader_version = game.loader_version;
        instance.install_stage = InstanceInstallStage::Installed;
        storage.upsert(&instance).await.unwrap();

        let install = Arc::new(Install::default());
        *install.storage.lock().unwrap() = Some(storage.clone());
        let loader_versions = Arc::new(LoaderVersions::default());
        let commands = Arc::new(Commands::default());
        let cancellations = Arc::new(LaunchCancellations::default());
        let told = Arc::new(Mutex::new(Vec::new()));
        let plugin = PluginHandle::new(TellingPlugin {
            report,
            meanwhile: Box::new({
                let cancellations = cancellations.clone();
                move || {
                    if called_off {
                        assert!(cancellations.cancel(&instance_id()));
                    }
                }
            }),
            told: told.clone(),
        });
        let (sender, events) = mpsc::unbounded_channel();
        let change_game = Arc::new(ChangeInstanceGameUseCase::new(
            storage.clone(),
            loader_versions.clone(),
            install.clone(),
        ));
        let use_case = LaunchInstanceUseCase::new(
            Arc::new(ChannelEmitter(sender)),
            registry_of(plugin.clone()),
            storage.clone(),
            Arc::new(NoDefaults),
            Arc::new(LocationInfo::new(
                temp.path().join("settings"),
                temp.path().to_path_buf(),
            )),
            Arc::new(Games::default()),
            install.clone(),
            Arc::new(Healthy),
            commands.clone(),
            Arc::new(Started),
            Arc::new(InstanceLocks::new()),
            cancellations,
            Arc::new(LaunchGate::default()),
            Arc::new(ApplyPackReport::new(storage.clone(), change_game)),
        );
        Self {
            _temp: temp,
            storage,
            loader_versions,
            install,
            commands,
            told,
            plugin,
            events,
            use_case,
        }
    }

    async fn launch(&self) -> Result<MinecraftProcessMetadata, InstanceError> {
        let player = Credential::new_offline(Uuid::new_v4(), Username::parse("Player").unwrap());
        self.use_case.execute(instance_id(), player).await
    }

    /// The games a command was made for.
    fn launched(&self) -> Vec<InstanceGame> {
        self.commands.0.lock().unwrap().clone()
    }

    async fn game(&self) -> InstanceGame {
        InstanceGame::of(&self.storage.get(&instance_id()).await.unwrap())
    }

    async fn state(&self) -> (InstanceInstallStage, Option<PendingPack>, String) {
        let instance = self.storage.get(&instance_id()).await.unwrap();
        (
            instance.install_stage,
            instance.pending_pack,
            instance.pack_info.unwrap().version_id,
        )
    }

    /// What the user was told while the launch went on: the games the pack waits on, and why it
    /// was not updated.
    fn notices(&mut self) -> (Vec<InstanceGame>, Vec<String>) {
        let mut waiting = Vec::new();
        let mut failures = Vec::new();
        while let Ok(event) = self.events.try_recv() {
            match event {
                Event::PackGameWaiting(event) => {
                    assert_eq!(event.instance_id, instance_id());
                    waiting.push(event.game);
                }
                Event::PackUpdateFailed(event) => {
                    assert_eq!(event.instance_id, instance_id());
                    failures.push(event.error.to_string());
                }
                Event::Instance(event) => assert!(matches!(
                    event.event,
                    InstanceEventType::LaunchStarted | InstanceEventType::LaunchEnded
                )),
                other => panic!("{other:?}"),
            }
        }
        (waiting, failures)
    }
}

fn moved() -> PackReport {
    PackReport {
        version_id: Some("2.0".to_owned()),
        game: Some(new_game()),
        ..PackReport::default()
    }
}

#[tokio::test]
async fn should_launch_the_new_game_when_the_plugin_moved_the_pack_to_it() {
    let fixture = Fixture::telling(moved()).await;

    fixture.launch().await.unwrap();

    assert_eq!(*fixture.told.lock().unwrap(), [old_game()]);
    assert_eq!(
        *fixture.install.stages.lock().unwrap(),
        [InstanceInstallStage::PackInstalling]
    );
    assert_eq!(fixture.launched(), [new_game()]);
    assert_eq!(
        fixture.state().await,
        (InstanceInstallStage::Installed, None, "2.0".to_owned())
    );
}

#[tokio::test]
async fn should_install_nothing_when_the_pack_is_for_the_game_the_instance_has() {
    let fixture = Fixture::telling(PackReport {
        game: Some(old_game()),
        ..moved()
    })
    .await;

    fixture.launch().await.unwrap();

    assert!(fixture.install.stages.lock().unwrap().is_empty());
    assert_eq!(fixture.launched(), [old_game()]);
    assert_eq!(
        fixture.state().await,
        (InstanceInstallStage::Installed, None, "2.0".to_owned())
    );
}

fn stable(game_version: &'static str) -> PackReport {
    PackReport {
        game: Some(InstanceGame {
            loader_version: Some(LoaderVersionPreference::Stable),
            ..fabric(game_version, "0")
        }),
        ..moved()
    }
}

#[tokio::test]
async fn should_launch_the_game_as_it_is_when_any_loader_version_will_do() {
    for unreachable in [false, true] {
        let fixture = Fixture::telling(stable("1.21.1")).await;
        fixture
            .loader_versions
            .unreachable
            .store(unreachable, Ordering::SeqCst);

        fixture.launch().await.unwrap();

        assert!(fixture.install.stages.lock().unwrap().is_empty());
        assert_eq!(fixture.launched(), [old_game()]);
        assert_eq!(
            fixture.state().await,
            (InstanceInstallStage::Installed, None, "2.0".to_owned())
        );
    }
}

#[tokio::test]
async fn should_leave_the_pack_pending_when_the_loader_of_another_minecraft_cannot_be_looked_up() {
    let fixture = Fixture::telling(stable("1.21.4")).await;
    fixture
        .loader_versions
        .unreachable
        .store(true, Ordering::SeqCst);

    fixture.launch().await.unwrap_err();

    assert!(fixture.launched().is_empty());
    assert_eq!(
        fixture.state().await,
        (
            InstanceInstallStage::NotInstalled,
            Some(PendingPack { version: None }),
            "1.0".to_owned()
        )
    );
}

/// The mods are for the new game already.
#[tokio::test]
async fn should_start_no_game_and_leave_the_pack_pending_when_the_new_one_cannot_be_installed() {
    let fixture = Fixture::telling(moved()).await;
    fixture.install.fails.store(true, Ordering::SeqCst);

    let result = fixture.launch().await;

    assert!(
        matches!(result, Err(InstanceError::CapabilityOperationError)),
        "{result:?}"
    );
    assert!(fixture.launched().is_empty());
    assert_eq!(
        fixture.state().await,
        (
            InstanceInstallStage::NotInstalled,
            Some(PendingPack { version: None }),
            "1.0".to_owned()
        )
    );
}

#[tokio::test]
async fn should_keep_what_the_plugin_told_when_the_launch_is_called_off_meanwhile() {
    let fixture = Fixture::new(Some(moved()), true).await;

    let result = fixture.launch().await;

    assert!(
        matches!(result, Err(InstanceError::Cancelled)),
        "{result:?}"
    );
    assert!(fixture.launched().is_empty());
    assert_eq!(fixture.game().await, new_game());
    assert_eq!(
        fixture.state().await,
        (InstanceInstallStage::Installed, None, "2.0".to_owned())
    );
}

#[tokio::test]
async fn should_launch_the_old_game_and_tell_of_the_new_one_when_the_pack_waits_on_it() {
    let waited_for = fabric("1.21.4", "0.16.10");
    let mut fixture = Fixture::telling(PackReport {
        game: Some(old_game()),
        waiting_game: Some(waited_for.clone()),
        ..PackReport::default()
    })
    .await;

    fixture.launch().await.unwrap();

    assert_eq!(fixture.launched(), [old_game()]);
    assert_eq!(fixture.notices(), (vec![waited_for], vec![]));
}

#[tokio::test]
async fn should_launch_the_game_as_it_is_and_tell_why_when_the_plugin_fails() {
    let mut fixture = Fixture::new(None, false).await;

    fixture.launch().await.unwrap();

    assert_eq!(fixture.launched(), [old_game()]);
    let (waiting, failures) = fixture.notices();
    assert!(waiting.is_empty());
    assert!(
        matches!(&failures[..], [failure] if failure.ends_with("no network")),
        "{failures:?}"
    );
}

#[tokio::test]
async fn should_tell_of_the_choice_when_the_plugin_took_new_optional_files_itself() {
    let mut fixture = Fixture::telling(PackReport {
        optional_to_choose: 2,
        ..PackReport::default()
    })
    .await;

    fixture.launch().await.unwrap();

    let mut counts = Vec::new();
    while let Ok(event) = fixture.events.try_recv() {
        if let Event::PackOptionalFiles(event) = event {
            counts.push((event.instance_id, event.count));
        }
    }
    assert_eq!(counts, [(instance_id(), 2)]);
}

/// The user stopped it: that is not a failure to tell them of.
#[tokio::test]
async fn should_launch_and_tell_nothing_when_the_plugin_has_been_stopped() {
    let mut fixture = Fixture::telling(moved()).await;
    fixture.plugin.retire(|_| ()).await.unwrap();

    fixture.launch().await.unwrap();

    assert_eq!(fixture.launched(), [old_game()]);
    assert_eq!(fixture.notices(), (vec![], vec![]));
}
