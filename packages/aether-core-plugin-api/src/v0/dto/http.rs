use std::collections::HashMap;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_with::{Bytes, serde_as};

use super::HostResult;

/// A plain HTTP GET request issued by a plugin through the `http_get` host function.
///
/// Unlike Extism's built-in `http_request`, the host checks **every** redirect hop as if it
/// were the first request (`allowed_hosts`, public addresses, no `https` → `http`) and follows
/// at most 5 of them. The request headers are not sent on to another origin.
#[derive(Serialize, JsonSchema, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequestDto {
    /// Absolute URL. Only the `http` and `https` schemes are accepted.
    pub url: String,
    /// Extra request headers. Hop-by-hop and connection-control headers are rejected
    /// by the host (see `HttpRequestDto` documentation in the plugin API README).
    #[serde(default)]
    pub headers: HashMap<String, String>,
}

/// The input of `http_get_many`: GET requests the host makes side by side, each under the same
/// rules as one of `http_get`.
#[derive(Serialize, JsonSchema, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HttpGetManyRequestDto {
    /// At most 1000.
    pub requests: Vec<HttpRequestDto>,
}

/// The answer of `http_get_many`.
#[derive(Serialize, JsonSchema, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HttpGetManyResponseDto {
    /// What each request ended with, in the order of the requests: what `http_get` would have
    /// answered to it.
    pub responses: Vec<HostResult<HttpResponseDto>>,
}

/// A JSON POST request issued by a plugin through the `http_post_json` host function.
///
/// Same network policy as [`HttpRequestDto`] (host `allowed_hosts`, no non-public
/// addresses), except that redirects are never followed: any 3xx is an error. The host always
/// sends `Content-Type: application/json`.
#[derive(Serialize, JsonSchema, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HttpPostJsonRequestDto {
    /// Absolute URL. Only the `http` and `https` schemes are accepted.
    pub url: String,
    /// Extra request headers. Unlike `http_get`, only a fixed allowlist is honoured
    /// (`accept`, `accept-language`, `authorization`, `user-agent`, `x-api-key`);
    /// anything else, including `Content-Type`, is silently dropped.
    #[serde(default)]
    pub headers: HashMap<String, String>,
    /// Already-serialized JSON document. The host rejects a body that is not valid JSON.
    pub body: String,
}

/// Response returned by the `http_get`, `http_get_many` and `http_post_json` host functions.
///
/// The body travels as a msgpack `bin`, not as an array of numbers: a plugin decodes it with a
/// copy instead of an instruction per byte, which is what keeps a megabyte-sized body within
/// the plugin's fuel.
#[serde_as]
#[derive(Serialize, JsonSchema, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponseDto {
    /// HTTP status code of the final response, after any redirects the host followed.
    pub status: u16,
    /// Response headers, lowercased. Repeated headers are collapsed to the last value.
    pub headers: HashMap<String, String>,
    /// Response body. Truncation never happens silently: a body over the host limit
    /// fails the request.
    #[serde_as(as = "Bytes")]
    #[schemars(schema_with = "crate::v0::schema::bytes")]
    pub body: Vec<u8>,
}
