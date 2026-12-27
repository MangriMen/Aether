//! Choosing between the user's version of a file and the pack's: `ListPackFilesUseCase` and
//! `ChoosePackFilesUseCase` over the real files.
use std::{
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use async_trait::async_trait;
use tempfile::TempDir;

use super::{
    hooked_files::{HookedFiles, MoveInHook},
    install_instance_test::Games,
};
use crate::{
    features::{
        instance::{
            ChoosePackFilesUseCase, ChoosePackFilesUseCasePort, ContentPath, DeliveredFileStorage,
            InstanceError, InstanceId, InstanceLocks, ListPackFilesUseCase,
            ListPackFilesUseCasePort, PackCopy, PackCopySide, PackFileDelivery, StorageError,
            infra::{
                FsContentFileService, FsPackCopyService, SqliteDeliveredFileStorage,
                SqlitePackStorage,
            },
        },
        settings::LocationInfo,
    },
    shared::hash::{FileHash, HashAlgorithm},
    test_support::block_rename,
};

use PackCopySide::{Mine, Pack};

const CONFIG: &str = "config/a.toml";
const COPY_OF_MINE: &str = ".metadata/pack-copies/mine/config/a.toml";
const COPY_OF_PACK: &str = ".metadata/pack-copies/pack/config/a.toml";

/// Refuses to put in a file holding this text.
#[derive(Default)]
struct Refusal(Mutex<Option<&'static str>>);

#[async_trait]
impl MoveInHook for Refusal {
    async fn before(&self, _: &str, temp_path: &Path) -> Result<(), InstanceError> {
        let body = std::fs::read_to_string(temp_path).unwrap();
        if *self.0.lock().unwrap() == Some(body.as_str()) {
            return Err(InstanceError::storage(StorageError::other("refused")));
        }
        Ok(())
    }
}

struct Fixture {
    _temp_dir: TempDir,
    location_info: Arc<LocationInfo>,
    files: Arc<HookedFiles<Refusal>>,
    games: Arc<Games>,
    list: ListPackFilesUseCase,
    choose: ChoosePackFilesUseCase,
}

fn instance_id() -> InstanceId {
    InstanceId::try_from("instance").unwrap()
}

impl Fixture {
    /// The pack delivered `delivered` as the config.
    async fn new(delivered: &str) -> Self {
        let temp_dir = TempDir::new().unwrap();
        let location_info = Arc::new(LocationInfo::new(
            temp_dir.path().join("settings"),
            temp_dir.path().to_path_buf(),
        ));
        let delivered_files = Arc::new(SqliteDeliveredFileStorage::new(
            SqlitePackStorage::in_memory().await.pool().clone(),
        ));
        delivered_files
            .finish_delivery(
                &instance_id(),
                &[PackFileDelivery {
                    path_key: CONFIG.to_owned(),
                    sha1: FileHash::new(
                        HashAlgorithm::Sha1,
                        sha1_smol::Sha1::from(delivered).hexdigest(),
                    )
                    .unwrap(),
                    base: None,
                }],
            )
            .await
            .unwrap();

        let files = Arc::new(HookedFiles {
            real: FsContentFileService::new(location_info.clone()),
            hook: Refusal::default(),
        });
        let copies = Arc::new(FsPackCopyService::new(location_info.clone()));
        let games = Arc::new(Games::default());
        Self {
            _temp_dir: temp_dir,
            list: ListPackFilesUseCase::new(files.clone(), copies.clone(), delivered_files.clone()),
            choose: ChoosePackFilesUseCase::new(
                files.clone(),
                copies,
                delivered_files,
                Arc::new(InstanceLocks::new()),
                games.clone(),
                location_info.clone(),
            ),
            location_info,
            files,
            games,
        }
    }

    fn full_path(&self, path: &str) -> PathBuf {
        self.location_info.instance_dir(&instance_id()).join(path)
    }

    fn write(&self, path: &str, body: &str) {
        let full = self.full_path(path);
        std::fs::create_dir_all(full.parent().unwrap()).unwrap();
        std::fs::write(full, body).unwrap();
    }

    fn read(&self, path: &str) -> Option<String> {
        std::fs::read_to_string(self.full_path(path)).ok()
    }

    async fn choose(&self, side: PackCopySide) -> Result<(), InstanceError> {
        let copy = PackCopy {
            side,
            path: ContentPath::parse(CONFIG).unwrap(),
        };
        self.choose.execute(instance_id(), vec![copy]).await
    }

    /// The versions of the config as `(side, in place, body)`; none when it is not listed.
    async fn versions(&self) -> Vec<(PackCopySide, bool, String)> {
        let choices = self.list.execute(instance_id()).await.unwrap();
        assert!(choices.len() <= 1, "{choices:?}");
        choices
            .into_iter()
            .flat_map(|choice| choice.versions)
            .map(|version| {
                let body = std::fs::read_to_string(&version.location).unwrap();
                (version.side, version.in_place, body)
            })
            .collect()
    }

    /// Whether choosing each version of the config is told to lose an older one.
    async fn losses(&self) -> Vec<bool> {
        let choices = self.list.execute(instance_id()).await.unwrap();
        choices
            .iter()
            .flat_map(|choice| &choice.versions)
            .map(|version| version.drops_older)
            .collect()
    }

    fn backups(&self) -> usize {
        std::fs::read_dir(self.location_info.temp_dir()).map_or(0, Iterator::count)
    }
}

fn version(side: PackCopySide, in_place: bool, body: &str) -> (PackCopySide, bool, String) {
    (side, in_place, body.to_owned())
}

/// The choice can be changed back, any number of times.
#[tokio::test]
async fn should_exchange_the_file_for_its_copy_when_the_other_version_is_chosen() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");
    fixture.write(COPY_OF_PACK, "pack");
    let mine_is_in = [version(Mine, true, "mine"), version(Pack, false, "pack")];
    assert_eq!(fixture.versions().await, mine_is_in);

    fixture.choose(Pack).await.unwrap();
    assert_eq!(
        fixture.versions().await,
        [version(Pack, true, "pack"), version(Mine, false, "mine")]
    );

    fixture.choose(Mine).await.unwrap();
    assert_eq!(fixture.versions().await, mine_is_in);
    assert_eq!(fixture.backups(), 0);
}

/// Edited after it took the place of the user's file, the pack's is the user's too.
#[tokio::test]
async fn should_exchange_two_files_of_the_user_when_the_packs_was_edited() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "edited");
    fixture.write(COPY_OF_MINE, "mine");

    fixture.choose(Mine).await.unwrap();

    assert_eq!(
        fixture.versions().await,
        [version(Mine, true, "mine"), version(Mine, false, "edited")]
    );
}

