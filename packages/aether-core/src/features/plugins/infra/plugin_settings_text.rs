//! Takes single entries out of the text of a plugin's settings file, leaving the rest of it as it
//! was written, comments included. A save over the whole file would lose those.

use toml_edit::{Array, ArrayOfTables, Decor, DocumentMut, Item, RawString, Table, Value};

use crate::{
    features::plugins::{
        AllowedPath, AllowedPathInput, CommandApproval, LocalHost, PluginSettings,
    },
    shared::io::domain::IoError,
};

use super::{AllowedPathV1, PluginSettingsV1};

/// What becomes of one entry of a list.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Fate {
    Keep,
    Remove,
    /// Of a folder: the user agreed to reading it.
    MakeReadOnly,
}

impl Fate {
    fn remove_if(is_withdrawn: bool) -> Self {
        if is_withdrawn {
            Self::Remove
        } else {
            Self::Keep
        }
    }
}

/// `text` without the access in `withdrawn`. A folder `agreed` lets the plugin read stays, to be
/// read only. Whatever else the file holds, access in neither of the two included, is not touched.
pub(super) fn without_access(
    text: &str,
    withdrawn: &PluginSettings,
    agreed: &PluginSettings,
) -> Result<String, IoError> {
    // The editor ends the lines it writes with `\n`.
    let has_crlf_only = text.contains("\r\n") && !text.replace("\r\n", "").contains('\n');
    let text = text.replace("\r\n", "\n");

    let mut saved = parse(&text)?;
    let hosts: Vec<_> = saved
        .allowed_hosts
        .iter()
        .map(|host| Fate::remove_if(withdrawn.allowed_hosts.contains(host)))
        .collect();
    let local_hosts: Vec<_> = saved
        .local_hosts
        .iter()
        .map(|entry| {
            Fate::remove_if(
                LocalHost::parse(entry).is_ok_and(|host| withdrawn.local_hosts.contains(&host)),
            )
        })
        .collect();
    let paths: Vec<_> = saved
        .allowed_paths
        .iter()
        .map(|entry| fate_of_folder(entry, withdrawn, agreed))
        .collect();
    let approvals: Vec<_> = saved
        .command_approvals
        .iter()
        .map(|entry| {
            let entry = CommandApproval::from(entry.clone());
            Fate::remove_if(
                withdrawn
                    .command_approvals
                    .iter()
                    .any(|had| had.covers(&entry.identity, &entry.plugin_sha256)),
            )
        })
        .collect();

    let mut document: DocumentMut = text
        .parse()
        .map_err(|err: toml_edit::TomlError| IoError::DeserializationError(err.to_string()))?;
    change_entries(&mut document, "allowedHosts", &hosts);
    change_entries(&mut document, "localHosts", &local_hosts);
    change_entries(&mut document, "allowedPaths", &paths);
    change_entries(&mut document, "commandApprovals", &approvals);
    let edited = document.to_string();

    // What is written decides what the plugin may do, so it is read back before it is.
    saved.allowed_hosts = without_removed(saved.allowed_hosts, &hosts);
    saved.local_hosts = without_removed(saved.local_hosts, &local_hosts);
    for (path, fate) in saved.allowed_paths.iter_mut().zip(&paths) {
        if let (AllowedPathV1::Mapping { read_only, .. }, Fate::MakeReadOnly) = (path, fate) {
            *read_only = true;
        }
    }
    saved.allowed_paths = without_removed(saved.allowed_paths, &paths);
    saved.command_approvals = without_removed(saved.command_approvals, &approvals);
    if parse(&edited)? != saved {
        return Err(IoError::SerializationError(
            "the settings file is written in a way its entries cannot be taken out of".to_owned(),
        ));
    }

    Ok(if has_crlf_only {
        edited.replace('\n', "\r\n")
    } else {
        edited
    })
}

fn parse(text: &str) -> Result<PluginSettingsV1, IoError> {
    toml::from_str(text).map_err(|err| IoError::DeserializationError(err.to_string()))
}

fn fate_of_folder(
    entry: &AllowedPathV1,
    withdrawn: &PluginSettings,
    agreed: &PluginSettings,
) -> Fate {
    // One that is not a folder a plugin may have gives nothing: it was not shown either.
    let Ok(path) = AllowedPathInput::from(entry.clone()).parse() else {
        return Fate::Keep;
    };
    if !withdrawn.allowed_paths.contains(&path) {
        return Fate::Keep;
    }

    let to_read = AllowedPath {
        read_only: true,
        ..path
    };
    if agreed.allowed_paths.iter().any(|had| had.covers(&to_read)) {
        Fate::MakeReadOnly
    } else {
        Fate::Remove
    }
}

