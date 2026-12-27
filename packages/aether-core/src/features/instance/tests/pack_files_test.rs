//! Choosing between the user's version of a file and the pack's: `ListPackFilesUseCase` and
//! `ChoosePackFilesUseCase` over the real files.
use std::{
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, UNIX_EPOCH},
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
            DroppedPackFiles, InstanceError, InstanceId, InstanceLocks, ListPackFilesUseCase,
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
    delivered_files: Arc<SqliteDeliveredFileStorage>,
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
                &DroppedPackFiles::default(),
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
            list: ListPackFilesUseCase::new(
                files.clone(),
                copies.clone(),
                delivered_files.clone(),
                location_info.clone(),
            ),
            choose: ChoosePackFilesUseCase::new(
                files.clone(),
                copies,
                delivered_files.clone(),
                Arc::new(InstanceLocks::new()),
                games.clone(),
                location_info.clone(),
            ),
            delivered_files,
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

    /// Whether choosing each version of the config is told to lose another one.
    async fn losses(&self) -> Vec<bool> {
        let choices = self.list.execute(instance_id()).await.unwrap();
        choices
            .iter()
            .flat_map(|choice| &choice.versions)
            .map(|version| version.drops_copy)
            .collect()
    }

    /// The body of the version told to be the older one.
    async fn older(&self) -> Option<String> {
        let choices = self.list.execute(instance_id()).await.unwrap();
        let older: Vec<_> = choices
            .iter()
            .flat_map(|choice| &choice.versions)
            .filter(|version| version.is_older)
            .collect();
        assert!(older.len() <= 1, "{older:?}");
        older
            .first()
            .map(|version| std::fs::read_to_string(&version.location).unwrap())
    }

    /// Set when the file was changed, in seconds from the epoch.
    fn change_at(&self, path: &str, seconds: u64) {
        std::fs::File::options()
            .write(true)
            .open(self.full_path(path))
            .unwrap()
            .set_modified(UNIX_EPOCH + Duration::from_secs(seconds))
            .unwrap();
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

/// Which of the two is older does not change with which of them is in the instance.
#[tokio::test]
async fn should_tell_the_older_file_of_the_user_when_the_two_are_exchanged() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "newer");
    fixture.write(COPY_OF_MINE, "older");
    fixture.change_at(CONFIG, 2_000);
    fixture.change_at(COPY_OF_MINE, 1_000);
    assert_eq!(fixture.older().await.as_deref(), Some("older"));

    fixture.choose(Mine).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("older"));
    assert_eq!(fixture.older().await.as_deref(), Some("older"));
}

/// The next update drops the copies of the pack's files: one that may be the user's must not
/// become one.
#[tokio::test]
async fn should_keep_a_file_as_the_users_when_nothing_is_known_of_its_path() {
    let fixture = Fixture::new("pack").await;
    fixture
        .delivered_files
        .forget_delivered(&instance_id())
        .await
        .unwrap();
    fixture.write(CONFIG, "mine");
    fixture.write(COPY_OF_PACK, "pack");

    fixture.choose(Pack).await.unwrap();
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("pack"));
    assert_eq!(fixture.read(COPY_OF_MINE).as_deref(), Some("mine"));

    fixture.choose(Mine).await.unwrap();
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
    assert_eq!(fixture.read(COPY_OF_MINE).as_deref(), Some("pack"));
    assert_eq!(fixture.read(COPY_OF_PACK), None);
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
    fixture.write(&format!("{COPY_OF_PACK}.disabled"), "pack");

    fixture.choose(Pack).await.unwrap();

    assert_eq!(
        fixture.read("config/a.toml.disabled").as_deref(),
        Some("pack")
    );
    assert_eq!(fixture.read(CONFIG), None);
    let copy = format!("{COPY_OF_MINE}.disabled");
    assert_eq!(fixture.read(&copy).as_deref(), Some("mine"));
}

