use uuid::Uuid;

use crate::features::instance::{ContentInstall, InstanceId};

/// The start and the end of a content install. Told apart from
/// [`InstanceEvent`](super::InstanceEvent): a modpack has no instance when it starts.
#[derive(Debug, Clone)]
pub enum ContentInstallEvent {
    Started(ContentInstall),
    /// The install is over, well or not: it is out of the registry already.
    Finished {
        install_id: Uuid,
        /// The instance the content went into; `None` for a modpack.
        instance_id: Option<InstanceId>,
    },
}
