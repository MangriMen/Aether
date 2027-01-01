use aether_core::features::instance::{
    InstanceError, InstanceGroup, InstanceGroupEdit, InstanceGroupName, InstanceId,
};
use serde::{Deserialize, Serialize};
use specta::Type;

/// A group of instances the user made.
#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct InstanceGroupDto {
    pub id: String,
    pub name: String,
    pub instance_ids: Vec<String>,
}

impl From<InstanceGroup> for InstanceGroupDto {
    fn from(value: InstanceGroup) -> Self {
        Self {
            id: value.id.to_string(),
            name: value.name.as_str().to_owned(),
            instance_ids: value.instance_ids.iter().map(ToString::to_string).collect(),
        }
    }
}

/// A change of a group: what differs, not the whole membership.
#[derive(Debug, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EditInstanceGroupDto {
    #[specta(optional)]
    pub name: Option<String>,
    pub add_instance_ids: Vec<String>,
    pub remove_instance_ids: Vec<String>,
}

pub fn parse_instance_ids(ids: Vec<String>) -> Result<Vec<InstanceId>, InstanceError> {
    ids.into_iter().map(InstanceId::try_from).collect()
}

impl TryFrom<EditInstanceGroupDto> for InstanceGroupEdit {
    type Error = InstanceError;

    fn try_from(value: EditInstanceGroupDto) -> Result<Self, Self::Error> {
        Ok(Self {
            name: value
                .name
                .map(|name| InstanceGroupName::parse(&name))
                .transpose()?,
            add_instance_ids: parse_instance_ids(value.add_instance_ids)?,
            remove_instance_ids: parse_instance_ids(value.remove_instance_ids)?,
        })
    }
}
