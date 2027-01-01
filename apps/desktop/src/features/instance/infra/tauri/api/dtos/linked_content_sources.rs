use aether_core::features::instance::{ContentCopies, ContentPath, LinkedContentSources};
use serde::Serialize;
use specta::Type;

/// What became of each of the files that had no source. Every list is of content paths.
#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct LinkedContentSourcesDto {
    /// Have a source now.
    pub linked: Vec<String>,
    /// Not known to the provider, or not of a kind the game loads.
    pub not_found: Vec<String>,
    /// By project.
    pub copies: Vec<ContentCopiesDto>,
    /// Mods made for another loader than the instance's.
    pub other_loader: Vec<String>,
    /// Could not be read, or changed during the search.
    pub unchecked: Vec<String>,
}

/// The files of one project that were left without a source: only one file of it may have one.
#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContentCopiesDto {
    /// What is linked to the project, now or before; empty when nothing tells which file to link.
    pub linked: Vec<String>,
    pub files: Vec<String>,
}

fn to_strings(paths: Vec<ContentPath>) -> Vec<String> {
    paths.into_iter().map(|path| path.to_string()).collect()
}

impl From<LinkedContentSources> for LinkedContentSourcesDto {
    fn from(value: LinkedContentSources) -> Self {
        Self {
            linked: to_strings(value.linked),
            not_found: to_strings(value.not_found),
            copies: value
                .copies
                .into_iter()
                .map(ContentCopiesDto::from)
                .collect(),
            other_loader: to_strings(value.other_loader),
            unchecked: to_strings(value.unchecked),
        }
    }
}

impl From<ContentCopies> for ContentCopiesDto {
    fn from(value: ContentCopies) -> Self {
        Self {
            linked: to_strings(value.linked),
            files: to_strings(value.files),
        }
    }
}
