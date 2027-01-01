use std::sync::Arc;

use rstest::rstest;
use tempfile::TempDir;

use crate::features::instance::{
    ContentPath, ContentType, InstanceError, InstanceId, app::ContentFileService,
    infra::FsContentFileService,
};
use crate::features::settings::LocationInfo;
use crate::test_support::{block_rename, link_dir};

fn cp(path: &str) -> ContentPath {
    ContentPath::parse(path).unwrap()
}

fn setup_temp_location() -> (TempDir, Arc<LocationInfo>) {
    let temp_dir = TempDir::new().expect("Failed to create temp dir");
    let location_info = Arc::new(LocationInfo::new(
        temp_dir.path().join("settings"),
        temp_dir.path().to_path_buf(),
    ));
    (temp_dir, location_info)
}

async fn create_instance_dir(location_info: &LocationInfo, instance_id: &InstanceId) {
    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods"))
        .await
        .expect("Failed to create dirs");
    tokio::fs::create_dir_all(dir.join("config"))
        .await
        .expect("Failed to create config dir");

    tokio::fs::write(dir.join("mods").join("test.jar"), b"data")
        .await
        .unwrap();
    tokio::fs::write(dir.join("mods").join("another.jar"), b"more data")
        .await
        .unwrap();
    tokio::fs::write(dir.join("config").join("example.toml"), b"config")
        .await
        .unwrap();
}

#[tokio::test]
async fn should_remove_a_file_when_one_file_is_given() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-1").unwrap();

    create_instance_dir(&location_info, instance_id).await;

    let file_path = location_info
        .instance_dir(instance_id)
        .join("mods/test.jar");
    assert!(file_path.exists(), "File should exist before removal");

    // Act
    service
        .remove_content_files(instance_id, &[cp("mods/test.jar")])
        .await
        .expect("remove_content_files should succeed");

    // Assert
    assert!(!file_path.exists(), "File should be removed");
    assert!(
        location_info
            .instance_dir(instance_id)
            .join("mods/another.jar")
            .exists(),
        "Other files should still exist"
    );
}

#[tokio::test]
async fn should_remove_files_when_several_are_given() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-2").unwrap();

    create_instance_dir(&location_info, instance_id).await;

    let paths = vec![cp("mods/test.jar"), cp("mods/another.jar")];

    // Act
    service
        .remove_content_files(instance_id, &paths)
        .await
        .expect("remove_content_files should succeed");

    // Assert
    let instance_dir = location_info.instance_dir(instance_id);
    for path in &paths {
        assert!(
            !instance_dir.join(path.as_str()).exists(),
            "File {path} should be removed"
        );
    }
    assert!(
        instance_dir.join("config/example.toml").exists(),
        "Unrelated files should still exist"
    );
}

#[tokio::test]
async fn should_remove_a_disabled_file_when_the_file_is_disabled() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-3").unwrap();

    let instance_dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(instance_dir.join("mods"))
        .await
        .expect("Failed to create dirs");

    // Create a .disabled file instead of the regular one
    tokio::fs::write(instance_dir.join("mods/test.jar.disabled"), b"data")
        .await
        .unwrap();

    // Act — should find and remove the .disabled variant
    service
        .remove_content_files(instance_id, &[cp("mods/test.jar")])
        .await
        .expect("remove_content_files should succeed");

    // Assert
    assert!(
        !instance_dir.join("mods/test.jar.disabled").exists(),
        "Disabled file should be removed"
    );
}

#[tokio::test]
async fn should_succeed_when_the_file_to_remove_does_not_exist() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-4").unwrap();

    // No files created at all — should not fail
    service
        .remove_content_files(instance_id, &[cp("mods/nonexistent.jar")])
        .await
        .expect("remove_content_files should succeed for non-existent files");

    assert!(
        !location_info.instance_dir(instance_id).exists(),
        "removing a missing file must not create the instance directory"
    );
}

/// A directory at the content path cannot be removed as a file on any OS: it stands for a file
/// the user's system holds on to.
#[tokio::test]
async fn should_fail_with_the_file_kept_when_it_cannot_be_removed() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-held").unwrap();
    let instance_dir = location_info.instance_dir(instance_id);
    std::fs::create_dir_all(instance_dir.join("mods/held.jar")).unwrap();

    let err = service
        .remove_content_files(instance_id, &[cp("mods/held.jar")])
        .await
        .unwrap_err();

    assert!(matches!(err, InstanceError::Storage(_)), "{err:?}");
    assert!(instance_dir.join("mods/held.jar").exists());
}

