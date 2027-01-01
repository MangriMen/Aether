//! Delivering a pack over the files the user edited. Deliveries cut short are in
//! `update_instance_test`, which can kill a run at a file.
use crate::{
    features::{
        instance::{
            ContentPath, ContentSource, ContentType, ContentVersionId, DeliveredFileStorage,
            FileSide, InstallFileEntry, InstallPlan, InstanceError, InstanceId, PackFile,
            PackFileDelivery, PendingPack, ResolveTarget, infra::SqliteDeliveredFileStorage,
        },
        minecraft::{GameVersion, ModLoader},
    },
    shared::{
        hash::{FileHash, HashAlgorithm},
        web_url::HttpsUrl,
    },
};

use super::common::*;

const COPIES: &str = ".metadata/pack-copies";

/// Installed from version `v1` of the pack of `packwiz`, though not one file of it is there yet.
pub(super) async fn pack_instance() -> Fixture {
    let mut fixture = Fixture::new().await;
    fixture.pack_info = Some(installed_from(&plugin("packwiz"), PACK_ID));
    fixture
}

/// Deliver `version` of the pack: `files` it lists, and `overrides` as `(path, body)`.
pub(super) async fn try_deliver(
    fixture: &Fixture,
    version: &str,
    files: Vec<InstallFileEntry>,
    overrides: &[(&str, &str)],
) -> Result<(InstanceId, usize), InstanceError> {
    let named: Vec<(String, &str)> = overrides
        .iter()
        .map(|(path, body)| (format!("overrides/{path}"), *body))
        .collect();
    let entries: Vec<(&str, &str)> = named
        .iter()
        .map(|(path, body)| (path.as_str(), *body))
        .collect();
    let plan = InstallPlan {
        overrides: archive_overrides(zip_archive(fixture, &entries)),
        ..existing(files)
    };
    let origin = pack_of(&plugin("packwiz"));
    let target = ResolveTarget::Existing {
        instance_id: InstanceId::try_from(INSTANCE_ID).unwrap(),
        game_version: GameVersion::from_static("1.21.1"),
        loader: Some(ModLoader::Fabric),
    };

    let executor = fixture.executor();
    let progress = executor.begin(&target, &origin.content_id, None).await;
    let pack = PendingPack {
        version: Some(ContentVersionId::try_from(version).unwrap()),
    };
    let result = executor
        .execute_in(plan, origin, Some(pack), &progress)
        .await;
    result.map(|instance_id| (instance_id, progress.files_to_choose()))
}

async fn deliver(fixture: &Fixture, version: &str, overrides: &[(&str, &str)]) {
    try_deliver(fixture, version, vec![], overrides)
        .await
        .unwrap();
}

/// [`deliver`], telling in how many files the user was left a choice.
async fn deliver_counting(fixture: &Fixture, version: &str, overrides: &[(&str, &str)]) -> usize {
    let (_, files_to_choose) = try_deliver(fixture, version, vec![], overrides)
        .await
        .unwrap();
    files_to_choose
}

fn read(fixture: &Fixture, path: &str) -> Option<String> {
    fixture.instance_file(INSTANCE_ID, path)
}

fn copies(fixture: &Fixture) -> Vec<String> {
    fixture
        .instance_files(INSTANCE_ID)
        .into_iter()
        .filter_map(|path| {
            Some(
                path.strip_prefix(COPIES)?
                    .trim_start_matches('/')
                    .to_owned(),
            )
        })
        .collect()
}

/// The bug: an update wrote over every config, edited or not, changed by the pack or not.
#[tokio::test]
async fn should_keep_only_the_edited_files_when_the_pack_is_updated() {
    let fixture = pack_instance().await;
    deliver(
        &fixture,
        "v1",
        &[
            ("config/untouched.toml", "1"),
            ("config/edited.toml", "same"),
            ("config/deleted.toml", "1"),
        ],
    )
    .await;
    fixture.put("config/edited.toml", "mine");
    fixture.remove_file("config/deleted.toml");

    deliver(
        &fixture,
        "v2",
        &[
            ("config/untouched.toml", "2"),
            ("config/edited.toml", "same"),
            ("config/deleted.toml", "2"),
        ],
    )
    .await;

    assert_eq!(
        read(&fixture, "config/untouched.toml").as_deref(),
        Some("2")
    );
    assert_eq!(
        read(&fixture, "config/edited.toml").as_deref(),
        Some("mine")
    );
    assert_eq!(read(&fixture, "config/deleted.toml").as_deref(), Some("2"));
    // The pack has nothing new to say of the edited one.
    assert!(copies(&fixture).is_empty());
}

