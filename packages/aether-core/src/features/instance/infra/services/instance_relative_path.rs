//! Resolving a plugin-supplied relative path inside an instance directory.
//!
//! `write_instance_file` / `read_instance_file` are the single audited way into an instance, so
//! everything they are handed is checked. A write needs two separate checks, and neither
//! replaces the other (a read opens its file without following any link instead of the second):
//!
//! * [`InstanceRelativePath`] (parsed in the domain) is pure string work. It refuses anything
//!   that is not a plain chain of name segments — absolute paths, drive letters, `..`, empty
//!   segments — before the filesystem is touched at all, so the functions here only ever receive
//!   a path that already passed it.
//! * [`resolve_instance_file_path`] then canonicalises what actually exists on disk and checks
//!   the result still sits under the instance root, which is what catches a **symlink** pointing
//!   out of the instance. A path can pass the first check and fail this one.
//!
//! The policy rules that need the filesystem or the plugin's identity live here as well:
//! [`check_plugin_write_allowed`] for `.metadata`, [`check_plugin_read_allowed`] for what a
//! plugin may read, and the 8.3 alias check inside [`resolve_instance_file_path`].

use std::path::{Path, PathBuf};

use crate::features::instance::domain::{
    ContentType, INSTANCE_METADATA_FOLDER_NAME, InstanceError, InstanceId, InstanceRelativePath,
};
use crate::features::settings::PLUGINS_FOLDER_NAME;
use crate::shared::safe_path::PathRejection;

fn invalid(path: &str, reason: PathRejection) -> InstanceError {
    InstanceError::InvalidRelativePath {
        path: path.to_owned(),
        reason,
    }
}

fn escapes(path: &str, instance_id: &InstanceId) -> InstanceError {
    InstanceError::PathEscapesInstance {
        path: path.to_owned(),
        instance_id: instance_id.to_string(),
    }
}

/// The deepest ancestor of `path` (possibly `path` itself) that exists on disk.
///
/// `symlink_metadata` on purpose: a symlink counts as existing even when its target does not, so
/// a dangling link is handed to `canonicalize` below and refused there rather than silently
/// treated as a free path.
fn deepest_existing(path: &Path) -> Option<&Path> {
    let mut current = path;
    loop {
        if current.symlink_metadata().is_ok() {
            return Some(current);
        }
        current = current.parent()?;
    }
}

/// Resolve `relative_path` against the directory of `instance_id` and prove the result stays
/// inside it.
///
/// The returned path is the one to actually use. The target itself need not exist — a write
/// creates it — but every part of it that *does* exist is canonicalised, so neither an
/// intermediate directory symlink nor a symlinked target can point out of the instance.
pub fn resolve_instance_file_path(
    instance_id: &InstanceId,
    instance_dir: &Path,
    relative_path: &InstanceRelativePath,
) -> Result<PathBuf, InstanceError> {
    let relative = relative_path.to_path_buf();

    // An instance directory that is missing is not a directory we create here: the caller is
    // expected to have checked the instance exists.
    let canonical_root =
        crate::shared::io::infra::canonicalize(instance_dir).map_err(InstanceError::storage)?;

    let candidate = canonical_root.join(&relative);

    let existing =
        deepest_existing(&candidate).ok_or_else(|| escapes(relative_path.as_str(), instance_id))?;

    let canonical_existing = crate::shared::io::infra::canonicalize(existing)
        .map_err(|_| escapes(relative_path.as_str(), instance_id))?;

    if !canonical_existing.starts_with(&canonical_root) {
        return Err(escapes(relative_path.as_str(), instance_id));
    }

    if reaches_metadata_by_alias(relative_path.as_str(), &canonical_root, &canonical_existing) {
        return Err(invalid(
            relative_path.as_str(),
            PathRejection::LauncherFolderAlias,
        ));
    }

    Ok(candidate)
}

/// Whether `relative_path` lands in `.metadata` on disk without naming it.
///
/// The `.metadata` rules ([`check_plugin_write_allowed`], [`ContentPath::parse`]) look at the
/// name a path spells, and a file system may know a directory by more than its name: on Windows,
/// `.metadata` also answers to its 8.3 short name (`METADA~1`). Which path *reaches* it is only
/// known once the path is canonicalised, so this compares the first component of the canonical
/// path with the first segment spelled. An alias is refused outright: there is no reason to use
/// one, and the rules for every spelling of the real name stay with the string checks.
fn reaches_metadata_by_alias(
    relative_path: &str,
    canonical_root: &Path,
    canonical_existing: &Path,
) -> bool {
    let is_metadata = |name: &str| name.eq_ignore_ascii_case(INSTANCE_METADATA_FOLDER_NAME);

    let spelled = relative_path
        .split(['/', '\\'])
        .next()
        .is_some_and(is_metadata);
    let reached = canonical_existing
        .strip_prefix(canonical_root)
        .ok()
        .and_then(|rest| rest.components().next())
        .and_then(|component| component.as_os_str().to_str())
        .is_some_and(is_metadata);

    reached && !spelled
}