// ─── Moving a file out ─────────────────────────────────────────

#[tokio::test]
async fn should_move_a_file_out_and_back_when_it_is_there() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-move").unwrap();
    create_instance_dir(&location_info, instance_id).await;
    let backup = temp_dir.path().join("backup");

    let moved = service
        .move_content_file_out(instance_id, "mods/test.jar", &backup)
        .await
        .unwrap();

    assert!(moved);
    let file = location_info
        .instance_dir(instance_id)
        .join("mods/test.jar");
    assert!(!file.exists());
    assert_eq!(std::fs::read(&backup).unwrap(), b"data");

    service
        .install_content_file(instance_id, "mods/test.jar", &backup)
        .await
        .unwrap();
    assert_eq!(std::fs::read(&file).unwrap(), b"data");
}

/// Only the exact path: a disabled file is not taken for the enabled one.
#[tokio::test]
async fn should_move_nothing_out_when_the_exact_path_is_empty() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-move-none").unwrap();
    let dir = location_info.instance_dir(instance_id);
    std::fs::create_dir_all(dir.join("mods")).unwrap();
    std::fs::write(dir.join("mods/a.jar.disabled"), b"data").unwrap();

    let moved = service
        .move_content_file_out(instance_id, "mods/a.jar", &temp_dir.path().join("backup"))
        .await
        .unwrap();

    assert!(!moved);
    assert!(dir.join("mods/a.jar.disabled").exists());
}

#[tokio::test]
async fn should_refuse_to_move_out_a_directory_when_it_sits_at_a_content_path() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-move-dir").unwrap();
    let dir = location_info.instance_dir(instance_id);
    std::fs::create_dir_all(dir.join("mods/a.jar")).unwrap();

    let err = service
        .move_content_file_out(instance_id, "mods/a.jar", &temp_dir.path().join("backup"))
        .await
        .unwrap_err();

    assert!(
        matches!(err, InstanceError::NotAContentFile { ref content_path, .. } if content_path == "mods/a.jar"),
        "{err:?}"
    );
    assert!(dir.join("mods/a.jar").is_dir());
}

#[tokio::test]
async fn should_refuse_to_move_out_a_path_when_it_leads_out_of_the_instance() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-instance-move-escape").unwrap();
    create_instance_dir(&location_info, instance_id).await;
    std::fs::write(temp_dir.path().join("escaped.jar"), b"outside").unwrap();

    let result = service
        .move_content_file_out(
            instance_id,
            "../../escaped.jar",
            &temp_dir.path().join("backup"),
        )
        .await;

    assert!(
        matches!(result, Err(InstanceError::InvalidRelativePath { .. })),
        "{result:?}"
    );
    assert!(temp_dir.path().join("escaped.jar").exists());
    assert!(!temp_dir.path().join("backup").exists());
}

// ─── Enable / Disable tests ────────────────────────────────────

#[tokio::test]
async fn should_enable_a_file_when_it_is_disabled() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-enable-1").unwrap();

    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods"))
        .await
        .expect("Failed to create dirs");

    // Create disabled file
    tokio::fs::write(dir.join("mods/test.jar.disabled"), b"data")
        .await
        .unwrap();

    assert!(
        dir.join("mods/test.jar.disabled").exists(),
        "Disabled file should exist"
    );
    assert!(
        !dir.join("mods/test.jar").exists(),
        "Enabled file should not exist yet"
    );

    // Act
    service
        .enable_content_files(instance_id, &[cp("mods/test.jar")])
        .await
        .expect("enable_content_files should succeed");

    // Assert
    assert!(dir.join("mods/test.jar").exists(), "File should be enabled");
    assert!(
        !dir.join("mods/test.jar.disabled").exists(),
        "Disabled file should be removed"
    );
}

