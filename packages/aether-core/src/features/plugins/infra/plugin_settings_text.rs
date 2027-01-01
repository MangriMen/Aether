//! Changes single entries in the text of a plugin's settings file, leaving the rest of it as it
//! was written, comments and unknown keys included. A save over the whole file would lose those.

use serde::Serialize;
use toml_edit::{
    Array, ArrayOfTables, Decor, DocumentMut, InlineTable, Item, RawString, Table, Value,
};

use crate::{
    features::plugins::{AllowedPath, AllowedPathInput, LocalHost, PluginSettings},
    shared::io::domain::IoError,
};

use super::{AllowedPathV1, PluginSettingsV1};

const READ_ONLY: &str = "readOnly";

/// What becomes of one entry of a list.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Fate {
    Keep,
    Remove,
    /// Of a folder: only what the plugin may do in it changes.
    SetReadOnly(bool),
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

/// `text` changed to give `settings`, and nothing they do not. Fails when that cannot be done in
/// place: the file has to be written anew then, or access that was taken back might stay in it.
pub(super) fn with_settings(text: &str, settings: &PluginSettings) -> Result<String, IoError> {
    let saved = parse(text)?;
    if gives_exactly(saved.clone(), settings) {
        return Ok(text.to_owned());
    }

    let (text, has_crlf_only) = with_lf(text);
    let mut document = parse_document(&text)?;
    let wanted = PluginSettingsV1::from(settings.clone());

    let (fates, added) = match_up(&saved.allowed_hosts, wanted.allowed_hosts);
    edit_list(&mut document, "allowedHosts", &fates, texts(added));

    let (fates, added) = match_up(&saved.local_hosts, wanted.local_hosts);
    edit_list(&mut document, "localHosts", &fates, texts(added));

    let (fates, added) = match_up_folders(&saved.allowed_paths, wanted.allowed_paths);
    edit_list(&mut document, "allowedPaths", &fates, tables(&added)?);

    let (fates, added) = match_up(&saved.command_approvals, wanted.command_approvals);
    edit_list(&mut document, "commandApprovals", &fates, tables(&added)?);

    if saved.force_enabled_at_api_version != wanted.force_enabled_at_api_version {
        set_text(
            &mut document,
            "forceEnabledAtApiVersion",
            wanted.force_enabled_at_api_version,
        );
    }

    let edited = with_line_ends(document.to_string(), has_crlf_only);
    if gives_exactly(parse(&edited)?, settings) {
        Ok(edited)
    } else {
        Err(IoError::SerializationError(
            "the settings file is written in a way it cannot be changed in place".to_owned(),
        ))
    }
}

/// Whether a file that reads as `saved` gives all that `settings` do and nothing else. The order
/// counts only between the entries of one folder, where the plugin gets the last one.
fn gives_exactly(saved: PluginSettingsV1, settings: &PluginSettings) -> bool {
    let wanted = PluginSettingsV1::from(settings.clone());
    // Every field by name, so that a new one cannot be left out: access taken back would stay.
    let PluginSettingsV1 {
        allowed_hosts,
        local_hosts,
        // Compared as they are read, below: one folder can be written in several ways.
        allowed_paths: _,
        force_enabled_at_api_version,
        command_approvals,
    } = &saved;
    // As written: a local host that is not valid is not among the settings read, and must go too.
    let has_same_lists = are_same(allowed_hosts, wanted.allowed_hosts)
        && are_same(local_hosts, wanted.local_hosts)
        && are_same(command_approvals, wanted.command_approvals)
        && *force_enabled_at_api_version == wanted.force_enabled_at_api_version;

    let saved = PluginSettings::from(saved);
    has_same_lists
        && by_folder(&saved.allowed_paths) == by_folder(&settings.allowed_paths)
        && are_same(&saved.ignored_paths, settings.ignored_paths.clone())
}

fn are_same<T: PartialEq>(saved: &[T], wanted: Vec<T>) -> bool {
    let (fates, added) = match_up(saved, wanted);
    added.is_empty() && fates.iter().all(|fate| *fate == Fate::Keep)
}

fn by_folder(paths: &[AllowedPath]) -> Vec<&AllowedPath> {
    let mut paths: Vec<_> = paths.iter().collect();
    // Stable: the entries of one folder keep their order.
    paths.sort_by_key(|path| &path.host);
    paths
}

