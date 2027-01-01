use super::{ContentId, ContentPath, ContentType, ContentVersionDependency, ContentVersionId};

/// What installing content does about something it depends on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ContentDependencyStatus {
    /// Installed along with the content.
    Install,
    /// In the instance already.
    Installed,
    /// In the instance already, of another version than the one named.
    OtherVersion,
    /// In the instance, but disabled. Left so: it was the choice of the user or of the pack.
    Disabled,
    /// Needed, and could not be found.
    Missing,
    /// In the instance, and named as one the content does not work with.
    Incompatible,
}

/// Something installed content depends on, or does not work with.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ContentDependency {
    /// `None` when it is named by its version or its file alone.
    pub content_id: Option<ContentId>,
    /// The version to be installed or in the instance; the one asked for when it is missing.
    pub version_id: Option<ContentVersionId>,
    pub file_name: Option<String>,
    /// The file in the instance, by the path of its enabled state, when it is there already.
    pub content_path: Option<ContentPath>,
    pub status: ContentDependencyStatus,
}

/// What a published version cannot run without.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VersionRequirements {
    pub version_id: ContentVersionId,
    pub content_id: ContentId,
    /// The required dependencies only.
    pub required: Vec<ContentVersionDependency>,
}

/// Which contents of an instance need some of its files, directly or through one another.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ContentDependents {
    /// By the path of their enabled state, sorted.
    pub content_paths: Vec<ContentPath>,
    /// Whether every file could be checked. `false` with no path means unknown, not nobody.
    pub is_complete: bool,
}

/// What installing content would bring into the instance.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ContentInstallPreview {
    /// The version of the content that would be installed; `None` when the provider does not say.
    pub version_id: Option<ContentVersionId>,
    pub dependencies: Vec<ContentDependency>,
}

/// What an install came to.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ContentInstallOutcome {
    /// What the content was installed as, when it is a single file in an existing instance: that
    /// may differ from what was asked for.
    pub installed_as: Option<ContentType>,
    /// What the content needs and was installed without.
    pub missing_dependencies: Vec<ContentDependency>,
    /// What the content needs and is in the instance, but disabled: the game does not load it.
    pub disabled_dependencies: Vec<ContentDependency>,
}