fn without_removed<T>(entries: Vec<T>, fates: &[Fate]) -> Vec<T> {
    entries
        .into_iter()
        .zip(fates)
        .filter(|(_, fate)| **fate != Fate::Remove)
        .map(|(entry, _)| entry)
        .collect()
}

/// `fates` are those of the entries of the list `key`, in their order in the file.
fn change_entries(document: &mut DocumentMut, key: &str, fates: &[Fate]) {
    if fates.iter().all(|fate| *fate == Fate::Keep) {
        return;
    }

    let (comments, is_emptied) = match document.get_mut(key) {
        Some(Item::Value(Value::Array(array))) => {
            change_array(array, fates);
            return;
        }
        Some(Item::ArrayOfTables(tables)) => (change_tables(tables, fates), tables.is_empty()),
        _ => return,
    };

    if is_emptied {
        // A list that has to be there must not go with its last entry.
        document.remove(key);
        document.insert(key, toml_edit::value(Array::new()));
    }
    if !comments.is_empty() {
        let trailing = format!("{comments}{}", raw(Some(document.trailing())));
        document.set_trailing(trailing);
    }
}

fn change_array(array: &mut Array, fates: &[Fate]) {
    // From the end, so that the numbers of those still to come hold.
    for (index, fate) in fates.iter().enumerate().rev() {
        match fate {
            Fate::Keep => {}
            Fate::MakeReadOnly => {
                if let Some(folder) = array.get_mut(index).and_then(Value::as_inline_table_mut) {
                    make_read_only(folder.get_mut("readOnly"));
                }
            }
            Fate::Remove => {
                let removed = array.remove(index);
                let before = around(removed.decor());

                if let Some(next) = array.get_mut(index) {
                    let own = raw(next.decor().prefix());
                    next.decor_mut().set_prefix(join(&before, &own));
                } else {
                    let own = raw(Some(array.trailing()));
                    array.set_trailing(join_trailing(&before, &own));
                }
            }
        }
    }
}

/// Returns the comments of the removed entries that no entry comes after.
fn change_tables(tables: &mut ArrayOfTables, fates: &[Fate]) -> String {
    let mut left_over = String::new();

    for (index, fate) in fates.iter().enumerate().rev() {
        match fate {
            Fate::Keep => {}
            Fate::MakeReadOnly => {
                let read_only = tables
                    .get_mut(index)
                    .and_then(|folder| folder.get_mut("readOnly"))
                    .and_then(Item::as_value_mut);
                make_read_only(read_only);
            }
            Fate::Remove => {
                let comments = tables.get(index).map_or_default(comments_above);
                tables.remove(index);

                if comments.is_empty() {
                    continue;
                }
                if let Some(next) = tables.get_mut(index) {
                    let own = raw(next.decor().prefix());
                    next.decor_mut().set_prefix(format!("{comments}{own}"));
                } else {
                    left_over.insert_str(0, &comments);
                }
            }
        }
    }

    left_over
}

fn comments_above(table: &Table) -> String {
    let prefix = raw(table.decor().prefix());
    if has_comment(&prefix) {
        prefix
    } else {
        String::new()
    }
}

fn make_read_only(value: Option<&mut Value>) {
    if let Some(value) = value {
        let decor = value.decor().clone();
        *value = Value::from(true);
        *value.decor_mut() = decor;
    }
}

/// What stood before a removed entry, and the comments between it and its comma.
fn around(decor: &Decor) -> String {
    let after = raw(decor.suffix());
    let mut around = raw(decor.prefix());
    if has_comment(&after) {
        around.push_str(&after);
    }
    around
}

/// What stood before a removed entry goes before the next one, whose own comments stay with it.
fn join(before: &str, own: &str) -> String {
    if has_comment(own) {
        format!("{before}{}", own.trim_start_matches([' ', '\t']))
    } else {
        before.to_owned()
    }
}

/// As [`join`], when there is no next one: `own` is what stands before the closing bracket.
fn join_trailing(before: &str, own: &str) -> String {
    if has_comment(own) {
        join(before, own)
    } else if has_comment(before) {
        // The bracket must not end up in the comment.
        format!("{}\n", before.trim_end())
    } else {
        own.to_owned()
    }
}