/// Edited by the user and changed by the pack: the pack's version waits as a copy, for as long as
/// it is the pack's, and a newer one takes its place.
#[tokio::test]
async fn should_keep_the_packs_version_as_a_copy_when_both_changed_a_file() {
    let fixture = pack_instance().await;
    let copy = format!("{COPIES}/pack/config/a.toml");
    deliver(&fixture, "v1", &[("config/a.toml", "1")]).await;
    fixture.put("config/a.toml", "mine");

    for (version, body) in [("v2", "2"), ("v3", "2"), ("v4", "4")] {
        deliver(&fixture, version, &[("config/a.toml", body)]).await;

        assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("mine"));
        assert_eq!(read(&fixture, &copy).as_deref(), Some(body), "{version}");
    }

    // The user took the pack's version: there is nothing left to choose.
    fixture.put("config/a.toml", "4");
    deliver(&fixture, "v5", &[("config/a.toml", "5")]).await;

    assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("5"));
    assert!(copies(&fixture).is_empty());
}

/// Any other plan in between says nothing of the pack's files, and does not make them forgotten.
#[tokio::test]
async fn should_know_the_packs_files_when_another_plan_ran_between_its_updates() {
    let fixture = pack_instance().await;
    let v1 = [("config/edited.toml", "1"), ("config/untouched.toml", "1")];
    deliver(&fixture, "v1", &v1).await;
    fixture.put("config/edited.toml", "mine");

    fixture
        .execute(
            existing(vec![hashed("https://cdn.example/mod.jar", "mods/mod.jar")]),
            &plugin("other"),
        )
        .await
        .unwrap();
    deliver(
        &fixture,
        "v2",
        &[("config/edited.toml", "1"), ("config/untouched.toml", "2")],
    )
    .await;

    assert_eq!(
        read(&fixture, "config/edited.toml").as_deref(),
        Some("mine")
    );
    assert_eq!(
        read(&fixture, "config/untouched.toml").as_deref(),
        Some("2")
    );
    assert!(copies(&fixture).is_empty());
}

#[tokio::test]
async fn should_keep_the_packs_version_disabled_when_the_edited_file_is() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/a.toml", "1")]).await;
    fixture.remove_file("config/a.toml");
    fixture.put("config/a.toml.disabled", "mine");

    deliver(&fixture, "v2", &[("config/a.toml", "2")]).await;

    assert_eq!(copies(&fixture), ["pack/config/a.toml.disabled"]);
}

/// The version that is installed already, again: also what the pack did not change is offered.
#[tokio::test]
async fn should_offer_the_packs_files_when_the_same_version_is_installed_again() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/a.toml", "1")]).await;
    fixture.put("config/a.toml", "broken");

    deliver(&fixture, "v1", &[("config/a.toml", "1")]).await;

    assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("broken"));
    assert_eq!(
        read(&fixture, &format!("{COPIES}/pack/config/a.toml")).as_deref(),
        Some("1")
    );
}

/// A pack installed before its files were remembered: which are edited is not known, so they are
/// replaced and kept as copies. The settings of the game and the servers are surely the user's.
#[tokio::test]
async fn should_replace_files_with_a_copy_when_the_pack_was_not_remembered() {
    let fixture = pack_instance().await;
    fixture.put("config/a.toml", "old");
    fixture.put("options.txt", "my keys");

    deliver(
        &fixture,
        "v2",
        &[("config/a.toml", "2"), ("options.txt", "pack keys")],
    )
    .await;

    assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("2"));
    assert_eq!(read(&fixture, "options.txt").as_deref(), Some("my keys"));
    assert_eq!(copies(&fixture), ["mine/config/a.toml", "pack/options.txt"]);
    assert_eq!(
        read(&fixture, &format!("{COPIES}/mine/config/a.toml")).as_deref(),
        Some("old")
    );
}

/// What such a pack recorded of a file tells an edited one all the same.
#[tokio::test]
async fn should_go_by_the_record_when_the_pack_was_not_remembered() {
    let fixture = pack_instance().await;
    let pack = Some(pack_of(&plugin("packwiz")));
    for path in ["shaderpacks/a.zip.txt", "shaderpacks/b.zip.txt"] {
        fixture.put_installed(path, "1", pack.clone()).await;
    }
    fixture.put("shaderpacks/a.zip.txt", "mine");

    deliver(
        &fixture,
        "v2",
        &[
            ("shaderpacks/a.zip.txt", "2"),
            ("shaderpacks/b.zip.txt", "2"),
        ],
    )
    .await;

    assert_eq!(
        read(&fixture, "shaderpacks/a.zip.txt").as_deref(),
        Some("mine")
    );
    assert_eq!(
        read(&fixture, "shaderpacks/b.zip.txt").as_deref(),
        Some("2")
    );
    assert_eq!(copies(&fixture), ["pack/shaderpacks/a.zip.txt"]);
}

