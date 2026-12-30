//! A dependency in the plan of a mod: written and rolled back with it, recorded on its own.

use crate::features::instance::{InstallFileEntry, PackFile, PlanOrigin};

use super::common::*;

const SODIUM: &str = "AANobbMI";
const FABRIC_API: &str = "P7dR8mSH";

/// The plan of `content_id` installed on its own.
fn plan_of(content_id: &str) -> PlanOrigin {
    PlanOrigin {
        provider_id: modrinth_id(),
        content_id: content_id.try_into().unwrap(),
    }
}

fn sodium(version: &str) -> InstallFileEntry {
    identified(
        &format!("https://cdn.example/sodium-{version}.jar"),
        &format!("mods/sodium-{version}.jar"),
        "modrinth",
        SODIUM,
        version,
    )
}

/// Fabric API as a dependency of the mod in the same plan.
fn fabric_api_from(url: &str) -> InstallFileEntry {
    InstallFileEntry {
        owner: Some(FABRIC_API.try_into().unwrap()),
        ..identified(url, "mods/fabric-api.jar", "modrinth", FABRIC_API, "f1")
    }
}

fn fabric_api() -> InstallFileEntry {
    fabric_api_from("https://cdn.example/fabric-api.jar")
}

async fn fixture() -> Fixture {
    let fixture = Fixture::new().await;
    fixture.register(&MockProvider::builtin_modrinth()).await;
    fixture
}

#[tokio::test]
async fn should_record_a_dependency_under_its_own_content_when_installed_with_a_mod() {
    let fixture = fixture().await;

    fixture
        .execute_as(existing(vec![fabric_api(), sodium("s1")]), plan_of(SODIUM))
        .await
        .unwrap();

    let records = fixture.records(INSTANCE_ID).await;
    assert_eq!(
        records["mods/fabric-api.jar"].installed_by,
        Some(plan_of(FABRIC_API))
    );
    let update = records["mods/fabric-api.jar"].update.as_ref().unwrap();
    assert_eq!(update[&modrinth_id()].content_id.as_str(), FABRIC_API);
    assert_eq!(
        records["mods/sodium-s1.jar"].installed_by,
        Some(plan_of(SODIUM))
    );
}

/// The next version of the mod is planned without the dependency: the instance has it by then.
#[tokio::test]
async fn should_keep_a_dependency_when_the_mod_it_came_with_is_updated() {
    let fixture = fixture().await;
    fixture
        .execute_as(existing(vec![fabric_api(), sodium("s1")]), plan_of(SODIUM))
        .await
        .unwrap();

    fixture
        .execute_as(existing(vec![sodium("s2")]), plan_of(SODIUM))
        .await
        .unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["mods/fabric-api.jar", "mods/sodium-s2.jar"]
    );
    assert!(
        fixture
            .records(INSTANCE_ID)
            .await
            .contains_key("mods/fabric-api.jar")
    );
}

/// The user deleted the file of the library, and its record stayed.
#[tokio::test]
async fn should_install_a_dependency_when_its_record_has_no_file() {
    let fixture = fixture().await;
    fixture
        .record(
            "mods/fabric-api-old.jar",
            PackFile {
                installed_by: Some(plan_of(FABRIC_API)),
                update_provider_id: Some(modrinth_id()),
                update: Some(modrinth_update(FABRIC_API, "f0")),
                ..PackFile::from_hash("fabric-api-old.jar".into(), sha1_hash("old"))
            },
        )
        .await;

    fixture
        .execute_as(existing(vec![fabric_api(), sodium("s1")]), plan_of(SODIUM))
        .await
        .unwrap();

    assert_eq!(
        fixture.instance_files(INSTANCE_ID),
        ["mods/fabric-api.jar", "mods/sodium-s1.jar"]
    );
}

#[tokio::test]
async fn should_change_nothing_when_a_dependency_fails_to_download() {
    let fixture = fixture().await;
    fixture.put("mods/mine.jar", "mine");

    let result = fixture
        .execute_as(
            existing(vec![
                fabric_api_from("https://cdn.example/fail.jar"),
                sodium("s1"),
            ]),
            plan_of(SODIUM),
        )
        .await;

    assert!(result.is_err());
    assert_eq!(fixture.instance_files(INSTANCE_ID), ["mods/mine.jar"]);
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
    assert!(fixture.staging_is_clean());
}

/// The dependency is in the instance by the time the file of the mod cannot be written.
#[tokio::test]
async fn should_remove_the_new_dependencies_when_installing_the_mod_fails() {
    let fixture = fixture().await;
    // A file where the mod needs a directory.
    fixture.put("shaderpacks", "not a directory");

    let result = fixture
        .execute_as(
            existing(vec![
                fabric_api(),
                hashed("https://cdn.example/shader.zip", "shaderpacks/shader.zip"),
            ]),
            plan_of("shader"),
        )
        .await;

    assert!(result.is_err());
    assert_eq!(fixture.instance_files(INSTANCE_ID), ["shaderpacks"]);
    assert!(fixture.records(INSTANCE_ID).await.is_empty());
    assert!(fixture.staging_is_clean());
}