fn has_comment(text: &str) -> bool {
    text.contains('#')
}

fn raw(text: Option<&RawString>) -> String {
    text.and_then(RawString::as_str)
        .unwrap_or_default()
        .to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    const SETTINGS: &str = r#"# Written by hand.
allowedHosts = [
  "agreed.example.com", # the mirror
  "evil.example.com", # added later
  "also-agreed.example.com",
]
localHosts = ["localhost:80", "localhost:90"]
forceEnabledAtApiVersion = "0.5.0" # keep

# Folders
[[allowedPaths]]
host = "C:/agreed"
plugin = "/agreed"

# More folders
[[allowedPaths]]
host = "C:/evil"
plugin = "/evil"
readOnly = true

[[allowedPaths]]
host = "C:/read"
plugin = "/read"
readOnly = false # may write

[[allowedPaths]]
host = "C:/not-read"
plugin = "/cache"
"#;

    fn settings(text: &str) -> PluginSettings {
        parse(text).unwrap().into()
    }

    fn agreed() -> PluginSettings {
        settings(
            r#"allowedHosts = ["agreed.example.com", "also-agreed.example.com"]
            localHosts = ["localhost:80"]
            allowedPaths = [["C:/agreed", "/agreed"], ["C:/read", "/read"]]"#,
        )
    }

    fn edit(text: &str) -> String {
        let withdrawn = settings(text).beyond(&agreed());
        without_access(text, &withdrawn, &agreed()).unwrap()
    }

    #[test]
    fn should_take_out_only_what_was_not_agreed_to() {
        let expected = r#"# Written by hand.
allowedHosts = [
  "agreed.example.com", # the mirror
  # added later
  "also-agreed.example.com",
]
localHosts = ["localhost:80"]
forceEnabledAtApiVersion = "0.5.0" # keep

# Folders
[[allowedPaths]]
host = "C:/agreed"
plugin = "/agreed"

# More folders

[[allowedPaths]]
host = "C:/read"
plugin = "/read"
readOnly = true # may write

[[allowedPaths]]
host = "C:/not-read"
plugin = "/cache"
"#;

        assert_eq!(edit(SETTINGS), expected);
        assert_eq!(
            edit(&SETTINGS.replace('\n', "\r\n")),
            expected.replace('\n', "\r\n")
        );
    }

    #[test]
    fn should_keep_the_file_readable_when_the_last_entries_go() {
        for (text, expected) in [
            (
                "allowedHosts = [\"evil.example.com\"]\nallowedPaths = []\n",
                "allowedHosts = []\nallowedPaths = []\n",
            ),
            (
                "allowedHosts = [\n  \"agreed.example.com\",\n  \"evil.example.com\", # mine\n]\nallowedPaths = []\n",
                "allowedHosts = [\n  \"agreed.example.com\",\n  # mine\n]\nallowedPaths = []\n",
            ),
            (
                "allowedPaths = [{ host = \"C:/read\", plugin = \"/read\", readOnly = false }]\nallowedHosts = [\"*\", \"agreed.example.com\"]\n",
                "allowedPaths = [{ host = \"C:/read\", plugin = \"/read\", readOnly = true }]\nallowedHosts = [\"agreed.example.com\"]\n",
            ),
            (
                "allowedHosts = [\"evil.example.com\",]\nallowedPaths = []\n",
                "allowedHosts = []\nallowedPaths = []\n",
            ),
            // Notepad may put the mark there; nothing needs it.
            (
                "\u{feff}allowedHosts = [\"evil.example.com\"]\nallowedPaths = []\n",
                "allowedHosts = []\nallowedPaths = []\n",
            ),
            (
                "allowedHosts = []\n\n# mine\n[[allowedPaths]]\nhost = \"C:/evil\"\nplugin = \"/evil\"\n",
                "allowedHosts = []\nallowedPaths = []\n\n# mine\n",
            ),
        ] {
            assert_eq!(edit(text), expected);
        }
    }

    /// The file changed after it was shown: what the user has not seen is asked about.
    #[test]
    fn should_leave_access_that_was_not_shown() {
        let shown = settings("allowedHosts = [\"evil.example.com\"]\nallowedPaths = []\n");
        let text =
            "allowedHosts = [\"evil.example.com\", \"other.example.com\"]\nallowedPaths = []\n";

        assert_eq!(
            without_access(text, &shown, &agreed()).unwrap(),
            "allowedHosts = [\"other.example.com\"]\nallowedPaths = []\n"
        );
    }
}