/// A pack lists a config among its files in one version and ships it as an override in the
/// other: what it delivered is known either way.
#[tokio::test]
async fn should_keep_an_edited_file_when_the_pack_moves_it_between_its_files_and_overrides() {
    let url = "https://cdn.example/a.toml";
    for listed_first in [true, false] {
        let fixture = pack_instance().await;
        let listed = || vec![hashed(url, "config/a.toml")];
        let shipped = [("config/a.toml", "shipped")];

        if listed_first {
            try_deliver(&fixture, "v1", listed(), &[]).await.unwrap();
        } else {
            deliver(&fixture, "v1", &shipped).await;
        }
        fixture.put("config/a.toml", "mine");
        if listed_first {
            deliver(&fixture, "v2", &shipped).await;
        } else {
            try_deliver(&fixture, "v2", listed(), &[]).await.unwrap();
        }

        assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("mine"));
        assert_eq!(
            read(&fixture, &format!("{COPIES}/pack/config/a.toml")).as_deref(),
            Some(if listed_first { "shipped" } else { url })
        );
    }
}

/// What the pack no longer has goes while it is untouched, whether the pack listed it or shipped
/// it as an override; the folders it leaves empty go too, but for those right in the instance.
#[tokio::test]
async fn should_remove_only_the_untouched_files_when_the_pack_drops_them() {
    let fixture = pack_instance().await;
    let listed = ["config/listed/edited.toml", "config/listed/untouched.toml"]
        .map(|path| hashed(&format!("https://cdn.example/{path}"), path));
    try_deliver(
        &fixture,
        "v1",
        listed.to_vec(),
        &[
            ("kubejs/server_scripts/edited.js", "1"),
            ("kubejs/server_scripts/untouched.js", "1"),
            ("defaultconfigs/a/b/untouched.toml", "1"),
        ],
    )
    .await
    .unwrap();
    fixture.put("config/listed/edited.toml", "mine");
    fixture.put("kubejs/server_scripts/edited.js", "mine");

    deliver(&fixture, "v2", &[]).await;

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [
            "config/listed/edited.toml",
            "kubejs/server_scripts/edited.js"
        ]
    );
    let instance_dir = fixture
        .location_info
        .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap());
    assert!(!instance_dir.join("defaultconfigs/a").exists());
    assert!(instance_dir.join("defaultconfigs").exists());
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
}

/// An edited file the pack drops stays, over later updates too, and is still known as edited when
/// a version brings it back: the older copy of the user's is not pushed out.
#[tokio::test]
async fn should_keep_an_edited_file_when_the_pack_drops_it_and_brings_it_back() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/a.toml", "1")]).await;
    fixture.put("config/a.toml", "mine");
    fixture.put(&format!("{COPIES}/mine/config/a.toml"), "older");

    deliver(&fixture, "v2", &[]).await;
    deliver(&fixture, "v3", &[]).await;
    deliver(&fixture, "v4", &[("config/a.toml", "1")]).await;

    assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("mine"));
    assert_eq!(
        read(&fixture, &format!("{COPIES}/mine/config/a.toml")).as_deref(),
        Some("older")
    );
}

/// The update that drops an edited file tells of it; the ones after it do not tell again.
#[tokio::test]
async fn should_count_a_dropped_file_to_choose_only_when_it_is_first_dropped() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/a.toml", "1")]).await;
    fixture.put("config/a.toml", "mine");

    assert_eq!(deliver_counting(&fixture, "v2", &[]).await, 1);
    assert_eq!(deliver_counting(&fixture, "v3", &[]).await, 0);
}

/// A path the pack has again is no longer remembered as dropped, though nothing was written there.
#[tokio::test]
async fn should_not_call_a_file_dropped_when_the_pack_has_it_again() {
    let fixture = pack_instance().await;
    let storage = SqliteDeliveredFileStorage::new(fixture.pack_storage.pool().clone());
    let instance_id = InstanceId::try_from(INSTANCE_ID).unwrap();
    deliver(&fixture, "v1", &[("config/a.toml", "1")]).await;
    fixture.put("config/a.toml", "mine");
    deliver(&fixture, "v2", &[]).await;
    assert!(storage.known_files(&instance_id).await.unwrap()["config/a.toml"].dropped);

    // Another plan's file is at the path now, so the pack's is left out.
    fixture
        .put_installed("config/a.toml", "mine", Some(pack_of(&plugin("other"))))
        .await;
    deliver(&fixture, "v3", &[("config/a.toml", "3")]).await;

    assert!(!storage.known_files(&instance_id).await.unwrap()["config/a.toml"].dropped);
}

