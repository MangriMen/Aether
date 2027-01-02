use std::{
    collections::BTreeMap,
    fs,
    path::{Component, Path, PathBuf},
};

use super::plugin_path::{PluginMountPoint, PluginPath, PluginPathRejection};
use crate::features::{instance::PluginId, settings::LocationInfo};

/// Where a plugin sees its own cache directory.
pub(crate) const PLUGIN_CACHE_MOUNT: &str = "/cache";

/// What a plugin calls the instance tree.
pub(crate) const PLUGIN_INSTANCES_MOUNT: &str = "/instances";

/// A directory the core has a name for in every plugin's paths: the one description of those
/// names, from which the path resolution, the Extism map and the names a folder of the user's
/// must stay clear of are all derived.
///
/// Not every one is mounted ([`Self::is_mounted`]): a plugin may name an instance to the core
/// without being able to open it.
///
/// A folder of the user's must not take their place or sit over or under them: the core's
/// guarantees about them (`/instances` closed to the sandbox, `/cache` the plugin's own) hold
/// only while nothing else answers for those names.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CoreMount {
    /// The plugin's own scratch space, read-write.
    Cache,
    /// The tree of all instances: a name only.
    Instances,
}

impl CoreMount {
    pub(crate) const ALL: [Self; 2] = [Self::Cache, Self::Instances];

    /// Where the plugin sees the mount.
    pub(crate) fn plugin_root(self) -> &'static str {
        match self {
            Self::Cache => PLUGIN_CACHE_MOUNT,
            Self::Instances => PLUGIN_INSTANCES_MOUNT,
        }
    }

    /// [`Self::plugin_root`] as a path to compare plugin paths with.
    pub(crate) fn plugin_root_path(self) -> PluginPath {
        PluginPath::parse(self.plugin_root()).expect("a core mount root is a plain plugin path")
    }

    /// The host folder behind the mount, for `plugin_id`.
    pub(crate) fn host_root(self, location_info: &LocationInfo, plugin_id: &PluginId) -> PathBuf {
        match self {
            Self::Cache => location_info.plugin_cache_dir(plugin_id),
            Self::Instances => location_info.instances_dir(),
        }
    }

    /// Whether the WASM sandbox can open the directory itself.
    ///
    /// An instance holds logs with chat, the server list and worlds, so a plugin gets at its
    /// files only through the host functions, which check every path. `/instances` is still what
    /// `instance_get_dir` answers and `run_command` takes.
    pub(crate) fn is_mounted(self) -> bool {
        match self {
            Self::Cache => true,
            Self::Instances => false,
        }
    }
}

/// A folder of the user's that a plugin may open, and the path it sees it under.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AllowedPath {
    /// Absolute path on the host.
    pub host: String,
    /// Absolute path inside the plugin sandbox, `/`-separated, clear of every [`CoreMount`].
    pub plugin: PluginMountPoint,
    /// The plugin may only read the folder. The default: a plugin gets to write only where the
    /// user explicitly said so.
    pub read_only: bool,
}

/// Why a folder cannot be given to a plugin.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AllowedPathRejection {
    /// The host path is relative: it would resolve against the launcher's working directory.
    HostNotAbsolute,
    /// The host folder does not exist, or is not a folder.
    HostNotAFolder,
    /// A whole drive or the filesystem root.
    HostIsRoot,
    /// The user's home folder, or a folder holding it: a plugin has no business in all of it.
    HostIsHome,
    /// The plugin path does not start with `/`.
    PluginNotAbsolute,
    /// The plugin path is not plain `/`-separated names (see [`PluginMountPoint`]): it has an
    /// empty, `.` or `..` segment, a `\` or a NUL byte.
    PluginNotNormalized,
    /// The plugin path is `/` itself, which would hide every other mount.
    PluginIsRoot,
    /// The plugin path is, contains or lies inside the plugin root of a [`CoreMount`].
    PluginReserved,
    /// The host folder is, contains or lies inside one of [`core_folders`].
    HostOverlapsCore,
    /// The way to the host folder goes through a link in a folder a plugin can or could write to,
    /// so it is not known to lead where the user meant.
    HostLinkReplaceable,
}

impl std::fmt::Display for AllowedPathRejection {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::HostNotAbsolute => "the host path is not absolute",
            Self::HostNotAFolder => "the host path is not an existing folder",
            Self::HostIsRoot => "a whole drive is never given to a plugin",
            Self::HostIsHome => "the home folder is never given to a plugin",
            Self::PluginNotAbsolute => "the plugin path must start with `/`",
            Self::PluginNotNormalized => {
                "the plugin path must be plain `/`-separated names, without empty, `.` or `..` \
                 parts or `\\`"
            }
            Self::PluginIsRoot => "the plugin path must not be `/`",
            Self::PluginReserved => "the plugin path overlaps `/cache` or `/instances`",
            Self::HostOverlapsCore => {
                "the host folder overlaps a folder the launcher keeps for itself: the instances, \
                 the plugins, the caches, the game files or the settings"
            }
            Self::HostLinkReplaceable => {
                "the host path goes through a link in a folder a plugin can write to, or once \
                 could, so the link may not be yours; if it is, give the plugin the folder it \
                 should lead to instead"
            }
        })
    }
}

/// A folder of the user's as it arrives (a settings file, the settings screen), before the
/// plugin side is checked: [`Self::parse`] is the only way to an [`AllowedPath`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AllowedPathInput {
    /// Path on the host.
    pub host: String,
    /// Path inside the plugin sandbox; a host-style path (`D:\packs`) is turned into the
    /// plugin's name for it (`/mnt/d/packs`).
    pub plugin: String,
    pub read_only: bool,
}

impl AllowedPathInput {
    /// Writes the plugin path the one way it is stored and compared, and checks it: a plain
    /// absolute path ([`PluginMountPoint`]) clear of every [`CoreMount`].
    pub fn parse(self) -> Result<AllowedPath, AllowedPathRejection> {
        let wasi = to_wasi_path(&self.plugin);
        // `/` and `\` trim down to nothing, which is the root and not a missing leading `/`.
        let plugin = if wasi.is_empty() && self.plugin.starts_with(['/', '\\']) {
            parse_mount_point("/")
        } else {
            parse_mount_point(&wasi)
        }?;

        Ok(AllowedPath {
            host: self.host,
            plugin,
            read_only: self.read_only,
        })
    }
}

