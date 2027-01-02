use aether_core_plugin_api::v0::{PackReportDto, wire};

use super::InvalidInstanceDescription;
use crate::features::instance::PackReport;

/// Why what a plugin told of its pack cannot be read.
#[derive(Debug, thiserror::Error)]
pub enum InvalidPackReport {
    #[error(transparent)]
    Encoding(#[from] wire::DecodeError),

    #[error(transparent)]
    Game(#[from] InvalidInstanceDescription),
}

/// What an updater or an event handler answered. A plugin with nothing to tell answers nothing:
/// no bytes, which are no msgpack value, or `nil`.
pub(crate) fn read_pack_report(bytes: &[u8]) -> Result<PackReport, InvalidPackReport> {
    if bytes.is_empty() {
        return Ok(PackReport::default());
    }
    let report = wire::decode::<Option<PackReportDto>>(bytes)?.unwrap_or_default();
    Ok(PackReport {
        version_id: report.version_id,
        game: report.game.map(TryInto::try_into).transpose()?,
        // Only offers an update: not worth losing the game the mods are for.
        waiting_game: report.waiting_game.and_then(|game| {
            game.try_into()
                .inspect_err(|err: &InvalidInstanceDescription| {
                    tracing::warn!("Ignoring the game a pack waits on: {err}");
                })
                .ok()
        }),
        optional_to_choose: report.optional_to_choose,
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::features::{
        instance::InstanceGame,
        minecraft::{GameVersion, LoaderVersionPreference, ModLoader},
    };

    #[test]
    fn should_read_an_empty_report_when_the_plugin_answers_nothing() {
        for bytes in [vec![], wire::encode(&()).unwrap()] {
            assert_eq!(read_pack_report(&bytes).unwrap(), PackReport::default());
        }
    }

    #[test]
    fn should_read_what_is_told_when_the_game_it_waits_on_is_invalid() {
        let bytes = wire::encode(&json!({
            "versionId": "2.0",
            "game": {
                "gameVersion": "1.21.4",
                "modLoader": "neoforge",
                "loaderVersion": "21.4.1",
            },
            "waitingGame": { "gameVersion": "../1.22", "modLoader": "fabric" },
            "optionalToChoose": 2,
        }))
        .unwrap();

        assert_eq!(
            read_pack_report(&bytes).unwrap(),
            PackReport {
                version_id: Some("2.0".to_owned()),
                game: Some(InstanceGame {
                    game_version: GameVersion::from_static("1.21.4"),
                    mod_loader: ModLoader::NeoForge,
                    loader_version: Some(LoaderVersionPreference::Exact(
                        "21.4.1".to_owned().try_into().unwrap()
                    )),
                }),
                waiting_game: None,
                optional_to_choose: 2,
            }
        );
    }

    #[test]
    fn should_refuse_an_answer_that_is_no_report() {
        for answer in [
            json!("done"),
            json!({ "game": { "gameVersion": "../1.21", "modLoader": "fabric" } }),
            json!({ "game": { "gameVersion": "1.21", "modLoader": "later" } }),
        ] {
            let bytes = wire::encode(&answer).unwrap();

            assert!(read_pack_report(&bytes).is_err(), "{answer}");
        }
    }
}
