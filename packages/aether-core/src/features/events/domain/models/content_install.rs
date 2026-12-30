use crate::features::instance::{ContentDependency, ContentInstall};

/// The start and the end of a content install. Told apart from
/// [`InstanceEvent`](super::InstanceEvent): a modpack has no instance when it starts.
#[derive(Debug, Clone)]
pub enum ContentInstallEvent {
    Started(ContentInstall),
    /// The install is over, well or not: it is out of the registry already.
    Finished {
        install: ContentInstall,
        /// What the content needs and was installed without; empty when the install failed.
        missing_dependencies: Vec<ContentDependency>,
        /// What the content needs and is there, but disabled; empty when the install failed.
        disabled_dependencies: Vec<ContentDependency>,
    },
}
