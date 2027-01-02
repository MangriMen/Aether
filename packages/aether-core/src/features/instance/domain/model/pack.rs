use std::collections::HashMap;

use crate::{
    features::instance::{
        ContentFile, ContentFileUpdateInfo, ContentPath, FileSide, PlanOrigin, ProviderId,
    },
    shared::{hash::FileHash, web_url::HttpsUrl},
};

#[derive(Debug, Clone, Default)]
pub struct Pack {
    pub files: Vec<PackEntry>,
}

#[derive(Debug, Clone)]
pub struct PackEntry {
    pub file: ContentPath,
}

#[derive(Debug, Clone)]
pub struct PackFile {
    pub file_name: String,
    pub name: Option<String>,
    pub hash: FileHash,
    pub download: Option<PackFileDownload>,
    pub option: Option<PackFileOption>,
    pub side: Option<FileSide>,
    pub update_provider_id: Option<ProviderId>,
    pub update: Option<HashMap<ProviderId, ContentFileUpdateInfo>>,
    /// The install plan that put this file into the instance; the next plan of the same origin
    /// may replace or remove it. `None` — the file was found on disk (added by hand), installed
    /// some other way, or unlinked from its source: a plan removes it only if its `update` names
    /// the plan's own content (see `InstallPlanExecutor`).
    pub installed_by: Option<PlanOrigin>,
    /// Why the file is there. `None` — nothing tells: it was recorded before this was kept, found
    /// on disk, or brought by a pack.
    ///
    /// It is of the bytes of [`Self::hash`]: the record of a file the user replaced by hand, or
    /// deleted, stays as it was. Whoever removes files by it compares the file on disk first. An
    /// update of a pack, which leaves a requested file alone, only looks whether there is one.
    pub install_reason: Option<InstallReason>,
}

/// Why a file is in the instance.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InstallReason {
    /// The user chose it.
    Requested,
    /// The launcher installed it for a mod that needs it.
    Dependency,
}

impl InstallReason {
    /// As the pack storage keeps it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Requested => "requested",
            Self::Dependency => "dependency",
        }
    }

    /// The reason [`Self::as_str`] spells so.
    pub fn parse(name: &str) -> Option<Self> {
        [Self::Requested, Self::Dependency]
            .into_iter()
            .find(|reason| reason.as_str() == name)
    }
}

#[derive(Debug, Clone)]
pub struct PackFileDownload {
    /// File hash for verification
    pub hash: FileHash,
    /// URL to download the file from
    pub url: HttpsUrl,
}

#[derive(Debug, Clone)]
pub struct PackFileOption {
    /// Whether this file is optional
    pub optional: bool,
    /// Download by default if the file is optional
    pub default: Option<bool>,
    pub description: Option<String>,
}

impl From<ContentFile> for PackFile {
    fn from(value: ContentFile) -> Self {
        Self {
            name: value.name,
            file_name: value.file_name,
            hash: value.hash,
            download: None,
            option: None,
            side: None,
            update_provider_id: value.update_provider_id,
            update: value.update,
            installed_by: None,
            install_reason: None,
        }
    }
}

impl PackFile {
    pub fn from_hash(file_name: String, hash: FileHash) -> Self {
        Self {
            name: None,
            file_name,
            hash,
            download: None,
            option: None,
            side: None,
            update_provider_id: None,
            update: None,
            installed_by: None,
            install_reason: None,
        }
    }
}