/// The settings of the game, the worlds, and a file another plan installed at the path are not
/// the pack's to take out.
#[tokio::test]
async fn should_leave_the_users_files_when_the_pack_drops_them() {
    let fixture = pack_instance().await;
    deliver(
        &fixture,
        "v1",
        &[
            ("options.txt", "1"),
            ("saves/World/level.dat", "1"),
            ("config/taken.toml", "1"),
        ],
    )
    .await;
    fixture
        .put_installed("config/taken.toml", "1", Some(pack_of(&plugin("other"))))
        .await;

    deliver(&fixture, "v2", &[]).await;

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["config/taken.toml", "options.txt", "saves/World/level.dat"]
    );
}

/// The user turned the file the other way: it is the pack's file still.
#[tokio::test]
async fn should_remove_a_dropped_file_when_the_user_disabled_it() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/a.toml", "1")]).await;
    fixture.remove_file("config/a.toml");
    fixture.put("config/a.toml.disabled", "1");

    deliver(&fixture, "v2", &[]).await;

    assert!(fixture.instance_files(INSTANCE_ID).is_empty());
}

/// Rolled back, a removed file is where it was, spelled as it was, and the next update still
/// takes it out.
#[tokio::test]
async fn should_put_a_dropped_file_back_when_the_delivery_fails() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/Sub/Mod.toml", "1")]).await;
    let before = snapshot(&fixture);
    // Remembering the delivery deletes rows, after the removals.
    sqlx::query(
        "CREATE TRIGGER held BEFORE DELETE ON pack_delivered_files BEGIN SELECT RAISE(ABORT, 'held'); END",
    )
    .execute(fixture.pack_storage.pool())
    .await
    .unwrap();

    try_deliver(&fixture, "v2", vec![], &[]).await.unwrap_err();

    assert_eq!(snapshot(&fixture), before);
    sqlx::query("DROP TRIGGER held")
        .execute(fixture.pack_storage.pool())
        .await
        .unwrap();
    deliver(&fixture, "v2", &[]).await;
    assert!(fixture.instance_files(INSTANCE_ID).is_empty());
}

/// A run killed before it got to a file leaves it remembered as on its way only. When the pack
/// has it no more, what is at the path is the user's, and nothing is remembered of it.
#[tokio::test]
async fn should_leave_a_file_of_the_users_when_only_an_interrupted_delivery_brought_it() {
    let fixture = pack_instance().await;
    let storage = SqliteDeliveredFileStorage::new(fixture.pack_storage.pool().clone());
    let instance_id = InstanceId::try_from(INSTANCE_ID).unwrap();
    let on_its_way = PackFileDelivery {
        path_key: "config/a.toml".to_owned(),
        sha1: sha1_hash("2"),
        base: None,
    };
    storage
        .begin_delivery(&instance_id, &[on_its_way])
        .await
        .unwrap();
    fixture.put("config/a.toml", "mine");

    deliver(&fixture, "v3", &[]).await;

    assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("mine"));
    assert!(storage.known_files(&instance_id).await.unwrap().is_empty());
}

/// A dropped file that cannot be read does not undo the update, and goes with a later one.
#[cfg(windows)]
#[tokio::test]
async fn should_go_on_when_a_dropped_file_is_held_open() {
    use std::os::windows::fs::OpenOptionsExt;

    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/held.toml", "1")]).await;
    let path = fixture
        .location_info
        .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
        .join("config/held.toml");
    let held = std::fs::OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(&path)
        .unwrap();

    deliver(&fixture, "v2", &[]).await;

    drop(held);
    assert_eq!(read(&fixture, "config/held.toml").as_deref(), Some("1"));
    deliver(&fixture, "v3", &[]).await;
    assert!(fixture.instance_files(INSTANCE_ID).is_empty());
}

/// A content listing records the files of a content folder without an owner: they are still the
/// pack's to take out.
#[tokio::test]
async fn should_remove_a_dropped_file_when_its_record_has_no_owner() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("shaderpacks/a.zip.txt", "1")]).await;
    fixture
        .put_installed("shaderpacks/a.zip.txt", "1", None)
        .await;

    deliver(&fixture, "v2", &[]).await;

    assert!(fixture.instance_files(INSTANCE_ID).is_empty());
}