impl From<AllowedPath> for AllowedPathInput {
    fn from(path: AllowedPath) -> Self {
        Self {
            host: path.host,
            plugin: path.plugin.into(),
            read_only: path.read_only,
        }
    }
}

/// A saved folder that was left out of the settings read, because the plugin side of it is not
/// a path a plugin may have: one written by hand, or before the checks existed. The rest of the
/// file is read as usual.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct IgnoredAllowedPath {
    pub path: AllowedPathInput,
    pub reason: AllowedPathRejection,
}

impl AllowedPath {
    /// `folder` mounted read-only where the plugin will look for it: under its WASI name, the
    /// one the core hands the plugin a file of that folder by. Refused if that name is not a mount
    /// point a plugin may have.
    pub fn read_only_folder(folder: &Path) -> Result<Self, AllowedPathRejection> {
        AllowedPathInput {
            host: folder.to_string_lossy().into_owned(),
            plugin: folder.to_string_lossy().into_owned(),
            read_only: true,
        }
        .parse()
    }

    /// Checks the host side of the mapping, not the existence of the host folder: that is up to
    /// the caller. The plugin side was checked when the path was parsed.
    pub fn validate(&self) -> Result<(), AllowedPathRejection> {
        let host = Path::new(&self.host);

        if !host.is_absolute() {
            return Err(AllowedPathRejection::HostNotAbsolute);
        }

        // A whole drive holds every folder of the user's and the launcher's own: no overlap
        // check could keep the plugin out of them.
        if is_filesystem_root(host) {
            return Err(AllowedPathRejection::HostIsRoot);
        }

        Ok(())
    }

    /// [`Self::validate`], and the host folder must not overlap any of [`core_folders`]: it
    /// would replace the core's mount in Extism's map, or open the instances to the plugin.
    pub fn validate_against(&self, core_folders: &[PathBuf]) -> Result<(), AllowedPathRejection> {
        self.validate()?;

        if overlaps_core_folder(&self.host, core_folders) {
            return Err(AllowedPathRejection::HostOverlapsCore);
        }

        Ok(())
    }

    /// Refuses a folder reached through a link that lies in one of `writable` (see
    /// [`writable_folders`]). A plugin can put such a link in place of the folder, or of one on
    /// the way to it, and the folder would then open wherever the link leads.
    ///
    /// Links anywhere else are the user's own and are followed. One the user made in a folder a
    /// plugin can or could write to cannot be told from a plugin's, so it is refused too.
    pub fn validate_links(&self, writable: &[PathBuf]) -> Result<(), AllowedPathRejection> {
        if follows_link_in(Path::new(&self.host), writable) {
            return Err(AllowedPathRejection::HostLinkReplaceable);
        }

        Ok(())
    }

    /// Whether the plugin can open `file` (a host path) by the name the core gives it, its WASI
    /// name. Only a mount under its own WASI name answers for that name, so a folder mapped
    /// elsewhere does not count.
    pub fn exposes(&self, file: &Path) -> bool {
        exposes(&self.host, &self.plugin, file)
    }

    /// Whether `other` is this folder under this name with no more rights than here.
    pub fn covers(&self, other: &Self) -> bool {
        self.is_same_folder(other) && (other.read_only || !self.read_only)
    }

    /// Whether `other` is this folder under this name, whatever the plugin may do in it.
    pub fn is_same_folder(&self, other: &Self) -> bool {
        self.host == other.host && self.plugin == other.plugin
    }
}

fn exposes(host: &str, plugin: &PluginMountPoint, file: &Path) -> bool {
    plugin.as_str() == to_wasi_path(host)
        && is_within(&to_wasi_path(&file.to_string_lossy()), plugin.as_str())
}

/// The user's folders as an instance gets them, keyed like the map Extism builds (the later
/// entry winning). Two lists that mount the same are equal whatever their order or repeats, so
/// comparing with the settings tells exactly whether a restart would change what the plugin sees.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct FolderMounts(BTreeMap<(String, bool), PluginMountPoint>);

impl FolderMounts {
    pub fn of<'a>(paths: impl IntoIterator<Item = &'a AllowedPath>) -> Self {
        Self(
            paths
                .into_iter()
                .map(|path| ((path.host.clone(), path.read_only), path.plugin.clone()))
                .collect(),
        )
    }

    /// [`AllowedPath::exposes`] for any of these folders.
    pub fn exposes(&self, file: &Path) -> bool {
        self.0
            .iter()
            .any(|((host, _), plugin)| exposes(host, plugin, file))
    }
}

/// The plugin side of a folder of the user's, parsed: a [`PluginMountPoint`] clear of every
/// [`CoreMount`].
fn parse_mount_point(plugin: &str) -> Result<PluginMountPoint, AllowedPathRejection> {
    // `..` here would not escape on the host — the mount is a capability — but it would make
    // the reserved-mount check below compare names that do not mean what they say.
    let path = PluginMountPoint::parse(plugin).map_err(|err| match err.reason {
        PluginPathRejection::NotAbsolute => AllowedPathRejection::PluginNotAbsolute,
        PluginPathRejection::Root => AllowedPathRejection::PluginIsRoot,
        PluginPathRejection::Segment(_) => AllowedPathRejection::PluginNotNormalized,
    })?;

    if CoreMount::ALL
        .into_iter()
        .map(CoreMount::plugin_root_path)
        .any(|mount| path.overlaps(&mount))
    {
        return Err(AllowedPathRejection::PluginReserved);
    }

    Ok(path)
}

