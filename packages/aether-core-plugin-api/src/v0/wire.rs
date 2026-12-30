//! How the DTOs of this crate cross the plugin boundary.
//!
//! Every structured value, in both directions, is msgpack with structs written as maps keyed by
//! field name, byte fields as `bin`, and enums in their serde (JSON) shape. Arrays are not part of
//! the contract: they leave the field order to carry the meaning, and an adjacently tagged enum
//! (`HostError`, `HostResult`) cannot be read back from one.

use serde::{Serialize, de::DeserializeOwned};

pub use rmp_serde::{decode::Error as DecodeError, encode::Error as EncodeError};

/// Whether `bytes` start a msgpack map: what every struct on the boundary must be.
#[must_use]
pub fn is_map(bytes: &[u8]) -> bool {
    matches!(bytes.first(), Some(0x80..=0x8f | 0xde | 0xdf))
}

/// The bytes to hand to the other side.
///
/// # Errors
/// When `value` cannot be represented in msgpack.
pub fn encode<T: Serialize + ?Sized>(value: &T) -> Result<Vec<u8>, EncodeError> {
    rmp_serde::to_vec_named(value)
}

/// A value from the bytes the other side wrote. Unknown keys are ignored and a missing key with a
/// `#[serde(default)]` takes its default, so either side may add fields.
///
/// # Errors
/// When `bytes` are not a msgpack value of this shape.
pub fn decode<T: DeserializeOwned>(bytes: &[u8]) -> Result<T, DecodeError> {
    rmp_serde::from_slice(bytes)
}

#[cfg(test)]
mod tests {
    use serde::Deserialize;

    use super::*;
    use crate::v0::{HostError, HostResult};

    #[derive(Serialize, Deserialize, Debug, PartialEq)]
    struct Old {
        a: u32,
    }

    #[derive(Serialize, Deserialize, Debug, PartialEq)]
    struct New {
        a: u32,
        #[serde(default)]
        b: bool,
    }

    #[test]
    fn a_missing_key_reads_as_its_default() {
        let bytes = encode(&Old { a: 1 }).unwrap();

        assert_eq!(decode::<New>(&bytes).unwrap(), New { a: 1, b: false });
    }

    #[test]
    fn an_unknown_key_is_ignored() {
        let bytes = encode(&New { a: 1, b: true }).unwrap();

        assert_eq!(decode::<Old>(&bytes).unwrap(), Old { a: 1 });
    }

    #[test]
    fn field_names_are_camel_case_in_structs_and_in_error_variants() {
        use crate::v0::{CommandDto, CommandRefusalDto, OutputDto};

        let command = serde_json::to_value(CommandDto {
            program: "java".to_owned(),
            args: vec![],
            current_dir: Some("#/cache".to_owned()),
        })
        .unwrap();
        let output = serde_json::to_value(OutputDto {
            exit_code: Some(0),
            stdout: vec![],
            stderr: vec![],
            stdout_truncated: false,
            stderr_truncated: false,
        })
        .unwrap();
        let refusal = serde_json::to_value(HostError::CommandNotApproved {
            message: "m".to_owned(),
            reason: CommandRefusalDto::Denied,
        })
        .unwrap();

        assert!(command.get("currentDir").is_some());
        assert!(output.get("stdoutTruncated").is_some());
        assert_eq!(refusal["type"], "commandNotApproved");
        assert_eq!(refusal["data"]["reason"], "denied");
    }

    #[test]
    fn a_result_is_a_map_in_both_cases() {
        let ok = encode(&HostResult::Ok(())).unwrap();
        let err = encode(&HostResult::<()>::Err(HostError::Internal {
            message: "disk".to_owned(),
        }))
        .unwrap();

        assert!(is_map(&ok) && is_map(&err));
        assert!(matches!(
            decode::<HostResult<()>>(&ok),
            Ok(HostResult::Ok(()))
        ));
        assert!(matches!(
            decode::<HostResult<()>>(&err),
            Ok(HostResult::Err(HostError::Internal { .. }))
        ));
    }
}

/// "No value" has one spelling: an `Option` that is absent, written as `nil` and read from `nil`
/// or a missing key, never an empty string.
#[cfg(test)]
mod absent_value_tests {
    use serde_json::json;

    use super::*;
    use crate::v0::{
        ContentFileUpdateInfoDto, ContentItemDto, ContentSearchParamsDto, ContentSearchResultDto,
        ContentSearchSortDto, ContentTypeDto, ContentVersionDto, ModLoaderDto, ProviderIdDto,
        SearchCapabilitiesDto,
    };