/// A file the pack now has for servers only: it goes, as any the instance no longer gets.
#[tokio::test]
async fn should_remove_a_file_when_the_pack_no_longer_selects_it() {
    let fixture = pack_instance().await;
    let mut listed = hashed("https://cdn.example/a.toml", "config/a.toml");
    try_deliver(&fixture, "v1", vec![listed.clone()], &[])
        .await
        .unwrap();
    listed.side = FileSide::Server;

    try_deliver(&fixture, "v2", vec![listed], &[])
        .await
        .unwrap();

    assert!(fixture.instance_files(INSTANCE_ID).is_empty());
}

/// Its copy is that of the one file, however the pack's list named it.
#[rstest::rstest]
#[case::listed_enabled("config/a.toml")]
#[case::listed_disabled("config/a.toml.disabled")]
#[tokio::test]
async fn should_keep_a_disabled_file_as_a_disabled_copy_when_no_longer_selected(
    #[case] path: &str,
) {
    let fixture = pack_instance().await;
    let mut listed = hashed("https://cdn.example/a.toml", path);
    try_deliver(&fixture, "v1", vec![listed.clone()], &[])
        .await
        .unwrap();
    fixture.remove_file(path);
    fixture.put("config/a.toml.disabled", "mine");
    fixture.put(&format!("{COPIES}/mine/config/a.toml"), "older");
    listed.side = FileSide::Server;

    try_deliver(&fixture, "v2", vec![listed], &[])
        .await
        .unwrap();

    assert_eq!(copies(&fixture), ["mine/config/a.toml.disabled"]);
}

/// The enabled file beside one the pack ships disabled is another file, not the pack's.
#[tokio::test]
async fn should_leave_the_enabled_file_beside_a_dropped_disabled_one() {
    let fixture = pack_instance().await;
    let mut listed = hashed("https://cdn.example/a.toml", "config/a.toml.disabled");
    try_deliver(&fixture, "v1", vec![listed.clone()], &[])
        .await
        .unwrap();
    fixture.put("config/a.toml", "mine");
    listed.side = FileSide::Server;

    try_deliver(&fixture, "v2", vec![listed], &[])
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["config/a.toml"]);
}

#[tokio::test]
async fn should_leave_a_file_disabled_twice_and_the_older_copy() {
    let fixture = pack_instance().await;
    let mut listed = hashed("https://cdn.example/a.toml", "config/a.toml.disabled");
    try_deliver(&fixture, "v1", vec![listed.clone()], &[])
        .await
        .unwrap();
    fixture.remove_file("config/a.toml.disabled");
    fixture.put("config/a.toml.disabled.disabled", "mine");
    fixture.put(&format!("{COPIES}/mine/config/a.toml"), "older");
    listed.side = FileSide::Server;

    try_deliver(&fixture, "v2", vec![listed], &[])
        .await
        .unwrap();

    assert_eq!(
        read(&fixture, "config/a.toml.disabled.disabled").as_deref(),
        Some("mine")
    );
    assert_eq!(copies(&fixture), ["mine/config/a.toml"]);
}

#[tokio::test]
async fn should_keep_a_disabled_file_as_a_disabled_copy_when_it_is_replaced() {
    let fixture = pack_instance().await;
    fixture.put("config/a.toml.disabled", "old");

    deliver(&fixture, "v2", &[("config/a.toml", "2")]).await;

    assert_eq!(
        read(&fixture, "config/a.toml.disabled").as_deref(),
        Some("2")
    );
    assert_eq!(copies(&fixture), ["mine/config/a.toml.disabled"]);
}

/// The settings of the game stay the user's also when the pack only stops selecting them.
#[tokio::test]
async fn should_keep_the_settings_of_the_game_when_the_pack_no_longer_selects_them() {
    let fixture = pack_instance().await;
    let mut listed = hashed("https://cdn.example/options.txt", "options.txt");
    try_deliver(&fixture, "v1", vec![listed.clone()], &[])
        .await
        .unwrap();
    listed.side = FileSide::Server;

    try_deliver(&fixture, "v2", vec![listed], &[])
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["options.txt"]);
}

/// Installed before its files were remembered, and the dropped one cannot be read: it is known
/// all the same, and goes with a later update.
#[cfg(windows)]
#[tokio::test]
async fn should_remember_a_dropped_file_when_only_its_record_told_of_it() {
    use std::os::windows::fs::OpenOptionsExt;

    let fixture = pack_instance().await;
    fixture
        .put_installed("config/held.toml", "1", Some(pack_of(&plugin("packwiz"))))
        .await;
    let path = fixture
        .location_info
        .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
        .join("config/held.toml");
    let held = std::fs::OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(&path)
        .unwrap();

    deliver(&fixture, "v2", &[]).await;

    drop(held);
    deliver(&fixture, "v3", &[]).await;
    assert!(fixture.instance_files(INSTANCE_ID).is_empty());
}

