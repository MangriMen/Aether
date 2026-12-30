use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::v0::{ContentTypeDto, ModLoaderDto};

/// The license of a content item.
#[derive(Debug, Clone, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentLicenseDto {
    /// An SPDX identifier or the provider's own.
    pub id: String,
    #[serde(default)]
    pub name: Option<String>,
    /// An `http` or `https` URL. Any other value is dropped by the host.
    #[serde(default)]
    pub url: Option<String>,
}

/// Whether content is needed on one side of the game.
#[derive(Debug, Clone, Copy, Serialize, JsonSchema, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ContentSideSupportDto {
    Required,
    Optional,
    Unsupported,
    /// A value this version of the API does not know. Read as absent, never write it.
    #[serde(other)]
    Unknown,
}

/// Where the project of a content item lives. Each link is an `http` or `https` URL; any other
/// value is dropped by the host.
#[derive(Debug, Clone, Default, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentLinksDto {
    #[serde(default)]
    pub issues: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub wiki: Option<String>,
    #[serde(default)]
    pub discord: Option<String>,
    /// Where the authors take support.
    #[serde(default)]
    pub donations: Vec<ContentDonationLinkDto>,
}

/// A page where the authors of a content item take support.
#[derive(Debug, Clone, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentDonationLinkDto {
    /// `patreon`, `bmac`, `paypal`, `github` or `ko-fi`; the launcher shows any other as "Other".
    pub platform: String,
    /// An `https` URL. An entry with any other value is dropped by the host.
    pub url: String,
}

#[derive(Debug, Clone, Serialize, JsonSchema, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentItemDto {
    pub id: String,
    pub slug: String,
    pub name: String,
    pub description: Option<String>,
    pub long_description: Option<String>,
    pub author: String,
    /// The content's page, an `http` or `https` URL; absent when it has none. Any other value is
    /// dropped by the host.
    #[serde(default)]
    pub url: Option<String>,
    /// An `https` URL of the icon on a public host; absent when it has none. Any other value, or
    /// one naming `localhost` or a private address, is dropped by the host.
    #[serde(default)]
    pub icon_url: Option<String>,
    pub versions: Vec<String>,
    pub content_type: ContentTypeDto,
    #[serde(default)]
    pub downloads: Option<u64>,
    /// When the content was last updated, RFC 3339.
    #[serde(default)]
    pub date_updated: Option<String>,
    /// Without the mod loaders, which go in `loaders`.
    #[serde(default)]
    pub categories: Vec<String>,
    /// The mod loaders any version of the content runs on. Absent when unknown. An entry the host
    /// does not know is dropped.
    #[serde(default)]
    pub loaders: Vec<ModLoaderDto>,
    /// The content runs on `loaders` and also comes as a datapack, which needs none of them, so
    /// the launcher does not call it unfit for another loader.
    #[serde(default)]
    pub also_datapack: bool,
    /// The game versions any version of the content runs on. Absent when unknown.
    #[serde(default)]
    pub game_versions: Vec<String>,
    #[serde(default)]
    pub license: Option<ContentLicenseDto>,
    #[serde(default)]
    pub client_side: Option<ContentSideSupportDto>,
    #[serde(default)]
    pub server_side: Option<ContentSideSupportDto>,
    #[serde(default)]
    pub links: Option<ContentLinksDto>,
}
