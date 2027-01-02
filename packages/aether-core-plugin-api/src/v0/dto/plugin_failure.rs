use register_schema::RegisterSchema;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::HostError;

/// Starts the failure envelope inside the plugin's error string.
pub const PLUGIN_FAILURE_MARKER: &str = "aether-plugin-failure:";

/// A failure a plugin reports to the host with more than text.
///
/// To report it, a plugin sets the error of its call (`error_set`) to the marker
/// `aether-plugin-failure:` directly followed by this value as one line of JSON, and returns a
/// non-zero code. The host looks for the marker anywhere in the string, so a prefix added by a
/// plugin framework does no harm, and ignores whatever follows the JSON. A string with no valid
/// envelope is an ordinary failure with that text as its cause.
// Published as `schemas/plugin-failure.schema.json`. A plain `//` comment, so that it stays out
// of the schema `description` that plugin authors read; see `PluginManifestDto`.
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema, RegisterSchema)]
#[serde(rename_all = "camelCase")]
#[schemars(rename = "PluginFailure")]
#[schema_category("plugin_api")]
#[schema_name("PluginFailure")]
pub struct PluginFailureDto {
    /// What the plugin says went wrong; shown as the cause when `host` is absent or not understood.
    pub message: String,
    /// The error a host function returned to the plugin, passed back untouched. Absent when the
    /// failure is the plugin's own. A value the host does not understand is ignored, the
    /// `message` still counts.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub host: Option<HostError>,
    /// For an updater: the update failed when files of the instance may have been changed
    /// already, and what is left is not to be played. The launcher then does not start the
    /// instance until an update of it succeeds. Set it only then: without it the instance counts
    /// as it was before the update, and can be played.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub files_changed: bool,
    /// For a plugin that delivers a pack: the files it may not download itself, which the user is
    /// asked to download and put in place. The pack is updated again after that, so look for them
    /// there first. Ignored beside a refusal in `host` the user can lift. The launcher takes the
    /// first 500.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub manual_downloads: Vec<ManualDownloadDto>,
}

/// A file the user has to download themselves. One with an address or a path that will not do is
/// left out.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct ManualDownloadDto {
    /// What to show for it, cut to 256 characters. The name of the file is shown for a blank
    /// or an absent one.
    #[serde(default)]
    pub name: String,
    /// The `http(s)` page to download it from, opened in the user's browser.
    pub url: String,
    /// Where to put it, its name included: relative to the folder of the instance, with `/`
    /// between the parts, as in `mods/map.jar`.
    pub path: String,
}

impl PluginFailureDto {
    /// The string to set as the call's error.
    #[must_use]
    pub fn encode(&self) -> String {
        let json = serde_json::to_string(self).expect("a failure envelope always serializes");
        format!("{PLUGIN_FAILURE_MARKER}{json}")
    }

    /// The envelope in an error string, if it holds one. A `host` that is no `HostError` at all is
    /// dropped, one of a kind this version does not know is `Unknown`; the `message` stays. Only
    /// `true` says that files were changed. A manual download that is not one is left out.
    #[must_use]
    pub fn parse(raw: &str) -> Option<Self> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Raw {
            message: String,
            #[serde(default)]
            host: Option<serde_json::Value>,
            #[serde(default)]
            files_changed: serde_json::Value,
            #[serde(default)]
            manual_downloads: serde_json::Value,
        }

        // Each marker in turn: one in a prefix may be followed by text, not by the envelope.
        raw.match_indices(PLUGIN_FAILURE_MARKER)
            .find_map(|(at, _)| {
                // A stream, so that whatever a framework appends after the JSON is not read.
                let json = &raw[at + PLUGIN_FAILURE_MARKER.len()..];
                let envelope = serde_json::Deserializer::from_str(json)
                    .into_iter::<Raw>()
                    .next()?
                    .ok()?;

                Some(Self {
                    message: envelope.message,
                    host: envelope
                        .host
                        .and_then(|host| serde_json::from_value(host).ok()),
                    files_changed: envelope.files_changed == true,
                    manual_downloads: envelope
                        .manual_downloads
                        .as_array()
                        .into_iter()
                        .flatten()
                        .filter_map(|download| ManualDownloadDto::deserialize(download).ok())
                        .collect(),
                })
            })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::v0::CommandRefusalDto;

    fn refused() -> PluginFailureDto {
        PluginFailureDto {
            message: "refused".to_owned(),
            host: Some(HostError::CommandNotApproved {
                reason: CommandRefusalDto::Denied,
                message: "the user said no".to_owned(),
            }),
            files_changed: false,
            manual_downloads: Vec::new(),
        }
    }

    fn refusal(failure: &PluginFailureDto) -> Option<CommandRefusalDto> {
        match failure.host.as_ref()? {
            HostError::CommandNotApproved { reason, .. } => Some(*reason),
            _ => None,
        }
    }