/// Only at the top of an instance is the folder the launcher's.
#[tokio::test]
async fn should_remove_a_dropped_file_when_a_folder_is_named_as_the_launchers() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/.metadata/a.toml", "1")]).await;

    deliver(&fixture, "v2", &[]).await;

    assert!(fixture.instance_files(INSTANCE_ID).is_empty());
}

/// The files of a world make sense only together: one that is there is left alone as a whole,
/// one that is not is put in.
#[tokio::test]
async fn should_leave_a_world_alone_when_the_instance_has_it() {
    let fixture = pack_instance().await;
    fixture.put("saves/Played/level.dat", "played");

    deliver(
        &fixture,
        "v2",
        &[
            ("saves/Played/level.dat", "pack"),
            ("saves/Played/region/r.0.0.mca", "pack"),
            ("saves/New/level.dat", "pack"),
        ],
    )
    .await;

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["saves/New/level.dat", "saves/Played/level.dat"]
    );
    assert_eq!(
        read(&fixture, "saves/Played/level.dat").as_deref(),
        Some("played")
    );
}

/// A mod the pack ships disabled and the user enabled is updated where it is: a second, disabled
/// copy next to it would be the one the pack keeps updating.
#[tokio::test]
async fn should_update_the_enabled_mod_when_the_pack_ships_it_disabled() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("mods/extra.jar.disabled", "1")]).await;
    fixture.remove_file("mods/extra.jar.disabled");
    fixture.put_installed("mods/extra.jar", "1", None).await;

    deliver(&fixture, "v2", &[("mods/extra.jar.disabled", "2")]).await;

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/extra.jar"]);
    assert_eq!(read(&fixture, "mods/extra.jar").as_deref(), Some("2"));
    // The old record is not of this file.
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
}

/// The same for a mod the pack lists among its files.
#[tokio::test]
async fn should_update_the_enabled_mod_when_the_pack_lists_it_disabled() {
    let fixture = pack_instance().await;
    let listed = |url| vec![hashed(url, "mods/extra.jar.disabled")];
    try_deliver(&fixture, "v1", listed("https://cdn.example/1.jar"), &[])
        .await
        .unwrap();
    fixture.remove_file("mods/extra.jar.disabled");
    fixture
        .put_installed("mods/extra.jar", "https://cdn.example/1.jar", None)
        .await;

    let url = "https://cdn.example/2.jar";
    try_deliver(&fixture, "v2", listed(url), &[]).await.unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/extra.jar"]);
    assert_eq!(read(&fixture, "mods/extra.jar").as_deref(), Some(url));
    // The old record is not of this file.
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(
        records.keys().collect::<Vec<_>>(),
        ["mods/extra.jar.disabled"]
    );
}

/// A run cut short after it wrote the file leaves the old record: the next one finds the planned
/// bytes there already, and the record is still not of them.
#[tokio::test]
async fn should_forget_the_old_record_when_the_enabled_mod_is_the_planned_one_already() {
    let fixture = pack_instance().await;
    let url = "https://cdn.example/2.jar";
    fixture.put_installed("mods/extra.jar", "1", None).await;
    fixture.put("mods/extra.jar", url);

    let listed = vec![hashed(url, "mods/extra.jar.disabled")];
    try_deliver(&fixture, "v2", listed, &[]).await.unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/extra.jar"]);
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(
        records.keys().collect::<Vec<_>>(),
        ["mods/extra.jar.disabled"]
    );
}

/// The bug: a mod the pack lists enabled instead of disabled, or the other way round, was written
/// where it is and then removed as the one the pack dropped.
#[rstest::rstest]
#[case::enabled("mods/a.jar.disabled", "mods/a.jar", "https://cdn.example/2.jar")]
#[case::enabled_with_the_same_bytes(
    "mods/a.jar.disabled",
    "mods/a.jar",
    "https://cdn.example/1.jar"
)]
#[case::disabled_when_the_user_had_it_so(
    "mods/a.jar",
    "mods/a.jar.disabled",
    "https://cdn.example/2.jar"
)]
#[tokio::test]
async fn should_keep_the_mod_when_the_pack_lists_it_in_its_other_state(
    #[case] before: &str,
    #[case] after: &str,
    #[case] url: &str,
) {
    let fixture = pack_instance().await;
    let v1 = vec![hashed("https://cdn.example/1.jar", before)];
    try_deliver(&fixture, "v1", v1, &[]).await.unwrap();
    if before == "mods/a.jar" {
        fixture.remove_file("mods/a.jar");
        fixture.put("mods/a.jar.disabled", "https://cdn.example/1.jar");
    }

    let v2 = vec![hashed(url, after)];
    try_deliver(&fixture, "v2", v2, &[]).await.unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/a.jar.disabled"]);
    assert_eq!(read(&fixture, "mods/a.jar.disabled").as_deref(), Some(url));
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.keys().collect::<Vec<_>>(), [after]);
}