/// Deleted while disabled, and brought back by the pack meanwhile.
#[tokio::test]
async fn should_disable_the_file_when_the_chosen_copy_was_taken_out_disabled() {
    let fixture = Fixture::new("pack").await;
    fixture.write("config/a.toml.disabled", "mine");
    fixture.drop_from_pack("pack").await;
    fixture.remove().await.unwrap();
    fixture.write(CONFIG, "pack");

    fixture.choose(Mine).await.unwrap();

    assert_eq!(
        fixture.read("config/a.toml.disabled").as_deref(),
        Some("mine")
    );
    assert_eq!(fixture.read(CONFIG), None);
    assert_eq!(fixture.read(COPY_OF_PACK).as_deref(), Some("pack"));

    fixture.choose(Pack).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("pack"));
    assert_eq!(fixture.read("config/a.toml.disabled"), None);
    let copy = format!("{COPY_OF_MINE}.disabled");
    assert_eq!(fixture.read(&copy).as_deref(), Some("mine"));
}

#[tokio::test]
async fn should_not_write_over_a_disabled_file_beside_the_one_in_place() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "pack");
    fixture.write("config/a.toml.disabled", "other");
    fixture.write(&format!("{COPY_OF_MINE}.disabled"), "mine");

    fixture.choose(Mine).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
    assert_eq!(
        fixture.read("config/a.toml.disabled").as_deref(),
        Some("other")
    );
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

/// Not told by the list, but asked for all the same.
#[tokio::test]
async fn should_change_nothing_when_a_folder_of_copies_is_chosen() {
    let fixture = Fixture::new("pack").await;
    let inside = format!("{COPY_OF_PACK}/b.toml");
    fixture.write(CONFIG, "mine");
    fixture.write(&inside, "pack");

    fixture.choose(Pack).await.unwrap();

    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
    assert_eq!(fixture.read(&inside).as_deref(), Some("pack"));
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

impl Fixture {
    /// The last pack that went in no longer had the config, which the user had changed.
    async fn drop_from_pack(&self, delivered: &str) {
        let sha1 = FileHash::new(
            HashAlgorithm::Sha1,
            sha1_smol::Sha1::from(delivered).hexdigest(),
        )
        .unwrap();
        let dropped = DroppedPackFiles {
            keep: vec![(CONFIG.to_owned(), sha1)],
            ..DroppedPackFiles::default()
        };
        self.delivered_files
            .finish_delivery(&instance_id(), &[], &dropped)
            .await
            .unwrap();
    }

    /// Whether deleting the config is told to lose a copy; `None` when it cannot be deleted.
    async fn removal(&self) -> Option<bool> {
        let choices = self.list.execute(instance_id()).await.unwrap();
        choices
            .first()
            .and_then(|choice| choice.removal)
            .map(|removal| removal.drops_copy)
    }

    async fn remove(&self) -> Result<(), InstanceError> {
        let path = ContentPath::parse(CONFIG).unwrap();
        self.choose.remove_dropped(instance_id(), path).await
    }
}

#[tokio::test]
async fn should_offer_to_delete_a_changed_file_when_the_pack_dropped_it() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");
    fixture.drop_from_pack("pack").await;

    assert_eq!(fixture.versions().await, [version(Mine, true, "mine")]);
    assert_eq!(fixture.removal().await, Some(false));
}

/// Deleted, it can be put back; what the pack delivered there stays known.
#[tokio::test]
async fn should_keep_a_deleted_file_as_a_copy_when_it_is_removed() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");
    fixture.drop_from_pack("pack").await;

    fixture.remove().await.unwrap();

    assert_eq!(fixture.read(CONFIG), None);
    assert_eq!(fixture.versions().await, [version(Mine, false, "mine")]);
    assert_eq!(fixture.removal().await, None);
    assert!(fixture.full_path("config").exists());
    assert_eq!(fixture.backups(), 0);

    fixture.choose(Mine).await.unwrap();
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
    // Not offered for deletion until a pack is found without it again.
    assert_eq!(fixture.versions().await, []);
    let known = fixture
        .delivered_files
        .known_files(&instance_id())
        .await
        .unwrap();
    assert!(known[CONFIG].delivered.is_some(), "{known:?}");
}

