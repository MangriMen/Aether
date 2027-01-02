use std::path::Path;

use uuid::Uuid;

use crate::{
    features::{
        auth::{AccountType, Credential},
        minecraft::{GamePathKind, MinecraftDomainError, parse_arguments, vanilla},
        settings::{WindowSettings, WindowSize},
    },
    shared::io::infra::canonicalize,
};

#[expect(
    clippy::too_many_arguments,
    reason = "every value the game takes is a separate argument"
)]
pub(super) fn get_minecraft_arguments(
    arguments: Option<&[vanilla::Argument]>,
    legacy_arguments: Option<&str>,
    credentials: &Credential,
    version: &str,
    asset_index_name: &str,
    game_directory: &Path,
    assets_directory: &Path,
    game_assets_directory: &Path,
    version_type: &vanilla::VersionType,
    window: &WindowSettings,
    java_arch: &str,
) -> Result<Vec<String>, MinecraftDomainError> {
    let resolution = window.game_resolution();
    let user_type = user_type_of(credentials);
    let substitute = |template: &str| {
        replace_placeholders_in_argument_string(
            template,
            credentials.access_token(),
            credentials.username().as_str(),
            credentials.id(),
            version,
            asset_index_name,
            game_directory,
            assets_directory,
            game_assets_directory,
            version_type,
            resolution,
            user_type,
        )
    };

    if let Some(arguments) = arguments {
        let mut result = Vec::new();
        parse_arguments(arguments, &mut result, substitute, java_arch)?;
        add_fullscreen(&mut result, window);
        Ok(result)
    } else if let Some(legacy) = legacy_arguments {
        let mut result = legacy
            .split(' ')
            .map(substitute)
            .collect::<Result<Vec<_>, _>>()?;
        // A version this old has no rules: the window size is given only when the template asks
        // for it, and the old templates never do.
        if !legacy.contains("${resolution_width}") {
            result.extend([
                "--width".to_owned(),
                resolution.width().to_string(),
                "--height".to_owned(),
                resolution.height().to_string(),
            ]);
        }
        if window.force_fullscreen() {
            // With a value: Forge's tweaker drops a trailing flag that has none. The vanilla
            // parser takes the flag and leaves the extra word alone.
            result.extend(["--fullscreen".to_owned(), "true".to_owned()]);
        }
        Ok(result)
    } else {
        Ok(Vec::new())
    }
}

fn add_fullscreen(arguments: &mut Vec<String>, window: &WindowSettings) {
    if window.force_fullscreen() {
        arguments.push("--fullscreen".to_owned());
    }
}

/// What the game is told about the account. A client from 1.16.4 on takes anything but `legacy`
/// for a Microsoft account and calls the session services with the token, which an offline
/// account does not have.
fn user_type_of(credentials: &Credential) -> &'static str {
    match credentials.account_type() {
        AccountType::Offline => "legacy",
        AccountType::Microsoft => "msa",
    }
}

fn canonical_dir(path: &Path, entity_type: GamePathKind) -> Result<String, MinecraftDomainError> {
    canonicalize(path)
        .map(|canonical| canonical.to_string_lossy().into_owned())
        .map_err(|_| MinecraftDomainError::PathNotFound {
            path: path.to_path_buf(),
            entity_type,
        })
}