/// The same when the pack ships as an override the mod it listed disabled.
#[rstest::rstest]
#[case::enabled("mods/a.jar", &["mods/a.jar"])]
#[case::disabled("mods/a.jar.disabled", &[])]
#[tokio::test]
async fn should_keep_the_mod_when_an_override_takes_the_place_of_a_disabled_one(
    #[case] shipped: &str,
    #[case] recorded: &[&str],
) {
    let fixture = pack_instance().await;
    let v1 = vec![hashed("https://cdn.example/1.jar", "mods/a.jar.disabled")];
    try_deliver(&fixture, "v1", v1, &[]).await.unwrap();

    deliver(&fixture, "v2", &[(shipped, "2")]).await;

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/a.jar.disabled"]);
    assert_eq!(read(&fixture, "mods/a.jar.disabled").as_deref(), Some("2"));
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.keys().collect::<Vec<_>>(), recorded);
}

/// A listed config the pack ships disabled now is written where it is, not taken for a dropped
/// one afterwards.
#[tokio::test]
async fn should_keep_the_file_when_the_pack_lists_it_disabled_instead() {
    let fixture = pack_instance().await;
    let v1 = vec![hashed("https://cdn.example/1", "config/a.toml")];
    try_deliver(&fixture, "v1", v1, &[]).await.unwrap();

    let url = "https://cdn.example/2";
    let v2 = vec![hashed(url, "config/a.toml.disabled")];
    try_deliver(&fixture, "v2", v2, &[]).await.unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["config/a.toml"]);
    assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some(url));
}

/// A file named by the suffix alone is not the disabled state of any other.
#[tokio::test]
async fn should_put_a_file_in_when_it_is_named_disabled() {
    let fixture = pack_instance().await;

    for version in ["v1", "v2"] {
        deliver(&fixture, version, &[("config/mod/.disabled", version)]).await;

        assert_eq!(
            fixture.instance_files(INSTANCE_ID),
            ["config/mod/.disabled"]
        );
        assert_eq!(
            read(&fixture, "config/mod/.disabled").as_deref(),
            Some(version)
        );
    }
}

/// Unchanged when the run began, edited while the other files download: the edit is the user's,
/// not what the pack delivered.
#[tokio::test]
async fn should_know_an_edit_when_it_is_made_during_the_download() {
    let fixture = pack_instance().await;
    let url = "https://cdn.example/a.toml";
    let sha512 =
        crate::shared::hash::infra::hash_hex_async(HashAlgorithm::Sha512, url.as_bytes().to_vec())
            .await
            .unwrap();
    // As Modrinth lists its files: the sha1 is not the plan's to tell.
    let listed = InstallFileEntry::new(
        ContentSource::direct(
            HttpsUrl::parse(url).unwrap(),
            Some(FileHash::new(HashAlgorithm::Sha512, sha512).unwrap()),
        ),
        ContentPath::parse("config/a.toml").unwrap(),
        ContentType::Mod,
    );
    try_deliver(&fixture, "v1", vec![listed.clone()], &[])
        .await
        .unwrap();

    let path = fixture
        .location_info
        .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
        .join("config/a.toml");
    *fixture.downloader.edited_meanwhile.lock().unwrap() = Some((path, "mine"));
    let v2 = vec![listed, hashed("https://cdn.example/b.jar", "mods/b.jar")];
    try_deliver(&fixture, "v2", v2, &[]).await.unwrap();
    assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("mine"));

    let v3 = vec![hashed("https://cdn.example/3", "config/a.toml")];
    try_deliver(&fixture, "v3", v3, &[]).await.unwrap();

    assert_eq!(read(&fixture, "config/a.toml").as_deref(), Some("mine"));
    assert_eq!(
        read(&fixture, &format!("{COPIES}/pack/config/a.toml")).as_deref(),
        Some("https://cdn.example/3")
    );
}