#[tokio::test]
async fn should_disable_a_file_when_it_is_enabled() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-disable-1").unwrap();

    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods"))
        .await
        .expect("Failed to create dirs");

    tokio::fs::write(dir.join("mods/test.jar"), b"data")
        .await
        .unwrap();

    assert!(
        dir.join("mods/test.jar").exists(),
        "Enabled file should exist"
    );

    // Act
    service
        .disable_content_files(instance_id, &[cp("mods/test.jar")])
        .await
        .expect("disable_content_files should succeed");

    // Assert
    assert!(
        dir.join("mods/test.jar.disabled").exists(),
        "Disabled file should exist"
    );
    assert!(
        !dir.join("mods/test.jar").exists(),
        "Original file should be removed"
    );
}

#[tokio::test]
async fn should_stay_enabled_when_a_file_is_already_enabled() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-enable-idempotent").unwrap();

    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods"))
        .await
        .expect("Failed to create dirs");

    tokio::fs::write(dir.join("mods/test.jar"), b"data")
        .await
        .unwrap();

    // Act — should do nothing and not fail
    service
        .enable_content_files(instance_id, &[cp("mods/test.jar")])
        .await
        .expect("enable should succeed even if already enabled");

    assert!(
        dir.join("mods/test.jar").exists(),
        "File should still exist"
    );
}

#[tokio::test]
async fn should_stay_disabled_when_a_file_is_already_disabled() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-disable-idempotent").unwrap();

    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods"))
        .await
        .expect("Failed to create dirs");

    tokio::fs::write(dir.join("mods/test.jar.disabled"), b"data")
        .await
        .unwrap();

    // Act — should do nothing and not fail
    service
        .disable_content_files(instance_id, &[cp("mods/test.jar")])
        .await
        .expect("disable should succeed even if already disabled");

    assert!(
        dir.join("mods/test.jar.disabled").exists(),
        "Disabled file should still exist"
    );
}

#[tokio::test]
async fn should_report_the_file_and_change_the_others_when_both_copies_exist_on_disable() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-disable-both-copies").unwrap();

    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods")).await.unwrap();
    tokio::fs::write(dir.join("mods/x.jar"), b"enabled")
        .await
        .unwrap();
    tokio::fs::write(dir.join("mods/x.jar.disabled"), b"disabled")
        .await
        .unwrap();
    tokio::fs::write(dir.join("mods/y.jar"), b"data")
        .await
        .unwrap();

    let err = service
        .disable_content_files(instance_id, &[cp("mods/x.jar"), cp("mods/y.jar")])
        .await
        .unwrap_err();

    let InstanceError::ContentStateChangeFailed { changed, failures } = err else {
        panic!("expected a state change failure, got {err:?}");
    };
    assert_eq!(changed, 1);
    assert_eq!(failures.len(), 1);
    assert_eq!(failures[0].content_path, cp("mods/x.jar"));
    assert_eq!(std::fs::read(dir.join("mods/x.jar")).unwrap(), b"enabled");
    assert_eq!(
        std::fs::read(dir.join("mods/x.jar.disabled")).unwrap(),
        b"disabled"
    );
    assert!(dir.join("mods/y.jar.disabled").exists());
}

#[tokio::test]
async fn should_enable_files_when_several_are_given() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-enable-multi").unwrap();

    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods"))
        .await
        .expect("Failed to create dirs");

    tokio::fs::write(dir.join("mods/a.jar.disabled"), b"data")
        .await
        .unwrap();
    tokio::fs::write(dir.join("mods/b.jar.disabled"), b"data")
        .await
        .unwrap();

    // Act
    service
        .enable_content_files(instance_id, &[cp("mods/a.jar"), cp("mods/b.jar")])
        .await
        .expect("enable_content_files multiple should succeed");

    assert!(dir.join("mods/a.jar").exists(), "a.jar should be enabled");
    assert!(dir.join("mods/b.jar").exists(), "b.jar should be enabled");
    assert!(
        !dir.join("mods/a.jar.disabled").exists(),
        "a.jar.disabled should not exist"
    );
    assert!(
        !dir.join("mods/b.jar.disabled").exists(),
        "b.jar.disabled should not exist"
    );
}