/// What becomes of each `saved` entry for the list to hold the `wanted` ones, each as many times
/// as it is there, and which of those have to be added.
fn match_up<T: PartialEq>(saved: &[T], mut wanted: Vec<T>) -> (Vec<Fate>, Vec<T>) {
    let fates = saved
        .iter()
        .map(
            |entry| match wanted.iter().position(|other| other == entry) {
                Some(index) => {
                    wanted.remove(index);
                    Fate::Keep
                }
                None => Fate::Remove,
            },
        )
        .collect();

    (fates, wanted)
}

/// As [`match_up`], but a folder the plugin only gets other rights to keeps its place.
fn match_up_folders(
    saved: &[AllowedPathV1],
    wanted: Vec<AllowedPathV1>,
) -> (Vec<Fate>, Vec<AllowedPathV1>) {
    let as_read: Vec<_> = saved.iter().cloned().map(as_read).collect();
    let (mut fates, mut added) = match_up(&as_read, wanted);

    for ((fate, saved), as_read) in fates.iter_mut().zip(saved).zip(&as_read) {
        // A pair has no place for the rights.
        if *fate != Fate::Remove || matches!(saved, AllowedPathV1::Legacy(..)) {
            continue;
        }
        let with_other_rights = added.iter().enumerate().find_map(|(index, entry)| {
            other_rights(as_read, entry).map(|read_only| (index, read_only))
        });
        if let Some((index, read_only)) = with_other_rights {
            added.remove(index);
            *fate = Fate::SetReadOnly(read_only);
        }
    }

    (fates, added)
}

/// The entry as it is written back once it was read.
fn as_read(entry: AllowedPathV1) -> AllowedPathV1 {
    let input = AllowedPathInput::from(entry);
    match input.clone().parse() {
        Ok(path) => path.into(),
        Err(_) => input.into(),
    }
}

/// The rights `wanted` gives, when it is the same folder under the same name as `saved`.
fn other_rights(saved: &AllowedPathV1, wanted: &AllowedPathV1) -> Option<bool> {
    match (saved, wanted) {
        (
            AllowedPathV1::Mapping { host, plugin, .. },
            AllowedPathV1::Mapping {
                host: wanted_host,
                plugin: wanted_plugin,
                read_only,
            },
        ) if host == wanted_host && plugin == wanted_plugin => Some(*read_only),
        _ => None,
    }
}

/// `text` without the access in `withdrawn`. A folder `agreed` lets the plugin read stays, to be
/// read only. Whatever else the file holds, access in neither of the two included, is not touched.
pub(super) fn without_access(
    text: &str,
    withdrawn: &PluginSettings,
    agreed: &PluginSettings,
) -> Result<String, IoError> {
    let (text, has_crlf_only) = with_lf(text);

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
            // One that does not say for which run grants nothing, so there is nothing to withdraw.
            let Some(entry) = entry.clone().into_approval() else {
                return Fate::Keep;
            };
            Fate::remove_if(
                withdrawn
                    .command_approvals
                    .iter()
                    .any(|had| had.covers(&entry.identity, &entry.plugin_sha256)),
            )
        })
        .collect();

    let mut document = parse_document(&text)?;
    change_entries(&mut document, "allowedHosts", &hosts);
    change_entries(&mut document, "localHosts", &local_hosts);
    change_entries(&mut document, "allowedPaths", &paths);
    change_entries(&mut document, "commandApprovals", &approvals);
    let edited = document.to_string();

    // What is written decides what the plugin may do, so it is read back before it is.
    saved.allowed_hosts = without_removed(saved.allowed_hosts, &hosts);
    saved.local_hosts = without_removed(saved.local_hosts, &local_hosts);
    for (path, fate) in saved.allowed_paths.iter_mut().zip(&paths) {
        if let (AllowedPathV1::Mapping { read_only, .. }, Fate::SetReadOnly(wanted)) = (path, fate)
        {
            *read_only = *wanted;
        }
    }
    saved.allowed_paths = without_removed(saved.allowed_paths, &paths);
    saved.command_approvals = without_removed(saved.command_approvals, &approvals);
    if parse(&edited)? != saved {
        return Err(IoError::SerializationError(
            "the settings file is written in a way its entries cannot be taken out of".to_owned(),
        ));
    }

    Ok(with_line_ends(edited, has_crlf_only))
}

