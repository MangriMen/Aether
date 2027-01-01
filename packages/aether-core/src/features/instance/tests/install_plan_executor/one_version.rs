//! An instance never holds two versions of one content.

use crate::features::instance::{
    FileSide, InstallFileEntry, InstallPlan, InstallReason, PackFile, PlanOrigin,
};

use super::{
    common::*,
    pack_edits::{pack_instance, try_deliver},
};

pub(super) const MODMENU: &str = "mOgUt4GM";

/// The plan of Mod Menu installed on its own, as `InstallContentUseCase` names it.
pub(super) fn modmenu_on_its_own() -> PlanOrigin {
    PlanOrigin {
        provider_id: modrinth_id(),
        content_id: MODMENU.try_into().unwrap(),
    }
}

/// Mod Menu's file of `version` at `path`, as the plan of `origin` recorded it.
pub(super) fn modmenu_record(
    path: &str,
    body: &str,
    version: &str,
    origin: PlanOrigin,
) -> PackFile {
    PackFile {
        installed_by: Some(origin),
        update_provider_id: Some(modrinth_id()),
        update: Some(modrinth_update(MODMENU, version)),
        ..PackFile::from_hash(file_name(path), sha1_hash(body))
    }
}

/// Mod Menu's file of `version`, as a `.mrpack` or Modrinth's mod plan lists it.
pub(super) fn modmenu_entry(version: &str) -> InstallFileEntry {
    identified(
        &format!(
            "https://cdn.modrinth.com/data/{MODMENU}/versions/{version}/modmenu-{version}.jar"
        ),
        &format!("mods/modmenu-{version}.jar"),
        "modrinth",
        MODMENU,
        version,
    )
}

/// A mod installed on its own over the pack's version of it replaces that file — never a second
/// jar next to it — and is the user's from then on.
#[tokio::test]
async fn should_replace_the_pack_version_of_a_mod_when_it_was_installed_on_its_own() {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    let pack = pack_of(&modrinth_id());
    fixture.put("mods/modmenu-v7.jar", "modmenu 7");
    fixture
        .record(
            "mods/modmenu-v7.jar",
            modmenu_record("mods/modmenu-v7.jar", "modmenu 7", "v7", pack.clone()),
        )
        .await;
    fixture.put_installed("mods/a.jar", "a", Some(pack)).await;

    fixture
        .execute_as(existing(vec![modmenu_entry("v9")]), modmenu_on_its_own())
        .await
        .unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["mods/a.jar", "mods/modmenu-v9.jar"]
    );
    let records = fixture.records(INSTANCE_ID).await;
    assert!(!records.contains_key("mods/modmenu-v7.jar"));
    assert_eq!(
        records["mods/modmenu-v9.jar"].installed_by,
        Some(modmenu_on_its_own())
    );
}

/// The pack's version the user disabled is replaced by one disabled file, as an update of the
/// mod itself leaves it.
#[tokio::test]
async fn should_keep_a_disabled_pack_mod_disabled_when_installed_on_its_own() {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    fixture.put("mods/modmenu-v7.jar.disabled", "modmenu 7");
    fixture
        .record(
            "mods/modmenu-v7.jar",
            modmenu_record(
                "mods/modmenu-v7.jar",
                "modmenu 7",
                "v7",
                pack_of(&modrinth_id()),
            ),
        )
        .await;

    fixture
        .execute_as(existing(vec![modmenu_entry("v9")]), modmenu_on_its_own())
        .await
        .unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["mods/modmenu-v9.jar.disabled"]
    );
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.len(), 1);
    assert_eq!(
        records["mods/modmenu-v9.jar"].installed_by,
        Some(modmenu_on_its_own())
    );
}

/// An update of the pack leaves a mod the user installed on its own as it is: not rolled back to
/// the pack's version, not joined by it, not taken back as the pack's.
#[tokio::test]
async fn should_leave_a_mod_alone_when_it_was_installed_on_its_own_and_a_pack_updates() {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    let pack = pack_of(&modrinth_id());
    fixture.put("mods/modmenu-v9.jar", "modmenu 9");
    fixture
        .record(
            "mods/modmenu-v9.jar",
            modmenu_record(
                "mods/modmenu-v9.jar",
                "modmenu 9",
                "v9",
                modmenu_on_its_own(),
            ),
        )
        .await;
    let a = "https://cdn.example/a.jar";

    fixture
        .execute_as(
            existing(vec![modmenu_entry("v8"), hashed(a, "mods/a.jar")]),
            pack.clone(),
        )
        .await
        .unwrap();

    assert_eq!(fixture.downloaded_urls(), [a]);
    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["mods/a.jar", "mods/modmenu-v9.jar"]
    );
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(
        records["mods/modmenu-v9.jar"].installed_by,
        Some(modmenu_on_its_own())
    );
    assert_eq!(records["mods/a.jar"].installed_by, Some(pack));
}

