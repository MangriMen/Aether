use tracing::warn;

use crate::features::instance::{
    ContentVersionId, Instance, PackInfo, PendingPack,
    infra::{
        legacy_provider_id::parse_stored_provider_id, stored_content_id::parse_stored_content_id,
    },
};

pub struct SqlPackInfo {
    pub provider_id: String,
    pub modpack_id: String,
    pub version_id: String,
    pub delivery_pending: bool,
    pub pending_version_id: Option<String>,
}

impl SqlPackInfo {
    pub fn new(pack_info: PackInfo, pending: Option<PendingPack>) -> Self {
        Self {
            provider_id: pack_info.provider_id.to_string(),
            modpack_id: pack_info.modpack_id.into(),
            version_id: pack_info.version_id,
            delivery_pending: pending.is_some(),
            pending_version_id: pending.and_then(|pending| pending.version).map(Into::into),
        }
    }

    /// Give `instance` the pack this row stores, and what is left of its delivery.
    pub fn fill(mut self, instance: &mut Instance) {
        let pending = self.delivery_pending.then(|| PendingPack {
            // A label that is no version id leaves the version unknown, not the pack delivered.
            version: self
                .pending_version_id
                .take()
                .and_then(|version| ContentVersionId::try_from(version).ok()),
        });
        instance.pack_info = self.into_pack_info();
        instance.pending_pack = pending.filter(|_| instance.pack_info.is_some());
    }

    /// The pack, or `None` when its stored provider id does not parse.
    fn into_pack_info(self) -> Option<PackInfo> {
        let Ok(provider_id) = parse_stored_provider_id(&self.provider_id) else {
            // The stored value is lost on the next save of this instance, so leave a trace.
            warn!(
                "Unparsable stored provider id \"{}\" of pack \"{}\"",
                self.provider_id, self.modpack_id
            );
            return None;
        };

        let owner = format!("pack \"{}\"", self.modpack_id);

        Some(PackInfo {
            provider_id,
            modpack_id: parse_stored_content_id(&owner, self.modpack_id)?,
            version_id: self.version_id,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::instance::ProviderId;

    fn row(provider_id: &str, modpack_id: &str, version_id: &str) -> SqlPackInfo {
        SqlPackInfo {
            provider_id: provider_id.to_owned(),
            modpack_id: modpack_id.to_owned(),
            version_id: version_id.to_owned(),
            delivery_pending: false,
            pending_version_id: None,
        }
    }

    #[test]
    fn should_read_no_pack_when_the_modpack_id_is_not_a_valid_id() {
        let pack_info = row("aether#modrinth", "a/b", "v1").into_pack_info();

        assert!(pack_info.is_none());
    }

    #[test]
    fn should_keep_the_pack_when_its_version_is_a_free_form_label() {
        for label in ["2024/06", ""] {
            let pack_info = row("packwiz#packwiz", "pack", label)
                .into_pack_info()
                .unwrap();

            assert_eq!(pack_info.version_id, label);
            assert_eq!(SqlPackInfo::new(pack_info, None).version_id, label);
        }
    }

    #[test]
    fn should_read_no_pack_when_the_provider_id_is_unparsable() {
        let pack_info = row("garbage", "m", "v").into_pack_info();

        assert!(pack_info.is_none());
    }

    #[test]
    fn should_read_core_modrinth_as_aether_modrinth_when_the_row_stores_the_old_id() {
        let pack_info = row("core:modrinth#modrinth-content", "1KVo5zza", "v1")
            .into_pack_info()
            .unwrap();

        assert_eq!(
            pack_info.provider_id,
            "aether#modrinth".parse::<ProviderId>().unwrap()
        );
        assert_eq!(
            SqlPackInfo::new(pack_info, None).provider_id,
            "aether#modrinth"
        );
    }
}