#[tokio::test]
async fn should_disable_files_when_several_are_given() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-disable-multi").unwrap();

    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods"))
        .await
        .expect("Failed to create dirs");

    tokio::fs::write(dir.join("mods/a.jar"), b"data")
        .await
        .unwrap();
    tokio::fs::write(dir.join("mods/b.jar"), b"data")
        .await
        .unwrap();

    // Act
    service
        .disable_content_files(instance_id, &[cp("mods/a.jar"), cp("mods/b.jar")])
        .await
        .expect("disable_content_files multiple should succeed");

    assert!(
        dir.join("mods/a.jar.disabled").exists(),
        "a.jar should be disabled"
    );
    assert!(
        dir.join("mods/b.jar.disabled").exists(),
        "b.jar should be disabled"
    );
    assert!(!dir.join("mods/a.jar").exists(), "a.jar should not exist");
    assert!(!dir.join("mods/b.jar").exists(), "b.jar should not exist");
}

#[tokio::test]
async fn should_succeed_when_the_file_to_enable_or_disable_does_not_exist() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-nonexistent-toggle").unwrap();

    // No files at all — should not fail
    service
        .enable_content_files(instance_id, &[cp("mods/nonexistent.jar")])
        .await
        .expect("enable should be idempotent for missing files");

    service
        .disable_content_files(instance_id, &[cp("mods/nonexistent.jar")])
        .await
        .expect("disable should be idempotent for missing files");
}

// ── install_content_file: where a file may go ──

async fn temp_file(location_info: &LocationInfo, body: &[u8]) -> std::path::PathBuf {
    let dir = location_info.temp_dir();
    tokio::fs::create_dir_all(&dir).await.unwrap();
    let path = dir.join(uuid::Uuid::new_v4().to_string());
    tokio::fs::write(&path, body).await.unwrap();
    path
}

#[tokio::test]
async fn should_install_into_a_new_subdirectory_when_it_does_not_exist_yet() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-install").unwrap();
    tokio::fs::create_dir_all(location_info.instance_dir(instance_id))
        .await
        .unwrap();
    let temp = temp_file(&location_info, b"jar").await;

    service
        .install_content_file(instance_id, "config/sodium/options.json", &temp)
        .await
        .expect("a plain path should be installed");

    assert_eq!(
        std::fs::read(
            location_info
                .instance_dir(instance_id)
                .join("config/sodium/options.json")
        )
        .unwrap(),
        b"jar"
    );
    assert!(!temp.exists(), "the temp file is moved, not copied");
}

/// A content path may come from a provider's plan: one that leaves the instance, or reaches
/// into the launcher's `.metadata`, is refused and nothing is moved.
#[tokio::test]
async fn should_refuse_a_path_when_it_leads_out_of_the_content_area() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-install-refused").unwrap();
    tokio::fs::create_dir_all(location_info.instance_dir(instance_id))
        .await
        .unwrap();

    for path in [
        "../escaped.jar",
        "mods/../../escaped.jar",
        "/escaped.jar",
        "C:/escaped.jar",
        ".metadata/instance.json",
        ".Metadata/plugins/packwiz/packwiz.toml",
    ] {
        let temp = temp_file(&location_info, b"jar").await;

        let err = service
            .install_content_file(instance_id, path, &temp)
            .await
            .expect_err(path);

        assert!(
            matches!(err, InstanceError::InvalidRelativePath { .. }),
            "{path}: {err:?}"
        );
        assert!(
            ContentPath::parse(path).is_err(),
            "{path}: the check alone refuses it too"
        );
        assert!(temp.exists(), "{path}: nothing is moved");
    }

    assert!(!temp_dir.path().join("escaped.jar").exists());
    assert!(!location_info.instances_dir().join("escaped.jar").exists());
    assert!(ContentPath::parse("mods/sodium.jar").is_ok());
}

#[tokio::test]
async fn should_refuse_an_install_when_a_symlink_leads_out_of_the_instance() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-install-symlink").unwrap();
    let instance_dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(&instance_dir).await.unwrap();
    let outside = temp_dir.path().join("outside");
    std::fs::create_dir_all(&outside).unwrap();

    link_dir(&outside, &instance_dir.join("mods"));

    let temp = temp_file(&location_info, b"jar").await;
    let err = service
        .install_content_file(instance_id, "mods/escaped.jar", &temp)
        .await
        .unwrap_err();

    assert!(
        matches!(err, InstanceError::PathEscapesInstance { .. }),
        "{err:?}"
    );
    assert!(!outside.join("escaped.jar").exists());
}