/// `text` with the `\n` the editor ends the lines it writes with, and whether all had `\r\n`.
fn with_lf(text: &str) -> (String, bool) {
    let has_crlf_only = text.contains("\r\n") && !text.replace("\r\n", "").contains('\n');
    (text.replace("\r\n", "\n"), has_crlf_only)
}

/// Undoes [`with_lf`].
fn with_line_ends(text: String, has_crlf_only: bool) -> String {
    if has_crlf_only {
        text.replace('\n', "\r\n")
    } else {
        text
    }
}

fn parse(text: &str) -> Result<PluginSettingsV1, IoError> {
    toml::from_str(text).map_err(|err| IoError::DeserializationError(err.to_string()))
}

fn parse_document(text: &str) -> Result<DocumentMut, IoError> {
    text.parse()
        .map_err(|err: toml_edit::TomlError| IoError::DeserializationError(err.to_string()))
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

    if agreed.given_of(&path).is_some() {
        Fate::SetReadOnly(true)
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

fn texts(entries: Vec<String>) -> Vec<Item> {
    entries.into_iter().map(toml_edit::value).collect()
}

/// The entries as a save of the whole file writes them.
fn tables(entries: &[impl Serialize]) -> Result<Vec<Item>, IoError> {
    entries
        .iter()
        .map(|entry| {
            let text = toml::to_string(entry)
                .map_err(|err| IoError::SerializationError(err.to_string()))?;
            // Into a table of its own: that of a document has its place in the file set.
            let table: Table = parse_document(&text)?
                .iter()
                .map(|(key, value)| (key, value.clone()))
                .collect();
            Ok(Item::Table(table))
        })
        .collect()
}

/// The new entries go in first: a list that gets some is then never empty on the way.
fn edit_list(document: &mut DocumentMut, key: &str, fates: &[Fate], added: Vec<Item>) {
    add_entries(document, key, added);
    change_entries(document, key, fates);
}

/// Adds `entries` after those of the list `key`, the way that list is written.
fn add_entries(document: &mut DocumentMut, key: &str, entries: Vec<Item>) {
    for entry in entries {
        let list = document.entry(key).or_insert_with(|| {
            if entry.is_table() {
                Item::ArrayOfTables(ArrayOfTables::new())
            } else {
                toml_edit::value(Array::new())
            }
        });

        match list {
            Item::Value(Value::Array(array)) => {
                if let Ok(value) = entry.into_value() {
                    push_value(array, value);
                }
            }
            Item::ArrayOfTables(tables) => {
                if let Ok(table) = entry.into_table() {
                    tables.push(table);
                }
            }
            _ => {}
        }
    }
}

/// On a line of its own when the others are. A comment after the last entry stays with it.
fn push_value(array: &mut Array, mut value: Value) {
    let last = array.iter_mut().last();
    let mut rest = last.map_or_default(|last| take_suffix(last.decor_mut()));
    rest.push_str(&raw(Some(array.trailing())));

    let indents = array.iter().filter_map(|entry| {
        let prefix = raw(entry.decor().prefix());
        let (_, indent) = prefix.rsplit_once('\n')?;
        Some(indent.to_owned())
    });

    let (before, closing) = match (rest.rsplit_once('\n'), indents.last()) {
        (None, None) if array.is_empty() => (rest.clone(), rest),
        (None, None) => (" ".to_owned(), rest),
        (split, indent) => {
            let (comments, bracket_indent) = split.unwrap_or_default();
            let indent = indent.as_deref().unwrap_or("  ");
            let closing = split.map_or_default(|_| format!("\n{bracket_indent}"));
            (format!("{}\n{indent}", comments.trim_end()), closing)
        }
    };

    value.decor_mut().set_prefix(before);
    value.decor_mut().set_suffix("");
    array.push_formatted(value);
    array.set_trailing(closing);
}

fn take_suffix(decor: &mut Decor) -> String {
    let suffix = raw(decor.suffix());
    decor.set_suffix("");
    suffix
}

fn set_text(document: &mut DocumentMut, key: &str, text: Option<String>) {
    let Some(text) = text else {
        remove_key(document, key);
        return;
    };
    match document.get_mut(key).and_then(Item::as_value_mut) {
        Some(value) => replace_value(value, text.into()),
        None => {
            document.insert(key, toml_edit::value(text));
        }
    }
}

/// The comments above the key and beside its value stay: above the next key, or at the end of the
/// file when a table comes next, or nothing.
fn remove_key(document: &mut DocumentMut, key: &str) {
    let index = document.iter().position(|(other, _)| other == key);
    let (Some(index), Some((key, value))) = (index, document.remove_entry(key)) else {
        return;
    };

    let mut comments = raw(key.leaf_decor().prefix());
    let beside = raw(value.as_value().and_then(|value| value.decor().suffix()));
    if has_comment(&beside) {
        comments.push_str(beside.trim_start());
        comments.push('\n');
    }
    if !has_comment(&comments) {
        return;
    }

    if let Some((mut next, Item::Value(_))) = document.iter_mut().nth(index) {
        let own = raw(next.leaf_decor().prefix());
        next.leaf_decor_mut().set_prefix(format!("{comments}{own}"));
        return;
    }
    add_to_end(document, &comments);
}

fn add_to_end(document: &mut DocumentMut, comments: &str) {
    let trailing = format!("{comments}{}", raw(Some(document.trailing())));
    document.set_trailing(trailing);
}

/// `fates` are those of the entries of the list `key`, in their order in the file. Any others
/// after them stay.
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
        add_to_end(document, &comments);
    }
}