    fn item() -> ContentItemDto {
        ContentItemDto {
            id: "238222".to_owned(),
            slug: "jei".to_owned(),
            name: "JEI".to_owned(),
            description: None,
            long_description: None,
            author: "mezz".to_owned(),
            url: None,
            icon_url: None,
            versions: Vec::new(),
            content_type: ContentTypeDto::Mod,
            downloads: None,
            date_updated: None,
            categories: Vec::new(),
            loaders: Vec::new(),
            also_datapack: false,
            game_versions: Vec::new(),
            license: None,
            client_side: None,
            server_side: None,
            links: None,
        }
    }

    /// The value of `key` in the map `bytes` hold.
    fn field(bytes: &[u8], key: &str) -> Option<rmpv::Value> {
        let value = rmpv::decode::read_value(&mut &bytes[..]).unwrap();
        value
            .as_map()
            .expect("a struct is a map")
            .iter()
            .find(|(k, _)| k.as_str() == Some(key))
            .map(|(_, v)| v.clone())
    }

    #[test]
    fn an_absent_value_is_written_as_nil_and_read_back_as_absent() {
        let bytes = encode(&item()).unwrap();

        assert_eq!(field(&bytes, "url"), Some(rmpv::Value::Nil));
        assert_eq!(field(&bytes, "iconUrl"), Some(rmpv::Value::Nil));
        let back: ContentItemDto = decode(&bytes).unwrap();
        assert_eq!((back.url, back.icon_url), (None, None));

        let info = ContentFileUpdateInfoDto {
            provider_id: ProviderIdDto {
                plugin_id: "curseforge".to_owned(),
                capability_id: "curseforge".to_owned(),
            },
            content_id: "238222".to_owned(),
            version: None,
        };
        let bytes = encode(&info).unwrap();

        assert_eq!(field(&bytes, "version"), Some(rmpv::Value::Nil));
        assert_eq!(decode::<ContentFileUpdateInfoDto>(&bytes).unwrap(), info);
    }

    /// What a plugin answers may leave an optional key out.
    #[test]
    fn a_missing_key_of_an_optional_value_reads_as_absent() {
        let item: ContentItemDto = decode(
            &encode(&json!({
                "id": "238222", "slug": "jei", "name": "JEI", "author": "mezz",
                "versions": [], "contentType": "mod"
            }))
            .unwrap(),
        )
        .unwrap();
        let version: ContentVersionDto = decode(
            &encode(&json!({
                "id": "IZskON6d", "contentId": "AANobbMI", "authorId": "a", "name": "Sodium",
                "versionNumber": "0.6.0", "dependencies": [], "gameVersions": [],
                "versionType": "release", "loaders": [], "featured": false, "status": "listed",
                "datePublished": "2024-01-01T00:00:00Z", "downloads": 0
            }))
            .unwrap(),
        )
        .unwrap();

        let found: ContentSearchResultDto = decode(
            &encode(&json!({
                "page": 1, "pageSize": 20, "pageCount": 0, "items": [],
                "providerId": { "pluginId": "curseforge", "capabilityId": "curseforge" }
            }))
            .unwrap(),
        )
        .unwrap();

        assert_eq!((item.url, item.icon_url), (None, None));
        assert_eq!(version.web_url, None);
        assert_eq!(found.total_count, None);
    }

    /// The same plugin may run on a launcher that does not send the filters yet.
    #[test]
    fn a_search_without_the_filters_reads_as_one_that_asks_for_none() {
        let search: ContentSearchParamsDto = decode(
            &encode(&json!({
                "contentType": "mod", "page": 1, "pageSize": 20, "query": null,
                "providerId": { "pluginId": "curseforge", "capabilityId": "curseforge" },
                "gameVersions": null, "loader": "fabric"
            }))
            .unwrap(),
        )
        .unwrap();

        assert_eq!(search.loader, Some(ModLoaderDto::Fabric));
        assert_eq!(search.loaders, []);
        assert_eq!(search.category_groups, Vec::<Vec<String>>::new());
        assert_eq!(search.environments, []);
        assert!(!search.open_source);
        assert_eq!(search.sort, ContentSearchSortDto::Relevance);
    }