/// The pack's own copy left next to a mod installed on its own goes with the pack's next update;
/// the user's version stays.
#[tokio::test]
async fn should_remove_the_pack_copy_of_a_mod_when_it_was_installed_on_its_own() {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    let pack = pack_of(&modrinth_id());
    fixture.put("mods/modmenu-v7.jar", "modmenu 7");
    fixture
        .record(
            "mods/modmenu-v7.jar",
            modmenu_record("mods/modmenu-v7.jar", "modmenu 7", "v7", pack.clone()),
        )
        .await;
    fixture.put("mods/modmenu-v9.jar", "modmenu 9");
    fixture
        .record(
            "mods/modmenu-v9.jar",
            modmenu_record(
                "mods/modmenu-v9.jar",
                "modmenu 9",
                "v9",
                modmenu_on_its_own(),
            ),
        )
        .await;

    fixture
        .execute_as(existing(vec![modmenu_entry("v7")]), pack)
        .await
        .unwrap();

    assert!(fixture.downloaded_urls().is_empty());
    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/modmenu-v9.jar"]);
    assert_eq!(
        fixture
            .records(INSTANCE_ID)
            .await
            .keys()
            .collect::<Vec<_>>(),
        ["mods/modmenu-v9.jar"]
    );
}

/// The instance of a pack with Mod Menu 9, recorded with `installed_by` and `reason`.
async fn with_users_modmenu(
    installed_by: Option<PlanOrigin>,
    reason: Option<InstallReason>,
) -> Fixture {
    let fixture = pack_instance().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    fixture.put("mods/modmenu-v9.jar", "modmenu 9");
    fixture
        .record(
            "mods/modmenu-v9.jar",
            PackFile {
                installed_by,
                install_reason: reason,
                ..modmenu_record(
                    "mods/modmenu-v9.jar",
                    "modmenu 9",
                    "v9",
                    modmenu_on_its_own(),
                )
            },
        )
        .await;
    fixture
}

/// A file the user chose stays when the pack ships that content, and the pack's own copy goes: only
/// its record when the user's file has taken its place.
#[rstest::rstest]
#[case::without_an_owner(None, "mods/modmenu-v9.jar", "mods/modmenu-v7.jar")]
#[case::of_a_plugins_content(
    Some(PlanOrigin {
        provider_id: plugin("other"),
        content_id: "mod-menu".try_into().unwrap(),
    }),
    "mods/modmenu-v9.jar",
    "mods/modmenu-v7.jar"
)]
#[case::disabled(None, "mods/modmenu-v9.jar.disabled", "mods/modmenu-v7.jar")]
#[case::disabled_in_place_of_the_packs(
    None,
    "mods/modmenu-v9.jar.disabled",
    "mods/modmenu-v9.jar.disabled"
)]
#[tokio::test]
async fn should_keep_the_users_file_when_the_pack_ships_that_content(
    #[case] installed_by: Option<PlanOrigin>,
    #[case] on_disk: &str,
    #[case] packs: &str,
) {
    let fixture = with_users_modmenu(installed_by.clone(), Some(InstallReason::Requested)).await;
    fixture.remove_file("mods/modmenu-v9.jar");
    let pack = pack_of(&plugin("packwiz"));
    fixture.put(packs, "modmenu 7");
    fixture
        .record(packs, modmenu_record(packs, "modmenu 7", "v7", pack))
        .await;
    fixture.put(on_disk, "modmenu 9");

    try_deliver(&fixture, "v2", vec![modmenu_entry("v8")], &[])
        .await
        .unwrap();

    assert!(fixture.downloaded_urls().is_empty());
    assert_eq!(fixture.instance_files(INSTANCE_ID), [on_disk]);
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.len(), 1);
    let record = &records["mods/modmenu-v9.jar"];
    assert_eq!(record.installed_by, installed_by);
    assert_eq!(record.install_reason, Some(InstallReason::Requested));
}

/// The record of a file the user deleted does not keep the pack's out.
#[tokio::test]
async fn should_install_the_packs_file_when_the_users_one_is_gone_from_disk() {
    let fixture = with_users_modmenu(None, Some(InstallReason::Requested)).await;
    fixture.remove_file("mods/modmenu-v9.jar");

    try_deliver(&fixture, "v2", vec![modmenu_entry("v8")], &[])
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/modmenu-v8.jar"]);
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(records.keys().collect::<Vec<_>>(), ["mods/modmenu-v8.jar"]);
}

/// The old launcher recorded the files of a pack without an owner: they are to be updated.
#[tokio::test]
async fn should_take_the_packs_file_when_nothing_tells_who_added_the_recorded_one() {
    let fixture = with_users_modmenu(None, None).await;

    try_deliver(&fixture, "v2", vec![modmenu_entry("v8")], &[])
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/modmenu-v8.jar"]);
    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(
        records["mods/modmenu-v8.jar"].installed_by,
        Some(pack_of(&plugin("packwiz")))
    );
}