/// The host folders a folder of the user's must stay clear of: those the core mounts for the
/// plugin itself, and everything the core runs or trusts.
///
/// - `plugins/` holds each plugin's binary, `settings.toml` and trust record: a plugin that could
///   write there would grant itself folders and hosts, or replace another plugin.
/// - `cache/` holds the Java runtimes the core starts (`run_command` allows what is under their
///   `bin`), the compiled wasm it loads, and the caches of the other plugins.
/// - `.minecraft/` holds the libraries, natives and game versions the core puts on the game's
///   class path and launches.
/// - `data/` holds the app database, and the settings folder the settings and the credentials.
pub(crate) fn core_folders(location_info: &LocationInfo, plugin_id: &PluginId) -> Vec<PathBuf> {
    // The plugin's cache is within `cache/`, but the one folder there it is given itself.
    CoreMount::ALL
        .into_iter()
        .map(|mount| mount.host_root(location_info, plugin_id))
        .chain([
            location_info.cache_dir(),
            location_info.plugins_dir(),
            location_info.metadata_dir(),
            location_info.data_dir(),
            location_info.settings_dir().to_path_buf(),
        ])
        .collect()
}

/// The folders of a plugin's settings that its instance is built with, and those it is not,
/// each with why. The plugin side of a folder is valid by construction ([`PluginMountPoint`]);
/// the host side is not: the file may predate a check, or have been changed by hand, so what is
/// stored is not all mounted.
/// Whatever asks what a plugin can open goes by the first list, never by the settings as saved.
///
/// `writable` are the folders where a link may be a plugin's, besides those of `paths`.
pub(crate) fn partition_mountable<'a>(
    paths: &'a [AllowedPath],
    core_folders: &[PathBuf],
    writable: &[PathBuf],
) -> (
    Vec<&'a AllowedPath>,
    Vec<(&'a AllowedPath, AllowedPathRejection)>,
) {
    let writable = [writable_folders(paths, core_folders).as_slice(), writable].concat();
    let mut mountable = Vec::new();
    let mut refused = Vec::new();

    for path in paths {
        let checked = path
            .validate_against(core_folders)
            .and_then(|()| path.validate_links(&writable));

        match checked {
            Ok(()) => mountable.push(path),
            Err(reason) => refused.push((path, reason)),
        }
    }

    (mountable, refused)
}

/// The host folders among `given` that a plugin may write to, and so may have put links into.
/// Without those that fail the other checks: they are not mounted, and a whole drive among them
/// would turn every link of the user's into a suspect.
pub(crate) fn writable_folders<'a>(
    given: impl IntoIterator<Item = &'a AllowedPath>,
    core_folders: &[PathBuf],
) -> Vec<PathBuf> {
    given
        .into_iter()
        .filter(|path| !path.read_only && path.validate_against(core_folders).is_ok())
        .map(|path| PathBuf::from(&path.host))
        .collect()
}

/// Whether `folder`, remembered by its real path, now leads to a place no folder of the user's
/// may be. A plugin can turn a folder within another of its own into a link there, and taken for
/// writable it would make every link of the user's a suspect. The folder the link is in is
/// remembered too, so leaving this one out hides nothing.
///
/// Any other move is the user's to make: what a plugin left in the folder moved with it.
pub(crate) fn leads_out_of_bounds(folder: &Path, core_folders: &[PathBuf]) -> bool {
    dunce::canonicalize(folder).is_ok_and(|now| {
        now != folder
            && (is_filesystem_root(&now)
                || overlaps_core_folder(&now.to_string_lossy(), core_folders))
    })
}

/// How many links are followed before a path is taken for a loop, as Linux counts them.
const MAX_LINKS: usize = 40;

/// Whether opening `host` follows a link that lies in one of `writable`. Walks the path the way
/// the system does, links in the targets of links included: comparing where the path leads with
/// how it is written would not tell whose link took it there.
fn follows_link_in(host: &Path, writable: &[PathBuf]) -> bool {
    // Never holds a link, so its parent is the real one.
    let mut at = PathBuf::new();
    let mut rest = as_opened(&std::path::absolute(host).unwrap_or_else(|_| host.to_path_buf()));
    let mut links = 0;

    loop {
        let mut components = rest.components();
        let Some(component) = components.next() else {
            return false;
        };
        let mut after = components.as_path().to_path_buf();

        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                at.pop();
            }
            Component::Prefix(_) | Component::RootDir => at.push(component),
            Component::Normal(name) => {
                let entry = at.join(name);
                let is_link =
                    fs::symlink_metadata(&entry).is_ok_and(|metadata| metadata.is_symlink());

                if is_link {
                    links += 1;
                    if links > MAX_LINKS || writable.iter().any(|folder| lies_in(&at, folder)) {
                        return true;
                    }
                    let Ok(target) = fs::read_link(&entry) else {
                        return true;
                    };
                    // From the start again: `join` knows what each kind of target is relative to.
                    after = as_opened(&at.join(target).join(after));
                    at = PathBuf::new();
                } else {
                    at = entry;
                }
            }
        }

        rest = after;
    }
}

/// `path` as the system takes it apart: `..` is followed only after what comes before it.
#[cfg(not(windows))]
fn as_opened(path: &Path) -> PathBuf {
    path.to_path_buf()
}

