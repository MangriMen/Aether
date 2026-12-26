use super::{ContentId, ContentVersionId, InstanceInstallStage};
use crate::features::instance::ProviderId;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PackInfo {
    pub provider_id: ProviderId,
    pub modpack_id: ContentId,
    /// The pack's own version label, free-form (an author may leave it empty or write
    /// "2024/06"), not a provider id.
    pub version_id: String,
}

impl PackInfo {
    /// The label as a provider's version id, when it is one.
    pub fn provider_version(&self) -> Option<ContentVersionId> {
        ContentVersionId::try_from(self.version_id.as_str()).ok()
    }
}

/// The pack of an instance is still to be delivered: its install or update began and has not
/// ended. Unlike the install stage, which tells what goes on now, it outlives the launcher.
///
/// Only an instance with a [`PackInfo`] that is not `Installed` has one.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PendingPack {
    /// The version being delivered; `None` when it is not known, as for a plugin that delivers
    /// the pack itself.
    pub version: Option<ContentVersionId>,
}

impl PendingPack {
    /// `pack_info`'s pack in the `asked` version, else in the one its label names.
    pub fn of(pack_info: &PackInfo, asked: Option<ContentVersionId>) -> Self {
        Self {
            version: asked.or_else(|| pack_info.provider_version()),
        }
    }

    /// For an instance stored by a build that did not keep this: whether the pack of one that is
    /// not installed went in whole cannot be told, so it counts as not delivered.
    pub fn of_unrecorded(
        stage: InstanceInstallStage,
        pack_info: Option<&PackInfo>,
    ) -> Option<Self> {
        pack_info
            .filter(|_| stage != InstanceInstallStage::Installed)
            .map(|pack_info| Self::of(pack_info, None))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pack_info(version_id: &str) -> PackInfo {
        PackInfo {
            provider_id: "aether#modrinth".parse().unwrap(),
            modpack_id: ContentId::try_from("pack").unwrap(),
            version_id: version_id.to_owned(),
        }
    }

    #[test]
    fn should_count_the_pack_as_pending_when_an_unrecorded_instance_is_not_installed() {
        for stage in [
            InstanceInstallStage::NotInstalled,
            InstanceInstallStage::Installing,
            InstanceInstallStage::PackInstalling,
        ] {
            assert_eq!(
                PendingPack::of_unrecorded(stage, Some(&pack_info("v1"))),
                Some(PendingPack {
                    version: Some(ContentVersionId::try_from("v1").unwrap()),
                })
            );
            assert_eq!(
                PendingPack::of_unrecorded(stage, Some(&pack_info("2024/06"))),
                Some(PendingPack { version: None })
            );
            assert_eq!(PendingPack::of_unrecorded(stage, None), None);
        }
        assert_eq!(
            PendingPack::of_unrecorded(InstanceInstallStage::Installed, Some(&pack_info("v1"))),
            None
        );
    }
}