/// Refuse a plugin write into `.metadata`, except the plugin's own
/// `.metadata/plugins/<plugin_id>/`.
///
/// `.metadata` is the core's state (`instance.json` holds the install stage, the loader and
/// `pack_info`): a plugin that could rewrite it could tell the launcher an instance is something
/// it is not. Reading has rules of its own ([`check_plugin_read_allowed`]).
///
/// `.metadata` is recognised case-insensitively (on Windows `.METADATA` is the same directory),
/// but permission is granted only for the exact spelling, and `plugin_id` is compared exactly:
/// a looser match would let one plugin into another's directory on a case-insensitive file system.
pub fn check_plugin_write_allowed(
    plugin_id: &str,
    relative_path: &InstanceRelativePath,
) -> Result<(), InstanceError> {
    let in_metadata = relative_path
        .first_segment()
        .eq_ignore_ascii_case(INSTANCE_METADATA_FOLDER_NAME);

    if !in_metadata || is_in_own_folder(plugin_id, relative_path) {
        return Ok(());
    }

    Err(invalid(
        relative_path.as_str(),
        PathRejection::PluginOwnFolderOnly,
    ))
}

/// Refuse a plugin reading anything of an instance but what it has a reason to:
///
/// * its own files, in `.metadata/plugins/<plugin_id>/` at any depth;
/// * content files, right in a content folder: what `list_content` names. Deeper is the mods' own
///   data;
/// * `<plugin_id>.json` in the root, where a tool the plugin runs may keep its state: packwiz's
///   installer writes `packwiz.json` there.
///
/// The rest of an instance is the user's: logs with chat, the server list, worlds, mod settings
/// with tokens. Every name is compared exactly, for the reason [`check_plugin_write_allowed`]
/// gives. The path alone decides, so the answer does not tell whether a refused file exists.
pub fn check_plugin_read_allowed(
    plugin_id: &str,
    relative_path: &InstanceRelativePath,
) -> Result<(), InstanceError> {
    let segments: Vec<&str> = relative_path.segments().collect();

    let allowed = match segments.as_slice() {
        [file] => file.strip_suffix(".json") == Some(plugin_id),
        [folder, _file] => ContentType::from_folder(folder).is_some(),
        _ => is_in_own_folder(plugin_id, relative_path),
    };

    if allowed {
        return Ok(());
    }

    Err(InstanceError::PluginReadNotAllowed {
        path: relative_path.as_str().to_owned(),
    })
}

/// Whether the path is a file in `.metadata/plugins/<plugin_id>/`, spelled exactly so.
fn is_in_own_folder(plugin_id: &str, relative_path: &InstanceRelativePath) -> bool {
    // The segment rules already ran when the path was parsed, so `..` and the rest are gone.
    let mut segments = relative_path.segments();

    segments.next() == Some(INSTANCE_METADATA_FOLDER_NAME)
        && segments.next() == Some(PLUGINS_FOLDER_NAME)
        && segments.next() == Some(plugin_id)
        // A path that stops at the directory itself is not a file in it.
        && segments.next().is_some()
}

/// Refuse a payload over `limit` before it is written or read.
pub fn check_size(path: &str, size: u64, limit: u64) -> Result<(), InstanceError> {
    if size > limit {
        return Err(InstanceError::FileTooLarge {
            path: path.to_owned(),
            size,
            limit,
        });
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::reaches_metadata_by_alias;

    // Canonical paths as `canonicalize` would give them for an 8.3 alias of `.metadata`: the
    // short name itself never shows up in them.
    #[test]
    fn should_detect_a_short_name_of_metadata_when_the_path_spells_it_that_way() {
        assert!(reaches_metadata_by_alias(
            "METADA~1/instance.json",
            Path::new("/instances/a"),
            Path::new("/instances/a/.metadata/instance.json"),
        ));
        assert!(reaches_metadata_by_alias(
            "METADA~1/new/file",
            Path::new("/instances/a"),
            Path::new("/instances/a/.metadata"),
        ));
    }

    #[test]
    fn should_leave_metadata_to_the_string_checks_when_spelled_by_its_name() {
        for relative in [".metadata/instance.json", ".METADATA/instance.json"] {
            assert!(!reaches_metadata_by_alias(
                relative,
                Path::new("/instances/a"),
                Path::new("/instances/a/.metadata/instance.json"),
            ));
        }
    }

    #[test]
    fn should_not_flag_a_path_when_it_is_outside_metadata() {
        assert!(!reaches_metadata_by_alias(
            "MODS~1/sodium.jar",
            Path::new("/instances/a"),
            Path::new("/instances/a/mods/sodium.jar"),
        ));
        assert!(!reaches_metadata_by_alias(
            "mods/new.jar",
            Path::new("/instances/a"),
            Path::new("/instances/a"),
        ));
    }
}