    /// Every key of the capabilities may be left out, so one can be added later.
    #[test]
    fn a_capability_that_is_left_out_reads_as_not_supported() {
        let read = |answer| decode::<SearchCapabilitiesDto>(&encode(&answer).unwrap()).unwrap();

        assert_eq!(read(json!({})), SearchCapabilitiesDto::default());
        assert_eq!(
            read(json!({ "openSource": true })),
            SearchCapabilitiesDto {
                open_source: true,
                ..Default::default()
            }
        );
    }
}

#[cfg(test)]
mod forward_compatibility_tests {
    use super::*;
    use crate::v0::{
        CommandRefusalDto, ContentEnvironmentDto, ContentSearchSortDto, ContentSideSupportDto,
        ContentTypeDto, ContentVersionDependencyTypeDto, InstanceInstallStageDto, ModLoaderDto,
    };

    /// A name a newer launcher has and this version does not: the value is read as `Unknown`, not
    /// refused, so the rest of the call can still be read.
    fn read_unknown<T: DeserializeOwned>() -> T {
        decode(&encode("somethingNew").unwrap()).unwrap()
    }

    #[test]
    fn a_new_value_of_a_plain_enum_is_read_as_unknown() {
        assert_eq!(read_unknown::<ModLoaderDto>(), ModLoaderDto::Unknown);
        assert_eq!(read_unknown::<ContentTypeDto>(), ContentTypeDto::Unknown);
        assert_eq!(
            read_unknown::<CommandRefusalDto>(),
            CommandRefusalDto::Unknown
        );
        assert_eq!(
            read_unknown::<InstanceInstallStageDto>(),
            InstanceInstallStageDto::Unknown
        );
        assert_eq!(
            read_unknown::<ContentSideSupportDto>(),
            ContentSideSupportDto::Unknown
        );
        assert_eq!(
            read_unknown::<ContentVersionDependencyTypeDto>(),
            ContentVersionDependencyTypeDto::Unknown
        );
        assert_eq!(
            read_unknown::<ContentEnvironmentDto>(),
            ContentEnvironmentDto::Unknown
        );
        assert_eq!(
            read_unknown::<ContentSearchSortDto>(),
            ContentSearchSortDto::Unknown
        );
    }

    #[test]
    fn an_http_error_crosses_with_its_kind_and_a_new_kind_reads_as_unknown() {
        use serde_json::json;

        use crate::v0::{HostError, HttpErrorDto};

        let refused = HostError::Http {
            message: "Host `cdn.example` is not listed in the plugin's allowed_hosts".to_owned(),
            error: HttpErrorDto::HostNotAllowed {
                host: "cdn.example".to_owned(),
            },
        };
        let mismatch = HostError::Http {
            message: "m".to_owned(),
            error: HttpErrorDto::HashMismatch,
        };
        let http = |error: serde_json::Value| {
            encode(&json!({"type": "http", "data": {"message": "m", "error": error}})).unwrap()
        };

        assert_eq!(
            decode::<HostError>(&encode(&refused).unwrap()).unwrap(),
            refused
        );
        assert_eq!(
            decode::<HostError>(&encode(&mismatch).unwrap()).unwrap(),
            mismatch
        );
        assert_eq!(
            decode::<HostError>(&http(
                json!({"type": "somethingNew", "data": {"host": "x", "port": 1}})
            ))
            .unwrap(),
            HostError::Http {
                message: "m".to_owned(),
                error: HttpErrorDto::Unknown,
            }
        );
        assert_eq!(
            decode::<HostError>(&http(json!({"type": "somethingNew"}))).unwrap(),
            HostError::Http {
                message: "m".to_owned(),
                error: HttpErrorDto::Unknown,
            }
        );
        // A kind this version knows, with what it needs missing, is an error, not `unknown`.
        assert!(decode::<HostError>(&http(json!({"type": "hostNotAllowed", "data": {}}))).is_err());
    }

    #[test]
    fn a_new_value_is_read_inside_a_struct_without_failing_the_struct() {
        #[derive(Serialize, serde::Deserialize)]
        struct New {
            loader: &'static str,
            name: &'static str,
        }
        #[derive(serde::Deserialize)]
        struct Old {
            loader: ModLoaderDto,
            name: String,
        }

        let old: Old = decode(
            &encode(&New {
                loader: "somethingNew",
                name: "x",
            })
            .unwrap(),
        )
        .unwrap();

        assert_eq!(old.loader, ModLoaderDto::Unknown);
        assert_eq!(old.name, "x");
    }
}