#[expect(
    clippy::too_many_arguments,
    reason = "every placeholder the game takes is a separate argument"
)]
fn replace_placeholders_in_argument_string(
    argument: &str,
    access_token: &str,
    username: &str,
    uuid: Uuid,
    version: &str,
    asset_index_name: &str,
    game_directory: &Path,
    assets_directory: &Path,
    game_assets_directory: &Path,
    version_type: &vanilla::VersionType,
    resolution: WindowSize,
    user_type: &str,
) -> Result<String, MinecraftDomainError> {
    let game = canonical_dir(game_directory, GamePathKind::Game)?;
    let assets = canonical_dir(assets_directory, GamePathKind::Assets)?;
    let game_assets = canonical_dir(game_assets_directory, GamePathKind::Assets)?;
    let uuid = uuid.simple().to_string();
    let width = resolution.width().to_string();
    let height = resolution.height().to_string();

    let table = [
        ("${accessToken}", access_token),
        ("${auth_access_token}", access_token),
        ("${auth_session}", access_token),
        ("${auth_player_name}", username),
        ("${auth_xuid}", "0"),
        ("${auth_uuid}", uuid.as_str()),
        ("${uuid}", uuid.as_str()),
        ("${clientid}", "c4502edb-87c6-40cb-b595-64a280cf8906"),
        ("${user_properties}", "{}"),
        ("${user_type}", user_type),
        ("${version_name}", version),
        ("${assets_index_name}", asset_index_name),
        ("${game_directory}", game.as_str()),
        ("${assets_root}", assets.as_str()),
        ("${game_assets}", game_assets.as_str()),
        ("${version_type}", version_type.as_str()),
        ("${resolution_width}", width.as_str()),
        ("${resolution_height}", height.as_str()),
    ];

    Ok(table
        .iter()
        .fold(argument.to_owned(), |acc, (name, value)| {
            acc.replace(name, value)
        }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::{
        auth::{AccountType, Username},
        minecraft::vanilla::{
            Argument, ArgumentValue, FeatureRule, Os, OsRule, Rule, RuleAction, VersionType,
        },
    };
    use chrono::Utc;
    use rstest::rstest;

    const UUID_STR: &str = "0123456789abcdef0123456789abcdef";

    struct Env {
        _tmp: tempfile::TempDir,
        game: std::path::PathBuf,
        assets: std::path::PathBuf,
        named_assets: std::path::PathBuf,
    }

    fn env() -> Env {
        let tmp = tempfile::tempdir().unwrap();
        let game = tmp.path().join("game dir");
        let assets = tmp.path().join("assets");
        std::fs::create_dir_all(&game).unwrap();
        let named_assets = tmp.path().join("resources");
        std::fs::create_dir_all(&assets).unwrap();
        std::fs::create_dir_all(&named_assets).unwrap();
        Env {
            _tmp: tmp,
            game,
            assets,
            named_assets,
        }
    }

    fn canon(p: &Path) -> String {
        canonicalize(p).unwrap().to_string_lossy().to_string()
    }

    fn credential() -> Credential {
        Credential::new(
            Uuid::parse_str(UUID_STR).unwrap(),
            Username::parse("Steve_1").unwrap(),
            AccountType::Microsoft,
            true,
            "tok-123".to_string(),
            "refresh".to_string(),
            Utc::now(),
        )
    }

    fn call(
        e: &Env,
        arguments: Option<&[Argument]>,
        legacy: Option<&str>,
    ) -> Result<Vec<String>, MinecraftDomainError> {
        get_minecraft_arguments(
            arguments,
            legacy,
            &credential(),
            "1.20.1",
            "12",
            &e.game,
            &e.assets,
            &e.named_assets,
            &VersionType::Release,
            &WindowSettings::new(false, WindowSize::new(1280, 720)),
            "x64",
        )
    }

    fn normal(s: &str) -> Argument {
        Argument::Normal(s.to_string())
    }

    fn allow() -> Vec<Rule> {
        vec![Rule {
            action: RuleAction::Allow,
            os: Some(OsRule {
                name: Some(Os::native()),
                version: None,
                arch: None,
            }),
            features: None,
        }]
    }

    fn deny() -> Vec<Rule> {
        vec![Rule {
            action: RuleAction::Allow,
            os: Some(OsRule {
                name: Some(Os::Unknown),
                version: None,
                arch: None,
            }),
            features: None,
        }]
    }

    #[test]
    fn no_arguments_and_no_legacy_gives_empty_without_touching_filesystem() {
        let e = Env {
            _tmp: tempfile::tempdir().unwrap(),
            game: "/definitely/missing/game".into(),
            assets: "/definitely/missing/assets".into(),
            named_assets: "/definitely/missing/resources".into(),
        };
        assert!(call(&e, None, None).unwrap().is_empty());
    }

    #[test]
    fn modern_arguments_replace_all_placeholders() {
        let e = env();
        let args = vec![
            normal("--username ${auth_player_name}"),
            normal("--version ${version_name}"),
            normal("--gameDir ${game_directory}"),
            normal("--assetsDir ${assets_root}"),
            normal("--assetIndex ${assets_index_name}"),
            normal("--uuid ${auth_uuid}"),
            normal("--accessToken ${auth_access_token}"),
            normal("--clientId ${clientid}"),
            normal("--xuid ${auth_xuid}"),
            normal("--userType ${user_type}"),
            normal("--versionType ${version_type}"),
            normal("--userProperties ${user_properties}"),
            normal("--width ${resolution_width} --height ${resolution_height}"),
        ];
        let out = call(&e, Some(&args), None).unwrap();
        assert_eq!(
            out,
            vec![
                "--username".to_string(),
                "Steve_1".to_string(),
                "--version".to_string(),
                "1.20.1".to_string(),
                "--gameDir".to_string(),
                canon(&e.game),
                "--assetsDir".to_string(),
                canon(&e.assets),
                "--assetIndex".to_string(),
                "12".to_string(),
                "--uuid".to_string(),
                UUID_STR.to_string(),
                "--accessToken".to_string(),
                "tok-123".to_string(),
                "--clientId".to_string(),
                "c4502edb-87c6-40cb-b595-64a280cf8906".to_string(),
                "--xuid".to_string(),
                "0".to_string(),
                "--userType".to_string(),
                "msa".to_string(),
                "--versionType".to_string(),
                "release".to_string(),
                "--userProperties".to_string(),
                "{}".to_string(),
                "--width".to_string(),
                "1280".to_string(),
                "--height".to_string(),
                "720".to_string(),
            ]
        );
    }

    #[test]
    fn alias_placeholders_resolve_to_same_values() {
        let e = env();
        let args = vec![
            normal("${accessToken}"),
            normal("${auth_session}"),
            normal("${uuid}"),
        ];
        let out = call(&e, Some(&args), None).unwrap();
        assert_eq!(
            out,
            vec![
                "tok-123".to_string(),
                "tok-123".to_string(),
                UUID_STR.to_string(),
            ]
        );
    }

    #[test]
    fn should_give_the_assets_under_their_names_when_the_template_asks_for_game_assets() {
        let e = env();
        let args = [normal("${assets_root}"), normal("${game_assets}")];

        let out = call(&e, Some(&args), None).unwrap();

        assert_eq!(out, vec![canon(&e.assets), canon(&e.named_assets)]);
    }

    fn many(values: &[&str]) -> ArgumentValue {
        ArgumentValue::Many(values.iter().map(ToString::to_string).collect())
    }

    fn custom_resolution_rules() -> Vec<Rule> {
        vec![Rule {
            action: RuleAction::Allow,
            os: None,
            features: Some(FeatureRule {
                is_demo_user: None,
                has_custom_resolution: Some(true),
                has_quick_plays_support: None,
                is_quick_play_singleplayer: None,
                is_quick_play_multiplayer: None,
                is_quick_play_realms: None,
            }),
        }]
    }

    #[rstest]
    #[case::multiple_placeholders_in_one_argument_are_replaced(
        Some(vec![normal("${auth_player_name}@${version_name}/${version_name}")]),
        None,
        vec!["Steve_1@1.20.1/1.20.1"]
    )]
    #[case::unknown_placeholders_are_left_untouched(
        Some(vec![normal("--x ${nope}")]),
        None,
        vec!["--x", "${nope}"]
    )]
    #[case::ruled_arguments_follow_rules(
        Some(vec![
            Argument::Ruled {
                rules: allow(),
                value: many(&["--width", "${resolution_width}"]),
            },
            Argument::Ruled {
                rules: deny(),
                value: ArgumentValue::Single("--skipped".to_string()),
            },
        ]),
        None,
        vec!["--width", "1280"]
    )]
    #[case::ruled_feature_argument_for_custom_resolution_is_included(
        Some(vec![Argument::Ruled {
            rules: custom_resolution_rules(),
            value: many(&["--width", "${resolution_width}"]),
        }]),
        None,
        vec!["--width", "1280"]
    )]
    #[case::modern_arguments_win_over_legacy(
        Some(vec![normal("--a")]),
        Some("--legacy"),
        vec!["--a"]
    )]
    #[case::empty_modern_arguments_win_over_legacy(Some(vec![]), Some("--legacy"), vec![])]
    #[case::legacy_consecutive_spaces_give_empty_arguments(
        None,
        Some("a  b"),
        vec!["a", "", "b", "--width", "1280", "--height", "720"]
    )]
    #[case::legacy_empty_string_gives_one_empty_argument(None, Some(""), vec!["", "--width", "1280", "--height", "720"])]
    fn arguments_are_resolved(
        #[case] args: Option<Vec<Argument>>,
        #[case] legacy: Option<&str>,
        #[case] expected: Vec<&str>,
    ) {
        let e = env();
        assert_eq!(call(&e, args.as_deref(), legacy).unwrap(), expected);
    }

    #[test]
    fn game_directory_with_spaces_is_not_split() {
        let e = env();
        let out = call(&e, Some(&[normal("--gameDir ${game_directory}")]), None).unwrap();
        assert_eq!(out.len(), 2);
        assert_eq!(out[1], canon(&e.game));
        assert!(out[1].contains("game dir"));
    }

    #[test]
    fn modern_empty_list_does_not_validate_directories() {
        let e = Env {
            _tmp: tempfile::tempdir().unwrap(),
            game: "/definitely/missing/game".into(),
            assets: "/definitely/missing/assets".into(),
            named_assets: "/definitely/missing/resources".into(),
        };
        assert!(call(&e, Some(&[]), None).unwrap().is_empty());
    }

    #[test]
    fn legacy_arguments_are_split_on_spaces_and_replaced() {
        let e = env();
        let legacy = "--username ${auth_player_name} --session ${auth_session} --version ${version_name} --gameDir ${game_directory} --assetsDir ${game_assets} --uuid ${auth_uuid}";
        let out = call(&e, None, Some(legacy)).unwrap();
        assert_eq!(
            out,
            vec![
                "--username".to_string(),
                "Steve_1".to_string(),
                "--session".to_string(),
                "tok-123".to_string(),
                "--version".to_string(),
                "1.20.1".to_string(),
                "--gameDir".to_string(),
                canon(&e.game),
                "--assetsDir".to_string(),
                canon(&e.named_assets),
                "--uuid".to_string(),
                UUID_STR.to_string(),
                "--width".to_string(),
                "1280".to_string(),
                "--height".to_string(),
                "720".to_string(),
            ]
        );
    }

    #[test]
    fn missing_game_directory_fails_with_game_entity() {
        let mut e = env();
        e.game = e.game.join("missing");
        for (args, legacy) in [(Some(vec![normal("x")]), None), (None, Some("x"))] {
            let err = call(&e, args.as_deref(), legacy).unwrap_err();
            assert!(matches!(
                err,
                MinecraftDomainError::PathNotFound { ref entity_type, .. } if *entity_type == GamePathKind::Game
            ));
        }
    }

    #[test]
    fn missing_assets_directory_fails_with_assets_entity() {
        let mut e = env();
        e.assets = e.assets.join("missing");
        let err = call(&e, Some(&[normal("x")]), None).unwrap_err();
        assert!(matches!(
            err,
            MinecraftDomainError::PathNotFound { ref entity_type, .. } if *entity_type == GamePathKind::Assets
        ));
    }

    #[test]
    fn version_type_variants_are_rendered_in_snake_case() {
        let e = env();
        for (vt, text) in [
            (VersionType::Release, "release"),
            (VersionType::Snapshot, "snapshot"),
            (VersionType::OldAlpha, "old_alpha"),
            (VersionType::OldBeta, "old_beta"),
        ] {
            let out = get_minecraft_arguments(
                Some(&[normal("${version_type}")]),
                None,
                &credential(),
                "v",
                "i",
                &e.game,
                &e.assets,
                &e.named_assets,
                &vt,
                &WindowSettings::default(),
                "x64",
            )
            .unwrap();
            assert_eq!(out, vec![text]);
        }
    }

    #[test]
    fn default_resolution_is_rendered() {
        let e = env();
        let out = get_minecraft_arguments(
            Some(&[normal("${resolution_width}x${resolution_height}")]),
            None,
            &credential(),
            "v",
            "i",
            &e.game,
            &e.assets,
            &e.named_assets,
            &VersionType::Release,
            &WindowSettings::default(),
            "x64",
        )
        .unwrap();
        assert_eq!(out, vec!["960x540"]);
    }

    fn call_with(
        e: &Env,
        legacy: Option<&str>,
        modern: Option<&[Argument]>,
        credentials: &Credential,
        window: &WindowSettings,
    ) -> Vec<String> {
        get_minecraft_arguments(
            modern,
            legacy,
            credentials,
            "1.12.2",
            "12",
            &e.game,
            &e.assets,
            &e.named_assets,
            &VersionType::Release,
            window,
            "x64",
        )
        .unwrap()
    }

    #[test]
    fn offline_account_is_told_it_is_legacy() {
        let e = env();
        let offline = Credential::new_offline(
            Uuid::parse_str(UUID_STR).unwrap(),
            Username::parse("Steve_1").unwrap(),
        );
        let args = [normal("${user_type}")];

        let out = call_with(&e, None, Some(&args), &offline, &WindowSettings::default());
        assert_eq!(out, vec!["legacy"]);
        let out = call_with(
            &e,
            None,
            Some(&args),
            &credential(),
            &WindowSettings::default(),
        );
        assert_eq!(out, vec!["msa"]);
    }

    #[test]
    fn old_version_gets_the_window_size_and_fullscreen() {
        let e = env();
        let window = WindowSettings::new(true, WindowSize::new(1280, 720));

        let out = call_with(
            &e,
            Some("--username ${auth_player_name}"),
            None,
            &credential(),
            &window,
        );

        assert_eq!(
            out,
            vec![
                "--username",
                "Steve_1",
                "--width",
                "1280",
                "--height",
                "720",
                "--fullscreen",
                "true"
            ]
        );
    }

    #[test]
    fn old_version_with_a_size_in_its_template_gets_no_second_one() {
        let e = env();
        let window = WindowSettings::new(false, WindowSize::new(1280, 720));

        let out = call_with(
            &e,
            Some("--width ${resolution_width} --height ${resolution_height}"),
            None,
            &credential(),
            &window,
        );

        assert_eq!(out, vec!["--width", "1280", "--height", "720"]);
    }

    #[test]
    fn modern_version_gets_fullscreen_only_when_asked() {
        let e = env();
        let args = [normal("x")];

        let off = call_with(
            &e,
            None,
            Some(&args),
            &credential(),
            &WindowSettings::default(),
        );
        let on = call_with(
            &e,
            None,
            Some(&args),
            &credential(),
            &WindowSettings::new(true, WindowSize::default()),
        );

        assert_eq!(off, vec!["x"]);
        assert_eq!(on, vec!["x", "--fullscreen"]);
    }
}