/// A run that was rolled back put no world in: one of that name is the user's.
#[tokio::test]
async fn should_leave_a_world_alone_when_it_was_made_after_a_failed_delivery() {
    let fixture = pack_instance().await;
    let world = [
        ("saves/World/level.dat", "pack"),
        ("saves/World/region/r.0.0.mca", "pack"),
    ];
    let held = hold_a_removal(&fixture).await;
    try_deliver(&fixture, "v2", vec![], &world)
        .await
        .unwrap_err();
    std::fs::remove_dir(&held).unwrap();
    fixture.put("saves/World/level.dat", "played");

    deliver(&fixture, "v2", &world).await;

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["saves/World/level.dat"]
    );
    assert_eq!(
        read(&fixture, "saves/World/level.dat").as_deref(),
        Some("played")
    );
}

/// What a rolled back run leaves of the world is its empty folders: the next one puts it in.
#[tokio::test]
async fn should_put_a_world_in_when_the_delivery_before_was_rolled_back() {
    let fixture = pack_instance().await;
    let world = [
        ("saves/World/level.dat", "pack"),
        ("saves/World/region/r.0.0.mca", "pack"),
    ];
    let held = hold_a_removal(&fixture).await;
    try_deliver(&fixture, "v2", vec![], &world)
        .await
        .unwrap_err();
    std::fs::remove_dir(&held).unwrap();

    deliver(&fixture, "v2", &world).await;

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        world.map(|(path, _)| path)
    );
}

/// Make the next delivery fail at its end: the directory returned is at the path of a file the
/// pack drops, and cannot be removed as one.
async fn hold_a_removal(fixture: &Fixture) -> std::path::PathBuf {
    let held = fixture
        .location_info
        .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
        .join("mods/held.jar");
    std::fs::create_dir_all(&held).unwrap();
    fixture
        .record(
            "mods/held.jar",
            PackFile {
                installed_by: Some(pack_of(&plugin("packwiz"))),
                ..PackFile::from_hash("held.jar".into(), sha1_hash("held"))
            },
        )
        .await;
    held
}

/// Rolled back, the files and the copies are as they were, and what is remembered of the pack
/// still tells the edited file from the untouched one.
#[tokio::test]
async fn should_put_files_and_copies_back_when_a_delivery_fails() {
    let fixture = pack_instance().await;
    let v1 = [("config/edited.toml", "1"), ("config/untouched.toml", "1")];
    deliver(&fixture, "v1", &v1).await;
    fixture.put("config/edited.toml", "mine");
    let v2 = [("config/edited.toml", "2"), ("config/untouched.toml", "2")];
    deliver(&fixture, "v2", &v2).await;
    // Not known: it would be replaced, over an older copy.
    fixture.put("config/unknown.toml", "mine too");
    fixture.put(&format!("{COPIES}/mine/config/unknown.toml"), "older");
    let before = snapshot(&fixture);

    let held = hold_a_removal(&fixture).await;
    let v3 = [
        ("config/edited.toml", "3"),
        ("config/untouched.toml", "3"),
        ("config/unknown.toml", "3"),
    ];
    try_deliver(&fixture, "v3", vec![], &v3).await.unwrap_err();

    assert_eq!(snapshot(&fixture), before);
    assert!(fixture.staging_is_clean());

    std::fs::remove_dir(&held).unwrap();
    deliver(&fixture, "v3", &v3).await;

    assert_eq!(
        read(&fixture, "config/edited.toml").as_deref(),
        Some("mine")
    );
    assert_eq!(
        read(&fixture, "config/untouched.toml").as_deref(),
        Some("3")
    );
    assert_eq!(
        read(&fixture, &format!("{COPIES}/mine/config/unknown.toml")).as_deref(),
        Some("mine too")
    );
}

/// Every file of the instance with its body.
fn snapshot(fixture: &Fixture) -> Vec<(String, Option<String>)> {
    fixture
        .instance_files(INSTANCE_ID)
        .into_iter()
        .map(|path| {
            let body = read(fixture, &path);
            (path, body)
        })
        .collect()
}

/// On a file system that ignores case a path spelled otherwise is the same file.
#[cfg(windows)]
#[tokio::test]
async fn should_keep_an_edited_file_when_the_pack_spells_its_path_in_another_case() {
    let fixture = pack_instance().await;
    deliver(&fixture, "v1", &[("config/Mod.toml", "1")]).await;
    fixture.put("config/Mod.toml", "mine");

    deliver(&fixture, "v2", &[("config/mod.toml", "1")]).await;

    assert_eq!(read(&fixture, "config/Mod.toml").as_deref(), Some("mine"));
    assert!(copies(&fixture).is_empty());
}