#[tokio::test]
async fn should_list_only_the_files_right_in_the_folder_when_it_is_in_the_instance() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-list").unwrap();
    create_instance_dir(&location_info, instance_id).await;
    let instance_dir = location_info.instance_dir(instance_id);
    let mods = instance_dir.join("mods");
    std::fs::create_dir(mods.join("nested")).unwrap();
    std::fs::write(mods.join("nested/deeper.jar"), b"deeper").unwrap();
    std::fs::write(mods.join("off.jar.disabled"), b"off").unwrap();
    std::fs::write(mods.join("test.jar.disabled"), b"a copy").unwrap();
    let outside = temp_dir.path().join("outside");
    std::fs::create_dir_all(&outside).unwrap();
    std::fs::write(outside.join("escaped.zip"), b"outside").unwrap();
    link_dir(&outside, &instance_dir.join("resourcepacks"));

    let list = |content_type| service.list_content_files(instance_id, content_type);

    assert_eq!(
        list(ContentType::Mod).await.unwrap(),
        [
            cp("mods/another.jar"),
            cp("mods/off.jar"),
            cp("mods/test.jar")
        ]
    );
    assert!(list(ContentType::ShaderPack).await.unwrap().is_empty());
    let linked = list(ContentType::ResourcePack).await;
    assert!(
        matches!(linked, Err(InstanceError::PathEscapesInstance { .. })),
        "{linked:?}"
    );
}

// ── remove / enable / disable: where a file may be changed ──

/// Each operation over `paths`, as a name and its result.
async fn change_all(
    service: &FsContentFileService,
    instance_id: &InstanceId,
    paths: &[ContentPath],
) -> Vec<(&'static str, Result<(), InstanceError>)> {
    vec![
        (
            "remove",
            service.remove_content_files(instance_id, paths).await,
        ),
        (
            "enable",
            service.enable_content_files(instance_id, paths).await,
        ),
        (
            "disable",
            service.disable_content_files(instance_id, paths).await,
        ),
    ]
}

/// A plain path whose folder is a symlink out of the instance is refused.
#[tokio::test]
async fn should_refuse_to_change_a_file_when_a_symlink_leads_out_of_the_instance() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-change-symlink").unwrap();
    let instance_dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(&instance_dir).await.unwrap();
    let outside = temp_dir.path().join("outside");
    std::fs::create_dir_all(&outside).unwrap();
    std::fs::write(outside.join("escaped.jar"), b"outside").unwrap();

    link_dir(&outside, &instance_dir.join("mods"));

    let paths = [cp("mods/escaped.jar")];
    for (operation, result) in change_all(&service, instance_id, &paths).await {
        let err = result.expect_err(operation);
        assert!(
            matches!(err, InstanceError::PathEscapesInstance { .. }),
            "{operation}: {err:?}"
        );
    }

    assert!(outside.join("escaped.jar").exists());
    assert!(!outside.join("escaped.jar.disabled").exists());
}

#[tokio::test]
async fn should_locate_the_disabled_file_when_only_it_is_there() {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-locate-disabled").unwrap();
    create_instance_dir(&location_info, instance_id).await;
    let mods = location_info.instance_dir(instance_id).join("mods");
    std::fs::rename(mods.join("test.jar"), mods.join("test.jar.disabled")).unwrap();

    let located = service
        .locate_content_file(instance_id, &cp("mods/test.jar"))
        .await
        .unwrap()
        .expect("the disabled file is the file of the content path");

    assert!(located.disabled);
    assert_eq!(located.path, mods.join("test.jar.disabled"));
}

#[tokio::test]
async fn should_refuse_to_locate_a_file_when_a_symlink_leads_out_of_the_instance() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-locate-symlink").unwrap();
    let instance_dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(&instance_dir).await.unwrap();
    let outside = temp_dir.path().join("outside");
    std::fs::create_dir_all(&outside).unwrap();
    std::fs::write(outside.join("escaped.jar"), b"outside").unwrap();
    link_dir(&outside, &instance_dir.join("mods"));

    let err = service
        .locate_content_file(instance_id, &cp("mods/escaped.jar"))
        .await
        .unwrap_err();

    assert!(
        matches!(err, InstanceError::PathEscapesInstance { .. }),
        "{err:?}"
    );
}

