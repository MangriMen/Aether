use std::{fmt, str::FromStr};

use uuid::Uuid;

use super::{InstanceError, InstanceId};

/// The longest name of a group, in characters.
const MAX_NAME_CHARS: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct InstanceGroupId(Uuid);

impl InstanceGroupId {
    pub fn generate() -> Self {
        Self(Uuid::new_v4())
    }
}

/// A text that is not an id names no group, hence [`InstanceError::GroupNotFound`].
impl FromStr for InstanceGroupId {
    type Err = InstanceError;

    fn from_str(id: &str) -> Result<Self, Self::Err> {
        Uuid::parse_str(id)
            .map(Self)
            .map_err(|_| InstanceError::GroupNotFound)
    }
}

impl fmt::Display for InstanceGroupId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// Why a text is not the name of a group.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum InstanceGroupNameRejection {
    #[error("it is empty")]
    Empty,
    #[error("it is longer than {MAX_NAME_CHARS} characters")]
    TooLong,
}

/// A text refused by [`InstanceGroupName::parse`].
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("Invalid group name {value:?}: {reason}")]
pub struct InvalidInstanceGroupName {
    pub value: String,
    pub reason: InstanceGroupNameRejection,
}

/// The name of a group: trimmed, not empty and not longer than 64 characters.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InstanceGroupName(String);

impl InstanceGroupName {
    pub fn parse(name: &str) -> Result<Self, InvalidInstanceGroupName> {
        let trimmed = name.trim();
        let reason = if trimmed.is_empty() {
            InstanceGroupNameRejection::Empty
        } else if trimmed.chars().count() > MAX_NAME_CHARS {
            InstanceGroupNameRejection::TooLong
        } else {
            return Ok(Self(trimmed.to_owned()));
        };
        Err(InvalidInstanceGroupName {
            value: name.to_owned(),
            reason,
        })
    }

    /// The name of a stored group, as it is: one that breaks the rules (edited by hand) has to
    /// stay listed so that it can be renamed.
    pub fn from_stored(name: String) -> Self {
        Self(name)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// What two names are the same by: names that differ only in case are one.
    pub fn key(&self) -> String {
        self.0.to_lowercase()
    }
}

/// A group of instances the user made.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InstanceGroup {
    pub id: InstanceGroupId,
    pub name: InstanceGroupName,
    pub instance_ids: Vec<InstanceId>,
}

/// A change of a group. It carries the difference rather than the whole membership, so that
/// two changes made from different places do not undo each other.
#[derive(Debug, Clone, Default)]
pub struct InstanceGroupEdit {
    pub name: Option<InstanceGroupName>,
    /// An id in both lists stays in the group.
    pub add_instance_ids: Vec<InstanceId>,
    pub remove_instance_ids: Vec<InstanceId>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn should_trim_and_limit_the_name_when_parsed() {
        let parse = InstanceGroupName::parse;
        assert_eq!(parse("  Main \t").unwrap().as_str(), "Main");
        assert!(parse(&"я".repeat(64)).is_ok());

        for (value, reason) in [
            ("  ".to_owned(), InstanceGroupNameRejection::Empty),
            ("я".repeat(65), InstanceGroupNameRejection::TooLong),
        ] {
            assert_eq!(parse(&value).unwrap_err().reason, reason);
        }
    }
}
