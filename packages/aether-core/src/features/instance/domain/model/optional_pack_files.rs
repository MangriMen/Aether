use std::collections::HashMap;

use super::InstanceGame;

/// What of a pack a plugin delivers itself the user may leave out.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct OptionalPackFiles {
    /// The game this version of the pack is for, when the plugin tells it.
    pub game: Option<InstanceGame>,
    /// Each id once, in the order to show them.
    pub files: Vec<OptionalPackFile>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OptionalPackFile {
    /// The plugin's own name of the file, the same in every version of the pack.
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    /// Whether the pack takes it unless the user changes that.
    pub default_enabled: bool,
    /// What the user chose before.
    pub selected: Option<bool>,
    /// The instance has not had this file to choose yet.
    pub is_new: bool,
}

/// Which optional files of a pack the user takes, by their ids. One that is not here is left to
/// the plugin: as chosen before, or as the pack has it.
pub type OptionalFilesChoice = HashMap<String, bool>;