    #[test]
    fn round_trips() {
        let parsed = PluginFailureDto::parse(&refused().encode()).expect("envelope");

        assert_eq!(parsed.message, "refused");
        assert_eq!(refusal(&parsed), Some(CommandRefusalDto::Denied));
    }

    #[test]
    fn found_after_a_prefix_and_before_a_tail() {
        let raw = format!("Error: {}\n\nCaused by: x", refused().encode());
        let parsed = PluginFailureDto::parse(&raw).expect("envelope");

        assert_eq!(refusal(&parsed), Some(CommandRefusalDto::Denied));
    }

    #[test]
    fn a_message_without_the_host_error_parses() {
        let raw = format!(r#"{PLUGIN_FAILURE_MARKER}{{"message":"boom"}}"#);
        let parsed = PluginFailureDto::parse(&raw).expect("envelope");

        assert_eq!(parsed.message, "boom");
        assert!(parsed.host.is_none());
        assert!(!parsed.files_changed);
    }

    #[test]
    fn changed_files_are_told_beside_the_host_error() {
        let failure = PluginFailureDto {
            files_changed: true,
            ..refused()
        };
        let parsed = PluginFailureDto::parse(&failure.encode()).expect("envelope");

        assert!(parsed.files_changed);
        assert_eq!(refusal(&parsed), Some(CommandRefusalDto::Denied));
    }

    #[test]
    fn changed_files_that_are_no_bool_leave_the_rest() {
        for value in ["null", r#""yes""#] {
            let raw =
                format!(r#"{PLUGIN_FAILURE_MARKER}{{"message":"boom","filesChanged":{value}}}"#);
            let parsed = PluginFailureDto::parse(&raw).expect("envelope");

            assert_eq!(parsed.message, "boom");
            assert!(!parsed.files_changed, "{value}");
        }
    }

    #[test]
    fn manual_downloads_are_read_without_those_that_are_none() {
        let map = ManualDownloadDto {
            name: "Map".to_owned(),
            url: "https://example.com/map".to_owned(),
            path: "mods/map.jar".to_owned(),
        };
        let failure = PluginFailureDto {
            manual_downloads: vec![map.clone()],
            ..refused()
        };
        let parsed = PluginFailureDto::parse(&failure.encode()).expect("envelope");
        assert_eq!(parsed.manual_downloads, std::slice::from_ref(&map));

        let map_json = serde_json::to_string(&map).unwrap();
        for (value, read) in [
            (format!(r#"[{{"name":"No address"}},{map_json},7]"#), 1),
            (r#"[{"url":"https://a.b/","path":"c"}]"#.to_owned(), 1),
            ("null".to_owned(), 0),
            (map_json.clone(), 0),
        ] {
            let raw =
                format!(r#"{PLUGIN_FAILURE_MARKER}{{"message":"boom","manualDownloads":{value}}}"#);
            let parsed = PluginFailureDto::parse(&raw).expect("envelope");

            assert_eq!(parsed.message, "boom");
            assert_eq!(parsed.manual_downloads.len(), read, "{value}");
        }
    }

    #[test]
    fn unknown_fields_are_ignored() {
        let raw = format!(r#"{PLUGIN_FAILURE_MARKER}{{"message":"boom","later":1}}"#);

        assert!(PluginFailureDto::parse(&raw).is_some());
    }

    #[test]
    fn a_host_error_it_cannot_read_leaves_the_message() {
        let parse = |host: &str| {
            let raw = format!(r#"{PLUGIN_FAILURE_MARKER}{{"message":"hi","host":{host}}}"#);
            PluginFailureDto::parse(&raw).expect("envelope")
        };

        for host in [
            r#"{"kind":"internal"}"#,
            r#""text""#,
            r#"{"type":"notFound"}"#,
        ] {
            let parsed = parse(host);

            assert_eq!(parsed.message, "hi");
            assert!(parsed.host.is_none(), "{host}");
        }
        // A kind of a newer launcher, with or without its data.
        for host in [
            r#"{"type":"bogus"}"#,
            r#"{"type":"somethingNew","data":{"message":"m","extra":1}}"#,
        ] {
            let parsed = parse(host);

            assert_eq!(parsed.message, "hi");
            assert_eq!(parsed.host, Some(HostError::Unknown), "{host}");
        }
    }

    #[test]
    fn a_later_marker_is_tried_when_the_first_is_no_envelope() {
        let raw = format!("{PLUGIN_FAILURE_MARKER} oops: {}", refused().encode());

        assert!(PluginFailureDto::parse(&raw).is_some_and(|f| f.host.is_some()));
    }

    #[test]
    fn text_that_is_no_envelope_is_none() {
        assert!(PluginFailureDto::parse("plain failure").is_none());
        assert!(PluginFailureDto::parse(&format!("{PLUGIN_FAILURE_MARKER}not json")).is_none());
        assert!(
            PluginFailureDto::parse(&format!("{PLUGIN_FAILURE_MARKER}{{\"host\":null}}")).is_none()
        );
    }
}