/// `path`, an absolute one, as the system takes it apart: Windows takes `..` out by the names
/// before it opens anything. In the `\\?\` form, in which every beginning of the path names just
/// what it does within the whole: without it a trailing space or dot is dropped, and a path of
/// more than 260 characters or a device name leads elsewhere.
#[cfg(windows)]
fn as_opened(path: &Path) -> PathBuf {
    use std::{ffi::OsString, path::Prefix};

    let path = lexically_normalized(path);
    let mut components = path.components();
    let Some(Component::Prefix(prefix)) = components.next() else {
        return path;
    };

    let mut verbatim = OsString::from(r"\\?\");
    match prefix.kind() {
        Prefix::Disk(_) => verbatim.push(prefix.as_os_str()),
        Prefix::UNC(server, share) => {
            verbatim.push(r"UNC\");
            verbatim.push(server);
            verbatim.push(r"\");
            verbatim.push(share);
        }
        _ => return path,
    }
    verbatim.push(components.as_path());
    PathBuf::from(verbatim)
}

/// Whether `dir`, a path without links, is `folder` or lies under it. By what the folders are and
/// not by their names: most file systems of macOS have no case, so one folder has many spellings.
#[cfg(unix)]
fn lies_in(dir: &Path, folder: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;

    let identity = |path: &Path| {
        fs::metadata(path)
            .ok()
            .map(|metadata| (metadata.dev(), metadata.ino()))
    };

    identity(folder).is_some_and(|folder| dir.ancestors().any(|dir| identity(dir) == Some(folder)))
}

#[cfg(not(unix))]
fn lies_in(dir: &Path, folder: &Path) -> bool {
    is_within(&comparable(dir), &comparable(folder))
}

/// Whether `host` (a stored folder) overlaps a folder of the core. For the loader, which drops
/// such a folder from settings written before the check existed rather than fail the plugin.
pub(super) fn overlaps_core_folder(host: &str, core_folders: &[PathBuf]) -> bool {
    let host = comparable(Path::new(host));

    core_folders.iter().any(|core| {
        let core = comparable(core);
        is_within(&host, &core) || is_within(&core, &host)
    })
}

/// Whether `path` is a whole drive or the filesystem root, however it is written to lead
/// there: `D:\x\..` is `D:\`, and `Path::parent` alone does not see it. Resolved against the
/// disk when the path exists (a link to the root is the root); otherwise `..` is taken out
/// without touching the disk.
pub(crate) fn is_filesystem_root(path: &Path) -> bool {
    dunce::canonicalize(path)
        .unwrap_or_else(|_| lexically_normalized(path))
        .parent()
        .is_none()
}

/// `path` without `.` and `..` segments, by the names alone. A `..` at the root stays there, as
/// it does on disk.
fn lexically_normalized(path: &Path) -> PathBuf {
    let mut normalized = PathBuf::new();

    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                if matches!(
                    normalized.components().next_back(),
                    Some(Component::Normal(_))
                ) {
                    normalized.pop();
                }
            }
            other => normalized.push(other),
        }
    }

    normalized
}

/// A host path in the one form two paths are compared in: symlinks and `..` resolved as far as
/// the path exists (the rest is taken as written), `/`-separated, and without case on Windows,
/// whose file system has none.
fn comparable(path: &Path) -> String {
    // In one form even where the system cannot resolve it, as on some RAM disks of Windows.
    let absolute = std::path::absolute(path).unwrap_or_else(|_| path.to_path_buf());
    let resolved = resolve_existing(&as_opened(&absolute));
    let text = resolved.to_string_lossy();

    if cfg!(windows) {
        text.replace('\\', "/").trim_end_matches('/').to_lowercase()
    } else {
        text.trim_end_matches('/').to_owned()
    }
}

/// Not by `dunce`: it leaves the `\\?\` of Windows on some paths and not on others, by their
/// length and names, so a folder and one within it could come out in two forms.
fn resolve_existing(path: &Path) -> PathBuf {
    if let Ok(resolved) = fs::canonicalize(path) {
        return resolved;
    }

    match (path.parent(), path.file_name()) {
        (Some(parent), Some(name)) => resolve_existing(parent).join(name),
        _ => path.to_path_buf(),
    }
}

/// `path` is `base` or lies under it, by whole segments.
fn is_within(path: &str, base: &str) -> bool {
    path.strip_prefix(base)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}