/// The game may write its default where the deleted file was.
#[tokio::test]
async fn should_not_offer_to_delete_a_file_made_after_the_dropped_one_was_deleted() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");
    fixture.drop_from_pack("pack").await;
    fixture.remove().await.unwrap();

    fixture.write(CONFIG, "default");

    assert_eq!(fixture.removal().await, None);
}

#[tokio::test]
async fn should_tell_that_a_copy_is_lost_when_the_dropped_file_has_one() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");
    fixture.write(COPY_OF_MINE, "older");
    fixture.drop_from_pack("pack").await;
    assert_eq!(fixture.removal().await, Some(true));

    fixture.remove().await.unwrap();

    assert_eq!(fixture.read(COPY_OF_MINE).as_deref(), Some("mine"));
}

#[tokio::test]
async fn should_delete_a_disabled_dropped_file_and_bring_it_back_disabled() {
    let fixture = Fixture::new("pack").await;
    fixture.write("config/a.toml.disabled", "mine");
    fixture.drop_from_pack("pack").await;

    fixture.remove().await.unwrap();

    assert_eq!(fixture.read("config/a.toml.disabled"), None);
    assert_eq!(fixture.versions().await, [version(Mine, false, "mine")]);

    fixture.choose(Mine).await.unwrap();

    assert_eq!(
        fixture.read("config/a.toml.disabled").as_deref(),
        Some("mine")
    );
    assert_eq!(fixture.read(CONFIG), None);
    assert_eq!(fixture.versions().await, []);
}

#[tokio::test]
async fn should_keep_the_copy_of_a_disabled_file_disabled_when_it_cannot_be_put_back() {
    let fixture = Fixture::new("pack").await;
    fixture.write("config/a.toml.disabled", "mine");
    fixture.drop_from_pack("pack").await;
    fixture.remove().await.unwrap();

    *fixture.files.hook.0.lock().unwrap() = Some("mine");
    fixture.choose(Mine).await.unwrap_err();
    *fixture.files.hook.0.lock().unwrap() = None;
    fixture.choose(Mine).await.unwrap();

    assert_eq!(
        fixture.read("config/a.toml.disabled").as_deref(),
        Some("mine")
    );
    assert_eq!(fixture.read(CONFIG), None);
}

/// The newer file takes the place of the older copy, whichever of the two was disabled.
#[tokio::test]
async fn should_keep_one_copy_when_a_disabled_file_and_an_enabled_one_are_deleted_in_turn() {
    let fixture = Fixture::new("pack").await;
    fixture.write("config/a.toml.disabled", "older");
    fixture.drop_from_pack("pack").await;
    fixture.remove().await.unwrap();

    fixture.write(CONFIG, "newer");
    fixture.drop_from_pack("pack").await;
    fixture.remove().await.unwrap();

    assert_eq!(fixture.versions().await, [version(Mine, false, "newer")]);
    fixture.choose(Mine).await.unwrap();
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("newer"));
    assert_eq!(fixture.read("config/a.toml.disabled"), None);
}

/// A list from before an update or an edit must not take a file away.
#[tokio::test]
async fn should_delete_nothing_when_the_file_is_not_a_dropped_one() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");

    fixture.remove().await.unwrap();
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
    assert_eq!(fixture.removal().await, None);

    // As the pack had it.
    fixture.drop_from_pack("pack").await;
    fixture.write(CONFIG, "pack");
    fixture.remove().await.unwrap();
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("pack"));
    assert_eq!(fixture.versions().await, []);
}

#[tokio::test]
async fn should_refuse_to_delete_when_the_game_runs() {
    let fixture = Fixture::new("pack").await;
    fixture.write(CONFIG, "mine");
    fixture.drop_from_pack("pack").await;
    *fixture.games.0.lock().unwrap() = Some(uuid::Uuid::new_v4());

    let result = fixture.remove().await;

    assert!(
        matches!(result, Err(InstanceError::InstanceAlreadyRunning { .. })),
        "{result:?}"
    );
    assert_eq!(fixture.read(CONFIG).as_deref(), Some("mine"));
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