/// One copy of the user's: the file just taken out, not the one from before it.
#[tokio::test]
async fn should_drop_the_older_copy_when_the_file_taken_out_needs_its_place() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "edited");
    fixture.write(COPY_OF_MINE, "older");
    fixture.write(COPY_OF_PACK, "pack");
    assert_eq!(
        fixture.versions().await,
        [
            version(Mine, true, "edited"),
            version(Mine, false, "older"),
            version(Pack, false, "pack"),
        ]
    );
    // The older one itself is only exchanged.
    assert_eq!(fixture.losses().await, [false, false, true]);

    fixture.choose(Pack).await.unwrap();

    assert_eq!(
        fixture.versions().await,
        [version(Pack, true, "pack"), version(Mine, false, "edited")]
    );
    assert_eq!(fixture.losses().await, [false, false]);
    assert_eq!(fixture.backups(), 0);
}

/// The pack dropped the file, or the user deleted it: the copy goes in, and nothing is left to
/// choose.
#[tokio::test]
async fn should_put_the_copy_in_when_there_is_no_file() {
    let fixture = Fixture::new("pack").await;
    fixture.write(COPY_OF_MINE, "mine");
    assert_eq!(fixture.versions().await, [version(Mine, false, "mine")]);

    fixture.choose(Mine).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
    assert_eq!(fixture.versions().await, []);
}

#[tokio::test]
async fn should_keep_the_file_disabled_when_its_copy_is_chosen() {
    let fixture = Fixture::new("pack").await;
    fixture.write("config/a.toml.disabled", "mine");
    fixture.write(COPY_OF_PACK, "pack");

    fixture.choose(Pack).await.unwrap();

    assert_eq!(
        fixture.read("config/a.toml.disabled").as_deref(),
        Some("pack")
    );
    assert_eq!(fixture.read(CONFIG), None);
    assert_eq!(fixture.read(COPY_OF_MINE).as_deref(), Some("mine"));
}

#[tokio::test]
async fn should_not_list_a_copy_when_the_same_file_is_in_place() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "pack");
    fixture.write(COPY_OF_PACK, "pack");

    assert_eq!(fixture.versions().await, []);
}

/// A list from before the last choice must not take the file away.
#[tokio::test]
async fn should_change_nothing_when_the_copy_is_gone() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");

    fixture.choose(Pack).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
    assert_eq!(fixture.backups(), 0);
}

/// Every file is where it was, whichever step of the exchange fails.
#[tokio::test]
async fn should_put_every_file_back_when_the_copy_cannot_be_put_in() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "edited");
    fixture.write(COPY_OF_MINE, "older");
    fixture.write(COPY_OF_PACK, "pack");
    let before = fixture.versions().await;

    *fixture.files.hook.0.lock().unwrap() = Some("pack");
    fixture.choose(Pack).await.unwrap_err();
    assert_eq!(fixture.versions().await, before);

    *fixture.files.hook.0.lock().unwrap() = Some("older");
    fixture.choose(Mine).await.unwrap_err();
    assert_eq!(fixture.versions().await, before);
    assert_eq!(fixture.backups(), 0);
}

#[tokio::test]
async fn should_put_the_copies_back_when_the_file_is_held_open() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "edited");
    fixture.write(COPY_OF_MINE, "older");
    fixture.write(COPY_OF_PACK, "pack");
    let before = fixture.versions().await;

    let Some(held) = block_rename(&fixture.full_path(CONFIG)) else {
        return;
    };
    fixture.choose(Pack).await.unwrap_err();
    drop(held);

    assert_eq!(fixture.versions().await, before);
}

#[tokio::test]
async fn should_refuse_a_choice_when_the_game_runs() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");
    fixture.write(COPY_OF_PACK, "pack");
    *fixture.games.0.lock().unwrap() = Some(uuid::Uuid::new_v4());

    let result = fixture.choose(Pack).await;

    assert!(
        matches!(result, Err(InstanceError::InstanceAlreadyRunning { .. })),
        "{result:?}"
    );
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
}