#[rstest]
#[case::disable(false)]
#[case::enable(true)]
#[tokio::test]
async fn should_change_the_other_files_and_report_the_failed_when_one_cannot_be_renamed(
    #[case] enable: bool,
) {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-partial-toggle").unwrap();
    let dir = location_info.instance_dir(instance_id);
    let (from, to, action) = if enable {
        (".jar.disabled", ".jar", "enable")
    } else {
        (".jar", ".jar.disabled", "disable")
    };
    // On Unix the directory is locked as a whole, so the failing file has its own.
    tokio::fs::create_dir_all(dir.join("mods")).await.unwrap();
    tokio::fs::create_dir_all(dir.join("shaderpacks"))
        .await
        .unwrap();
    for file in ["mods/a", "mods/c"] {
        tokio::fs::write(dir.join(format!("{file}{from}")), b"data")
            .await
            .unwrap();
    }
    tokio::fs::write(dir.join(format!("shaderpacks/b{from}")), b"data")
        .await
        .unwrap();
    let Some(_block) = block_rename(&dir.join(format!("shaderpacks/b{from}"))) else {
        return;
    };
    let paths = [cp("mods/a.jar"), cp("shaderpacks/b.jar"), cp("mods/c.jar")];

    let result = if enable {
        service.enable_content_files(instance_id, &paths).await
    } else {
        service.disable_content_files(instance_id, &paths).await
    };

    let Err(InstanceError::ContentStateChangeFailed { changed, failures }) = result else {
        panic!("{action} should report the file that failed: {result:?}");
    };
    assert_eq!(changed, 2);
    assert_eq!(
        failures
            .iter()
            .map(|failure| failure.content_path.to_string())
            .collect::<Vec<_>>(),
        ["shaderpacks/b.jar"]
    );
    for file in ["mods/a", "mods/c"] {
        assert!(dir.join(format!("{file}{to}")).exists(), "{file} changed");
        assert!(!dir.join(format!("{file}{from}")).exists(), "{file} moved");
    }
    assert!(dir.join(format!("shaderpacks/b{from}")).exists());
}

#[rstest]
#[case::disable(false)]
#[case::enable(true)]
#[tokio::test]
async fn should_rename_a_file_once_when_its_path_is_given_twice(#[case] enable: bool) {
    let (_temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-toggle-twice").unwrap();
    let dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(dir.join("mods")).await.unwrap();
    let (from, to) = if enable {
        ("mods/a.jar.disabled", "mods/a.jar")
    } else {
        ("mods/a.jar", "mods/a.jar.disabled")
    };
    tokio::fs::write(dir.join(from), b"data").await.unwrap();
    let paths = [cp("mods/a.jar"), cp("mods/a.jar")];

    if enable {
        service.enable_content_files(instance_id, &paths).await
    } else {
        service.disable_content_files(instance_id, &paths).await
    }
    .expect("a path given twice is not a failure");

    assert!(dir.join(to).exists());
    assert!(!dir.join(from).exists());
}

/// A path outside the instance fails the call before any file is renamed.
#[tokio::test]
async fn should_rename_nothing_when_a_later_path_leads_out_of_the_instance() {
    let (temp_dir, location_info) = setup_temp_location();
    let service = FsContentFileService::new(location_info.clone());
    let instance_id = &InstanceId::try_from("test-toggle-escape").unwrap();
    let instance_dir = location_info.instance_dir(instance_id);
    tokio::fs::create_dir_all(instance_dir.join("shaderpacks"))
        .await
        .unwrap();
    tokio::fs::write(instance_dir.join("shaderpacks/ok.zip"), b"data")
        .await
        .unwrap();
    let outside = temp_dir.path().join("outside");
    std::fs::create_dir_all(&outside).unwrap();
    std::fs::write(outside.join("escaped.jar"), b"outside").unwrap();
    link_dir(&outside, &instance_dir.join("mods"));

    let err = service
        .disable_content_files(
            instance_id,
            &[cp("shaderpacks/ok.zip"), cp("mods/escaped.jar")],
        )
        .await
        .expect_err("the escaping path should be refused");

    assert!(
        matches!(err, InstanceError::PathEscapesInstance { .. }),
        "{err:?}"
    );
    assert!(instance_dir.join("shaderpacks/ok.zip").exists());
    assert!(!instance_dir.join("shaderpacks/ok.zip.disabled").exists());
}