/// Convert a Windows absolute path (e.g. `D:\path\to\file`) to a WASI-compatible
/// path (`/mnt/d/path/to/file`). Non-Windows paths are returned as-is with `/` normalization.
pub(crate) fn to_wasi_path(input: &str) -> String {
    let path = input.replace('\\', "/");

    // Check for Windows drive letter pattern (e.g., "C:/" or "d:/")
    let path = if path.len() >= 2
        && path.as_bytes()[1] == b':'
        && (path.len() == 2 || path.as_bytes()[2] == b'/')
    {
        let drive_letter = path.as_bytes()[0].to_ascii_lowercase() as char;
        let rest = if path.len() > 3 { &path[3..] } else { "" };
        format!("/mnt/{drive_letter}/{rest}")
    } else {
        path
    };

    // Collapse double slashes and trailing slash
    let mut result = String::with_capacity(path.len());
    for c in path.chars() {
        if c == '/' && result.ends_with('/') {
            continue;
        }
        result.push(c);
    }
    result.trim_end_matches('/').to_string()
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;
    use crate::test_support::link_dir;

    fn absolute(path: &str) -> String {
        if cfg!(windows) {
            format!(r"C:\{}", path.replace('/', r"\"))
        } else {
            format!("/{path}")
        }
    }

    fn mapping(plugin: &str) -> AllowedPath {
        AllowedPath {
            host: absolute("packs"),
            plugin: plugin.into(),
            read_only: true,
        }
    }

    /// The plugin side alone, parsed the way settings are.
    fn plugin_side(plugin: &str) -> Result<AllowedPath, AllowedPathRejection> {
        AllowedPathInput {
            host: absolute("packs"),
            plugin: plugin.to_owned(),
            read_only: true,
        }
        .parse()
    }

    #[test]
    fn should_accept_a_folder_when_it_is_mounted_under_its_own_name() {
        assert_eq!(mapping("/mnt/c/packs").validate(), Ok(()));
        assert_eq!(mapping("/packs").validate(), Ok(()));
        assert_eq!(
            mapping("/cached").validate(),
            Ok(()),
            "a lookalike is no overlap"
        );
    }

    #[test]
    fn should_refuse_a_host_path_when_it_is_relative() {
        // It would be opened relative to the launcher's working directory.
        for host in ["packs", "../..", "ro:packs"] {
            let path = AllowedPath {
                host: host.to_owned(),
                ..mapping("/packs")
            };
            assert_eq!(
                path.validate(),
                Err(AllowedPathRejection::HostNotAbsolute),
                "{host}"
            );
        }
    }

    #[test]
    fn should_refuse_plugin_paths_when_they_lie_over_or_under_the_core_mounts() {
        for plugin in ["/cache", "/cache/x", "/instances", "/instances/a/b"] {
            assert_eq!(
                plugin_side(plugin),
                Err(AllowedPathRejection::PluginReserved),
                "{plugin}"
            );
        }
    }

    fn host_mapping(host: &Path, plugin: &str) -> AllowedPath {
        AllowedPath {
            host: host.to_string_lossy().into_owned(),
            plugin: plugin.into(),
            read_only: false,
        }
    }

    #[test]
    fn should_refuse_a_host_folder_when_it_overlaps_a_core_folder() {
        let root = tempfile::tempdir().unwrap();
        let cache = root.path().join("cache").join("plugins").join("p");
        let instances = root.path().join("instances");
        std::fs::create_dir_all(&cache).unwrap();
        std::fs::create_dir_all(instances.join("a")).unwrap();
        let core = [cache.clone(), instances.clone()];

        for host in [
            cache.clone(),
            instances.clone(),
            // Inside, and containing, either of them.
            instances.join("a"),
            cache.join("sub"),
            root.path().to_path_buf(),
            root.path().join("cache"),
            // The same folder reached another way.
            instances.join("a").join(".."),
            PathBuf::from(format!("{}/", instances.to_string_lossy())),
        ] {
            assert_eq!(
                host_mapping(&host, "/x").validate_against(&core),
                Err(AllowedPathRejection::HostOverlapsCore),
                "{}",
                host.display()
            );
        }
    }

    #[test]
    fn should_refuse_a_host_folder_when_it_overlaps_the_plugins_folder() {
        let root = tempfile::tempdir().unwrap();
        let location_info =
            LocationInfo::new(root.path().join("settings"), root.path().join("config"));
        std::fs::create_dir_all(location_info.plugin_dir(&PluginId::from_static("other"))).unwrap();
        let core = core_folders(&location_info, &PluginId::from_static("self"));

        for host in [
            location_info.plugins_dir(),
            location_info.plugin_dir(&PluginId::from_static("self")),
            location_info.plugin_dir(&PluginId::from_static("other")),
            location_info.config_dir().to_path_buf(),
        ] {
            assert_eq!(
                host_mapping(&host, "/x").validate_against(&core),
                Err(AllowedPathRejection::HostOverlapsCore),
                "{}",
                host.display()
            );
        }
    }

    #[test]
    fn should_refuse_a_host_folder_when_it_overlaps_what_the_core_runs_or_trusts() {
        let root = tempfile::tempdir().unwrap();
        let location_info =
            LocationInfo::new(root.path().join("settings"), root.path().join("config"));
        let core = core_folders(&location_info, &PluginId::from_static("self"));

        for host in [
            // The Java runtimes, whose `bin` the core lets a plugin start.
            location_info.java_dir(),
            location_info.java_dir().join("jre-21"),
            location_info.wasm_cache_dir(),
            location_info.cache_dir(),
            // The cache of another plugin.
            location_info.plugin_cache_dir(&PluginId::from_static("other")),
            location_info.cache_dir().join("plugins"),
            location_info.libraries_dir(),
            location_info.natives_dir(),
            location_info.version_dir("1.21"),
            location_info.assets_dir(),
            location_info.metadata_dir(),
            location_info.data_dir(),
            // The settings and the credentials.
            location_info.settings_dir().to_path_buf(),
            location_info.settings_dir().join("credentials.json"),
        ] {
            assert_eq!(
                host_mapping(&host, "/x").validate_against(&core),
                Err(AllowedPathRejection::HostOverlapsCore),
                "{}",
                host.display()
            );
        }
    }

    #[test]
    fn should_accept_a_host_folder_when_it_is_beside_the_launcher_folders() {
        let root = tempfile::tempdir().unwrap();
        let location_info =
            LocationInfo::new(root.path().join("settings"), root.path().join("config"));
        let core = core_folders(&location_info, &PluginId::from_static("self"));

        for host in ["packs", "config-backup", "cached"] {
            assert_eq!(
                host_mapping(&root.path().join(host), "/x").validate_against(&core),
                Ok(()),
                "{host}"
            );
        }
    }

    #[test]
    fn should_refuse_a_host_when_it_is_a_whole_drive() {
        let roots: &[&str] = if cfg!(windows) {
            &[r"C:\", "C:/", r"\\server\share\"]
        } else {
            &["/"]
        };

        for host in roots {
            assert_eq!(
                host_mapping(Path::new(host), "/x").validate(),
                Err(AllowedPathRejection::HostIsRoot),
                "{host}"
            );
        }
    }

    #[test]
    fn should_refuse_a_host_when_dot_dot_leads_to_a_whole_drive() {
        let hosts: &[&str] = if cfg!(windows) {
            &[r"C:\x\..", r"C:\x\y\..\..", r"C:\.", r"C:\..", "C:/x/.."]
        } else {
            &["/x/..", "/x/y/../..", "/.", "/.."]
        };

        for host in hosts {
            assert_eq!(
                host_mapping(Path::new(host), "/x").validate(),
                Err(AllowedPathRejection::HostIsRoot),
                "{host}"
            );
        }
    }

    #[test]
    fn should_accept_a_host_when_dot_dot_stays_below_the_root() {
        let host = absolute("x/../packs");

        assert_eq!(host_mapping(Path::new(&host), "/x").validate(), Ok(()));
    }

    #[test]
    fn should_accept_a_host_folder_when_it_is_clear_of_the_core_folders() {
        let root = tempfile::tempdir().unwrap();
        let core = [root.path().join("cache"), root.path().join("instances")];
        std::fs::create_dir_all(root.path().join("packs")).unwrap();

        for host in ["packs", "instances2", "cached"] {
            assert_eq!(
                host_mapping(&root.path().join(host), "/x").validate_against(&core),
                Ok(()),
                "{host}"
            );
        }
    }

    #[cfg(windows)]
    #[test]
    fn should_compare_host_folders_without_case_when_the_host_is_windows() {
        let root = tempfile::tempdir().unwrap();
        let instances = root.path().join("instances");
        std::fs::create_dir_all(&instances).unwrap();

        let shouting = instances.to_string_lossy().to_uppercase();
        assert_eq!(
            host_mapping(Path::new(&shouting), "/x")
                .validate_against(std::slice::from_ref(&instances)),
            Err(AllowedPathRejection::HostOverlapsCore)
        );

        // Not created yet: compared as written.
        let missing = root.path().join("Later");
        let missing_upper = root.path().join("LATER").join("deep");
        assert_eq!(
            host_mapping(&missing_upper, "/x").validate_against(&[missing]),
            Err(AllowedPathRejection::HostOverlapsCore)
        );
    }

    #[test]
    fn should_refuse_a_plugin_path_when_it_is_malformed() {
        assert_eq!(
            plugin_side("packs"),
            Err(AllowedPathRejection::PluginNotAbsolute)
        );
        assert_eq!(
            plugin_side(""),
            Err(AllowedPathRejection::PluginNotAbsolute)
        );
        for root in ["/", "//", "\\"] {
            assert_eq!(
                plugin_side(root),
                Err(AllowedPathRejection::PluginIsRoot),
                "{root}"
            );
        }
        for plugin in ["/packs/../instances", "/./cache"] {
            assert_eq!(
                plugin_side(plugin),
                Err(AllowedPathRejection::PluginNotNormalized),
                "{plugin}"
            );
        }
    }

    #[test]
    fn should_normalize_a_plugin_path_when_it_has_repeated_or_trailing_separators() {
        for (written, stored) in [
            ("/a//b", "/a/b"),
            ("/a/", "/a"),
            (r"/packs\sub", "/packs/sub"),
        ] {
            let path = plugin_side(written).unwrap();
            assert_eq!(path.plugin.as_str(), stored, "{written}");
        }
        assert_eq!(
            plugin_side("/a/../b"),
            Err(AllowedPathRejection::PluginNotNormalized)
        );
    }
    #[test]
    fn should_refuse_a_plugin_path_when_a_segment_is_not_a_plain_name() {
        for plugin in [
            // One segment off Windows, three on it: the reserved check would compare
            // `packs\..\cache` with `/cache` and see no overlap.
            r"/packs\..\cache",
            "/packs/a\0b",
        ] {
            assert_eq!(
                plugin_side(plugin),
                Err(AllowedPathRejection::PluginNotNormalized),
                "{plugin:?}"
            );
        }
    }

    #[test]
    fn should_accept_a_folder_when_its_name_is_special_only_to_some_file_system() {
        // The mount point is the folder's own path in WASI form, never a file the core opens:
        // a name the user's file system allows is not refused for what Windows makes of it.
        for name in ["aux", "aux.packs", "com1.d", "My Pack ", "pack.", "a:b"] {
            let folder = AllowedPathInput {
                host: absolute(&format!("Modpacks/{name}")),
                plugin: format!("/mnt/d/Modpacks/{name}"),
                read_only: true,
            }
            .parse()
            .unwrap();

            assert_eq!(folder.validate(), Ok(()), "{name:?}");
        }

        let picked = AllowedPath::read_only_folder(Path::new("/home/u/aux")).unwrap();
        assert_eq!(picked.plugin.as_str(), "/home/u/aux");
    }

    #[test]
    fn should_parse_every_core_mount_root_when_comparing_plugin_paths() {
        for mount in CoreMount::ALL {
            assert_eq!(mount.plugin_root_path().as_str(), mount.plugin_root());
        }
    }

    #[test]
    fn should_normalize_a_plugin_path_when_it_is_host_style() {
        for plugin in [r"D:\packs\\simple\", "/mnt/d/packs//simple/"] {
            let path = plugin_side(plugin).unwrap();

            assert_eq!(path.plugin.as_str(), "/mnt/d/packs/simple", "{plugin}");
            assert_eq!(path.validate(), Ok(()));
        }
    }

    #[test]
    fn should_mount_a_picked_folder_read_only_under_its_wasi_name_when_given_read_only_access() {
        let path = AllowedPath::read_only_folder(Path::new(r"D:\packs\simple")).unwrap();

        assert_eq!(path.host, r"D:\packs\simple");
        assert_eq!(path.plugin.as_str(), "/mnt/d/packs/simple");
        assert!(path.read_only);
    }

    #[test]
    fn should_leave_out_a_folder_when_it_cannot_be_mounted() {
        let root = tempfile::tempdir().unwrap();
        let cache = root.path().join("cache");
        let packs = AllowedPath::read_only_folder(&root.path().join("packs")).unwrap();
        let in_core = AllowedPath::read_only_folder(&cache.join("sub")).unwrap();
        let relative = AllowedPath {
            host: "packs".to_owned(),
            ..packs.clone()
        };

        let paths = [in_core.clone(), packs.clone(), relative.clone()];
        let (mountable, refused) = partition_mountable(&paths, &[cache], &[]);

        assert_eq!(mountable, [&packs]);
        assert_eq!(
            refused,
            [
                (&in_core, AllowedPathRejection::HostOverlapsCore),
                (&relative, AllowedPathRejection::HostNotAbsolute),
            ]
        );
    }

    // ── links on the way to a folder ──

    /// Folders under a temporary directory, with `out` the one a plugin may write to.
    struct Tree(tempfile::TempDir);

    impl Tree {
        fn new(folders: &[&str]) -> Self {
            let root = tempfile::tempdir().unwrap();
            for folder in ["out", "elsewhere"].iter().chain(folders) {
                std::fs::create_dir_all(root.path().join(folder)).unwrap();
            }
            Self(root)
        }

        fn at(&self, path: &str) -> PathBuf {
            self.0.path().join(path)
        }

        fn link(&self, link: &str, target: &str) -> &Self {
            link_dir(&self.at(target), &self.at(link));
            self
        }

        fn check(&self, host: &str) -> Result<(), AllowedPathRejection> {
            host_mapping(&self.at(host), "/x").validate_links(&[self.at("out")])
        }
    }

    const REPLACEABLE: Result<(), AllowedPathRejection> =
        Err(AllowedPathRejection::HostLinkReplaceable);

    #[test]
    fn should_accept_a_folder_when_there_is_no_link_on_the_way() {
        let tree = Tree::new(&["out/inner/deep"]);

        for host in [
            "out",
            "out/inner",
            "out/inner/deep",
            "out/gone",
            "elsewhere",
        ] {
            assert_eq!(tree.check(host), Ok(()), "{host}");
        }
    }

    #[test]
    fn should_refuse_a_folder_when_it_or_its_parent_is_a_link_in_a_writable_folder() {
        let tree = Tree::new(&["elsewhere/deep", "out/sub"]);
        tree.link("out/inner", "elsewhere")
            .link("out/sub/inner", "elsewhere")
            // Within the writable folder too: it is not told apart.
            .link("out/own", "out/sub");

        for host in ["out/inner", "out/inner/deep", "out/sub/inner", "out/own"] {
            assert_eq!(tree.check(host), REPLACEABLE, "{host}");
        }
    }

    #[test]
    fn should_follow_a_link_of_the_user_when_no_plugin_may_write_where_it_lies() {
        let tree = Tree::new(&["out/inner", "elsewhere/deep"]);
        tree.link("mine", "elsewhere").link("to-out", "out");

        for host in ["mine", "mine/deep", "to-out", "to-out/inner"] {
            assert_eq!(tree.check(host), Ok(()), "{host}");
        }
    }

    #[test]
    fn should_refuse_a_folder_when_a_link_of_the_user_leads_to_one_in_a_writable_folder() {
        let tree = Tree::new(&[]);
        tree.link("out/inner", "elsewhere")
            .link("mine", "out/inner")
            .link("to-out", "out");

        for host in ["mine", "to-out/inner"] {
            assert_eq!(tree.check(host), REPLACEABLE, "{host}");
        }
    }

    #[test]
    fn should_find_the_link_when_the_writable_folder_is_itself_given_by_a_link() {
        let tree = Tree::new(&[]);
        tree.link("out/inner", "elsewhere").link("to-out", "out");

        assert_eq!(
            host_mapping(&tree.at("out/inner"), "/x").validate_links(&[tree.at("to-out")]),
            REPLACEABLE
        );
    }

    #[test]
    fn should_refuse_a_folder_when_the_link_is_dangling() {
        let tree = Tree::new(&["gone"]);
        tree.link("out/inner", "gone");
        std::fs::remove_dir(tree.at("gone")).unwrap();

        assert_eq!(tree.check("out/inner"), REPLACEABLE);
    }

    /// What `..` steps back from is where the link leads, on every system but Windows.
    #[cfg(unix)]
    #[test]
    fn should_refuse_a_folder_when_dot_dot_steps_back_from_a_link_in_a_writable_folder() {
        let tree = Tree::new(&["elsewhere/deep", "out/plain"]);
        tree.link("out/inner", "elsewhere/deep");

        assert_eq!(tree.check("out/inner/.."), REPLACEABLE);
        assert_eq!(tree.check("out/plain/../../elsewhere"), Ok(()));
    }

    /// A plugin can only make relative links, and a target may lead through links itself.
    #[cfg(unix)]
    #[test]
    fn should_follow_relative_targets_and_stop_at_a_loop() {
        let tree = Tree::new(&["a/b"]);
        std::os::unix::fs::symlink("../elsewhere", tree.at("out/inner")).unwrap();
        std::os::unix::fs::symlink("../../out/inner", tree.at("a/b/mine")).unwrap();
        std::os::unix::fs::symlink("../elsewhere", tree.at("a/fine")).unwrap();
        std::os::unix::fs::symlink("loop", tree.at("loop")).unwrap();

        assert_eq!(tree.check("out/inner"), REPLACEABLE);
        assert_eq!(tree.check("a/b/mine"), REPLACEABLE);
        assert_eq!(tree.check("a/fine"), Ok(()));
        assert_eq!(tree.check("loop"), REPLACEABLE);
    }

    #[cfg(windows)]
    #[test]
    fn should_find_the_link_when_the_folders_are_written_in_another_case() {
        let tree = Tree::new(&[]);
        tree.link("out/inner", "elsewhere");

        assert_eq!(tree.check("OUT/Inner"), REPLACEABLE);
        assert_eq!(tree.check("OUT/x/../INNER"), REPLACEABLE);
    }

    #[test]
    fn should_leave_out_a_linked_folder_when_this_or_another_plugin_may_write_where_it_lies() {
        let tree = Tree::new(&["out/plain"]);
        tree.link("out/inner", "elsewhere");
        let to_read = |host| AllowedPath {
            read_only: true,
            ..host_mapping(&tree.at(host), &format!("/{host}"))
        };
        let writable = host_mapping(&tree.at("out"), "/out");
        let (linked, plain) = (to_read("out/inner"), to_read("out/plain"));
        let refused = [(&linked, AllowedPathRejection::HostLinkReplaceable)];

        let own = [linked.clone(), plain.clone(), writable.clone()];
        assert_eq!(
            partition_mountable(&own, &[], &[]),
            (vec![&plain, &writable], refused.to_vec())
        );
        let own = [linked.clone(), plain.clone()];
        assert_eq!(
            partition_mountable(&own, &[], &[tree.at("out")]),
            (vec![&plain], refused.to_vec())
        );
        // A folder that may only be read, or is not mounted at all, says nothing about the link.
        assert_eq!(
            writable_folders([&to_read("out"), &writable], &[tree.at("out/launcher")]),
            Vec::<PathBuf>::new()
        );
        assert_eq!(
            partition_mountable(&own, &[], &[]),
            (vec![&linked, &plain], vec![])
        );
    }

    /// Names and lengths that the short form of a Windows path cannot carry.
    #[cfg(windows)]
    #[test]
    fn should_find_the_link_when_the_path_only_works_in_the_long_form() {
        let tree = Tree::new(&[]);
        let long = ["a".repeat(100), "b".repeat(100), "c".repeat(100)].join(r"\");
        for dir in ["aux.d", &long, "x "] {
            let dir = as_opened(&tree.at("out")).join(dir);
            std::fs::create_dir_all(&dir).unwrap();
            // Made where any tool can make one, then moved.
            tree.link("link", "elsewhere");
            std::fs::rename(tree.at("link"), dir.join("inner")).unwrap();
        }

        for host in [
            r"out\aux.d\inner".to_owned(),
            format!(r"out\{long}\inner"),
            r"out\x \inner".to_owned(),
        ] {
            assert_eq!(tree.check(&host), REPLACEABLE, "{host}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn should_refuse_a_core_folder_when_the_path_only_works_in_the_long_form() {
        let tree = Tree::new(&[]);
        let core = as_opened(&tree.at("out"));
        std::fs::create_dir_all(core.join("aux.d")).unwrap();

        assert_eq!(
            host_mapping(&tree.at(r"out\aux.d"), "/x").validate_against(&[tree.at("out")]),
            Err(AllowedPathRejection::HostOverlapsCore)
        );
    }

    /// A folder that is not there stands for a volume the system cannot resolve paths on.
    #[cfg(windows)]
    #[test]
    fn should_compare_paths_in_one_form_when_they_cannot_be_resolved() {
        let tree = Tree::new(&[]);
        let missing = tree.at("missing");

        assert!(lies_in(&as_opened(&missing.join("sub")), &missing));
        assert_eq!(
            comparable(Path::new(r"\\?\C:\no\such")),
            comparable(Path::new(r"C:\no\x\..\such"))
        );
    }

    #[test]
    fn should_tell_a_remembered_folder_leads_out_of_bounds_when_it_became_such_a_link() {
        let tree = Tree::new(&[]);
        let real = dunce::canonicalize(tree.at("out")).unwrap();
        let root = real.ancestors().last().unwrap();
        for (link, target) in [
            ("to_root", root),
            ("to_core", &tree.at("elsewhere")),
            ("moved", &real),
        ] {
            link_dir(target, &real.join(link));
        }
        let core = [tree.at("elsewhere").join("launcher")];
        let leads_out = |name: &str| leads_out_of_bounds(&real.join(name), &core);

        assert!(leads_out("to_root"));
        assert!(leads_out("to_core"));
        assert!(!leads_out("moved"), "the user moved it, or it stayed");
        assert!(!leads_out("missing"));
        assert!(!leads_out_of_bounds(&real, &core));
    }

    /// The target of a link loses its `..` by the names as well.
    #[cfg(windows)]
    #[test]
    fn should_open_paths_as_windows_does_when_they_are_put_in_the_long_form() {
        for (path, opened) in [
            (r"C:\a\..\b\.\c", r"\\?\C:\b\c"),
            (r"C:\a/b", r"\\?\C:\a\b"),
            (r"C:\", r"\\?\C:\"),
            (r"\\server\share\a\..\b", r"\\?\UNC\server\share\b"),
            (r"\\?\C:\a\b", r"\\?\C:\a\b"),
        ] {
            assert_eq!(as_opened(Path::new(path)), Path::new(opened), "{path}");
        }
        let at = Path::new(r"\\?\C:\a\b");
        for (target, opened) in [
            (r"j\..\..\out\inner", r"\\?\C:\a\out\inner"),
            (r"\out", r"\\?\C:\out"),
            (r"D:\out", r"\\?\D:\out"),
        ] {
            assert_eq!(as_opened(&at.join(target)), Path::new(opened), "{target}");
        }
    }

    #[test]
    fn should_mount_the_same_when_the_order_or_repeats_of_entries_differ() {
        let packs = mapping("/packs");
        let other = AllowedPath {
            host: absolute("other"),
            ..mapping("/other")
        };

        assert_eq!(
            FolderMounts::of(&[packs.clone(), other.clone()]),
            FolderMounts::of(&[other.clone(), packs.clone(), packs.clone()])
        );
        assert_ne!(
            FolderMounts::of(std::slice::from_ref(&packs)),
            FolderMounts::of(&[packs, other])
        );
    }

    #[test]
    fn should_tell_mounts_apart_when_access_or_the_entry_extism_keeps_differs() {
        let read_only = mapping("/packs");
        let writable = AllowedPath {
            read_only: false,
            ..read_only.clone()
        };
        let moved = mapping("/moved");

        assert_ne!(
            FolderMounts::of(std::slice::from_ref(&read_only)),
            FolderMounts::of(std::slice::from_ref(&writable))
        );
        // One host folder with one access is one mount: the later entry is the one mounted.
        assert_eq!(
            FolderMounts::of(&[read_only.clone(), moved.clone()]),
            FolderMounts::of(std::slice::from_ref(&moved))
        );
        assert_ne!(
            FolderMounts::of(&[read_only.clone(), moved]),
            FolderMounts::of(&[mapping("/moved"), read_only])
        );
    }

    #[test]
    fn should_expose_only_files_when_they_are_under_a_mount_of_their_own_name() {
        let folder = AllowedPath::read_only_folder(Path::new(r"D:\packs")).unwrap();

        assert!(folder.exposes(&PathBuf::from(r"D:\packs\simple\pack.toml")));
        assert!(folder.exposes(&PathBuf::from(r"d:/packs/pack.toml")));
        assert!(!folder.exposes(&PathBuf::from(r"D:\packsx\pack.toml")));
        assert!(!folder.exposes(&PathBuf::from(r"E:\packs\pack.toml")));

        let renamed = AllowedPath {
            plugin: "/packs".into(),
            ..folder
        };
        assert!(
            !renamed.exposes(&PathBuf::from(r"D:\packs\pack.toml")),
            "the plugin is handed `/mnt/d/packs/pack.toml`, which this mount does not answer"
        );
    }

    #[test]
    fn should_expose_a_file_through_mounts_when_one_of_them_exposes_it() {
        let packs = AllowedPath::read_only_folder(Path::new(r"D:\packs")).unwrap();
        let other = AllowedPath::read_only_folder(Path::new(r"D:\other")).unwrap();
        let file = PathBuf::from(r"D:\packs\simple\pack.toml");

        assert!(FolderMounts::of(&[other.clone(), packs]).exposes(&file));
        assert!(!FolderMounts::of(&[other]).exposes(&file));
        assert!(!FolderMounts::default().exposes(&file));
    }
}