fn change_array(array: &mut Array, fates: &[Fate]) {
    // From the end, so that the numbers of those still to come hold.
    for (index, fate) in fates.iter().enumerate().rev() {
        match fate {
            Fate::Keep => {}
            Fate::SetReadOnly(read_only) => {
                if let Some(folder) = array.get_mut(index).and_then(Value::as_inline_table_mut) {
                    match folder.get_mut(READ_ONLY) {
                        Some(value) => replace_value(value, (*read_only).into()),
                        None => add_read_only(folder, *read_only),
                    }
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
            Fate::SetReadOnly(read_only) => {
                if let Some(folder) = tables.get_mut(index) {
                    match folder.get_mut(READ_ONLY).and_then(Item::as_value_mut) {
                        Some(value) => replace_value(value, (*read_only).into()),
                        None => {
                            folder.insert(READ_ONLY, toml_edit::value(*read_only));
                        }
                    }
                }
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

fn add_read_only(folder: &mut InlineTable, read_only: bool) {
    // The space before the closing brace.
    let last = folder.iter_mut().last();
    let closing = last.map_or_default(|(_, last)| take_suffix(last.decor_mut()));

    let mut value = Value::from(read_only);
    value.decor_mut().set_prefix(" ");
    value.decor_mut().set_suffix(closing);
    folder.insert(READ_ONLY, value);
}

/// The comments around the value stay.
fn replace_value(value: &mut Value, new: Value) {
    let decor = value.decor().clone();
    *value = new;
    *value.decor_mut() = decor;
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

    #[test]
    fn should_keep_the_rest_of_the_file_when_access_is_added_and_taken_back() {
        let text = r#"# Written by hand.
myOwnKey = 1 # mine
allowedPaths = [
  { host = "C:/read", plugin = "/read", note = "why" }, # packs
]
allowedHosts = [
  "one.example.com",
  # the mirror
  "two.example.com" # last
]

[myTable]
key = "value" # stays

# An approval
[[commandApprovals]]
jarSha256 = "ab"
pluginSha256 = "cd"
jar = "/cache/installer.jar"
approvedAt = "2026-01-01T00:00:00Z"
commandSha256 = "01"
filesSha256 = "02"
currentDir = "C:/pack"
"#;
        let mut given = settings(text);
        given.allowed_hosts.push("three.example.com".to_owned());
        given.local_hosts = vec![LocalHost::parse("localhost:80").unwrap()];
        given.allowed_paths[0].read_only = false;
        given.allowed_paths.push(AllowedPath {
            host: "C:/new".to_owned(),
            read_only: true,
            ..given.allowed_paths[0].clone()
        });
        let mut other = given.command_approvals[0].clone();
        other.identity.jar_sha256 = "ef".to_owned();
        given.command_approvals.push(other);
        given.force_enabled_at_api_version = Some("0.5.0".to_owned());

        let expected = r#"# Written by hand.
myOwnKey = 1 # mine
allowedPaths = [
  { host = "C:/read", plugin = "/read", note = "why", readOnly = false }, # packs
  { host = "C:/new", plugin = "/read", readOnly = true },
]
allowedHosts = [
  "one.example.com",
  # the mirror
  "two.example.com", # last
  "three.example.com"
]
localHosts = ["localhost:80"]
forceEnabledAtApiVersion = "0.5.0"

[myTable]
key = "value" # stays

# An approval
[[commandApprovals]]
jarSha256 = "ab"
pluginSha256 = "cd"
jar = "/cache/installer.jar"
approvedAt = "2026-01-01T00:00:00Z"
commandSha256 = "01"
filesSha256 = "02"
currentDir = "C:/pack"

[[commandApprovals]]
jarSha256 = "ef"
jvmOptions = []
pluginSha256 = "cd"
jar = "/cache/installer.jar"
approvedAt = "2026-01-01T00:00:00Z"
commandSha256 = "01"
filesSha256 = "02"
currentDir = "C:/pack"
"#;
        assert_eq!(with_settings(text, &given).unwrap(), expected);
        assert_eq!(
            with_settings(&text.replace('\n', "\r\n"), &given).unwrap(),
            expected.replace('\n', "\r\n")
        );

        // Two keys that were not there stay, giving nothing.
        let taken_back = text
            .replace("\"why\" }", "\"why\", readOnly = true }")
            .replace("\n[myTable]", "localHosts = []\n\n[myTable]");
        assert_eq!(
            with_settings(expected, &settings(text)).unwrap(),
            taken_back
        );
    }

    #[test]
    fn should_leave_nothing_of_the_access_taken_back_however_it_is_written() {
        let paths = "allowedPaths = [{ host = \"C:/agreed\", plugin = \"/agreed\" }]\n";
        let hosts = "allowedHosts = [\"agreed.example.com\"]\n";

        for text in [
            // In one line, in several, repeated.
            format!(
                "allowedHosts = [\"evil.example.com\", \"agreed.example.com\", \"evil.example.com\"]\n{paths}"
            ),
            format!(
                "allowedHosts = [\n  \"evil.example.com\" # mine\n  , \"agreed.example.com\",\n\n  \"evil.example.com\",\n]\n{paths}"
            ),
            // In every kind of quotes.
            format!(
                "\"allowedHosts\" = ['evil.example.com', '''evil.example.com''', \"agreed.example.com\"]\n{paths}"
            ),
            format!(
                "'allowedHosts' = [\"\"\"\nevil.example.com\"\"\", \"\\u0065vil.example.com\", \"agreed.example.com\"]\n{paths}"
            ),
            // The folder as an inline table, a pair, a table.
            format!(
                "{hosts}allowedPaths = [{{ plugin = '/evil', host = 'C:/evil', readOnly = false }}, {{ host = \"C:/agreed\", plugin = \"/agreed\" }}, [\"C:/evil\", \"/evil\"]]\n"
            ),
            format!(
                "{hosts}allowedPaths = [\n  {{ host = \"C:/agreed\", plugin = \"/agreed\" }},\n  {{ host = \"C:/evil\", plugin = \"//evil/\", more.of.it = 1 }}\n]\n"
            ),
            format!(
                "{hosts}[[allowedPaths]]\nhost = \"C:/evil\"\nplugin = \"/evil\"\nmore.of.it = 1\n\n[allowedPaths.other]\na = 1\n\n[[allowedPaths]]\nhost = \"C:/agreed\"\nplugin = \"/agreed\"\n\n[[allowedPaths]]\n\"host\" = \"C:/evil\"\n'plugin' = \"/evil\"\n"
            ),
            // Not a local host the launcher writes, so not among the settings read.
            format!("{hosts}{paths}localHosts = [\"8.8.8.8\"]\n"),
        ] {
            let wanted = settings(&text).within(&agreed());

            let edited = with_settings(&text, &wanted).unwrap();

            let left = parse(&edited).unwrap();
            assert_eq!(left.allowed_hosts, ["agreed.example.com"], "{edited}");
            assert!(left.local_hosts.is_empty(), "{edited}");
            let [folder] = left.allowed_paths.as_slice() else {
                panic!("{edited}");
            };
            let folder = AllowedPathInput::from(folder.clone());
            assert_eq!(folder.host, "C:/agreed");
            assert!(folder.read_only, "{edited}");
            assert!(!edited.contains("evil"), "{edited}");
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