/// Another version is told by the content its record names, never by a look-alike file name: a
/// file without update info — added by hand, an override — is not replaced.
#[tokio::test]
async fn should_not_replace_a_file_when_its_content_is_not_known() {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    fixture
        .put_installed("mods/modmenu-v7.jar", "by hand", None)
        .await;
    fixture.put("mods/modmenu-v8.jar", "unlisted");

    fixture
        .execute_as(existing(vec![modmenu_entry("v9")]), modmenu_on_its_own())
        .await
        .unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        [
            "mods/modmenu-v7.jar",
            "mods/modmenu-v8.jar",
            "mods/modmenu-v9.jar"
        ]
    );
}

/// Every planned file is recorded with the side the plan gives it, and with a name: the plan
/// entry's, else the one its ref resolved to; a file nobody names has none.
#[tokio::test]
async fn should_record_the_name_and_side_of_planned_files_when_installing() {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;

    fixture
        .execute(
            existing(vec![
                InstallFileEntry {
                    side: FileSide::Client,
                    name: Some("Mod Menu 9".into()),
                    ..modmenu_entry("v9")
                },
                hashed("https://cdn.example/a.jar", "mods/a.jar"),
                provider_ref("modrinth", "AANobbMI", "mods/sodium.jar"),
            ]),
            &modrinth_id(),
        )
        .await
        .unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    let recorded = |path: &str| {
        let record = &records[path];
        (record.name.as_deref(), record.side)
    };
    assert_eq!(
        recorded("mods/modmenu-v9.jar"),
        (Some("Mod Menu 9"), Some(FileSide::Client))
    );
    assert_eq!(recorded("mods/a.jar"), (None, Some(FileSide::Both)));
    assert_eq!(
        recorded("mods/sodium.jar"),
        (Some("AANobbMI newest"), Some(FileSide::Both))
    );
}

/// A dropped path that differs from a planned one only in case may be the planned file itself
/// where the file system ignores case (Windows, macOS): it is not removed.
#[cfg(any(windows, target_os = "macos"))]
#[tokio::test]
async fn should_not_remove_a_dropped_path_that_differs_only_in_case_when_the_file_system_ignores_case()
 {
    let (fixture, url) = install_over_a_path_that_differs_only_in_case().await;

    assert_eq!(
        fixture
            .instance_file(INSTANCE_ID, "mods/sodium.jar")
            .as_deref(),
        Some(url)
    );
    assert!(
        fixture
            .records(INSTANCE_ID)
            .await
            .contains_key("mods/Sodium.jar")
    );
}

/// Where the file system tells cases apart (Linux) `mods/Sodium.jar` is another file than the
/// planned `mods/sodium.jar`: it is removed.
#[cfg(not(any(windows, target_os = "macos")))]
#[tokio::test]
async fn should_remove_a_dropped_path_that_differs_only_in_case_when_the_file_system_is_case_sensitive()
 {
    let (fixture, url) = install_over_a_path_that_differs_only_in_case().await;

    assert_eq!(
        fixture
            .instance_file(INSTANCE_ID, "mods/sodium.jar")
            .as_deref(),
        Some(url)
    );
    assert!(
        fixture
            .instance_file(INSTANCE_ID, "mods/Sodium.jar")
            .is_none()
    );
    assert!(
        !fixture
            .records(INSTANCE_ID)
            .await
            .contains_key("mods/Sodium.jar")
    );
}

/// Installs `mods/sodium.jar` over a recorded `mods/Sodium.jar` of the same pack.
async fn install_over_a_path_that_differs_only_in_case() -> (Fixture, &'static str) {
    let fixture = Fixture::new().await;
    fixture
        .put_installed("mods/Sodium.jar", "old", Some(pack_of(&plugin("packwiz"))))
        .await;
    let url = "https://cdn.example/sodium.jar";

    fixture
        .execute(
            existing(vec![hashed(url, "mods/sodium.jar")]),
            &plugin("packwiz"),
        )
        .await
        .unwrap();

    (fixture, url)
}

/// An override over the file of another plan is left out, and when that file is another version
/// of a content the plan installs it is still replaced: no second version of the content.
#[tokio::test]
async fn should_replace_another_plans_version_of_a_content_when_an_override_names_its_path() {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    fixture.put("mods/modmenu-v7.jar", "modmenu 7");
    fixture
        .record(
            "mods/modmenu-v7.jar",
            modmenu_record(
                "mods/modmenu-v7.jar",
                "modmenu 7",
                "v7",
                pack_of(&plugin("other")),
            ),
        )
        .await;
    let archive = zip_archive(&fixture, &[("overrides/mods/modmenu-v7.jar", "override")]);

    fixture
        .execute(
            InstallPlan {
                overrides: archive_overrides(archive),
                ..existing(vec![modmenu_entry("v9")])
            },
            &plugin("packwiz"),
        )
        .await
        .unwrap();

    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/modmenu-v9.jar"]);
}
