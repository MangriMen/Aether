use super::ContentPath;
use crate::shared::web_url::HttpUrl;

/// A file of a pack that whoever delivers the pack may not download: the user does, from `url`,
/// and puts it at `path` of the instance.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ManualDownload {
    pub name: String,
    pub url: HttpUrl,
    pub path: ContentPath,
}
