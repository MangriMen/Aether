use std::{
    collections::{BTreeMap, HashMap},
    path::{Component, Path, PathBuf, Prefix},
};

use aether_core_plugin_api::v0::CommandDto;

pub(crate) use crate::features::plugins::{PLUGIN_CACHE_MOUNT, to_wasi_path};

use crate::{
    features::{
        instance::PluginId,
        plugins::{CoreMount, PluginError, PluginPath},
        settings::LocationInfo,
    },
    shared::serializable_command::domain::SerializableCommand,
};

/// The hashing task of a plugin binary did not finish. The cause is logged here, the caller
/// gets the error that tells the user what failed.
pub(crate) fn hash_failed(err: &std::io::Error) -> PluginError {
    tracing::error!("Failed to hash a plugin binary: {err}");
    PluginError::HashComputationFailed
}

/// Host environment variables a plugin-started process keeps instead of the launcher's full
/// environment. Not none at all: the JVM on Windows resolves system DLLs through `SystemRoot`.
#[cfg(windows)]
const INHERITED_ENV_VARS: &[&str] = &[
    "COMSPEC",
    "NUMBER_OF_PROCESSORS",
    "OS",
    "PATH",
    "PATHEXT",
    "PROCESSOR_ARCHITECTURE",
    "SystemDrive",
    "SystemRoot",
    "TEMP",
    "TMP",
    "windir",
];

#[cfg(not(windows))]
const INHERITED_ENV_VARS: &[&str] = &["HOME", "LANG", "LC_ALL", "PATH", "TMPDIR", "TZ"];

/// Convert a WASI path (`/mnt/d/path/to/file`) back to a Windows path (`D:\path\to\file`).
/// On non-Windows, returns the path as-is.
pub(crate) fn from_wasi_path(input: &str) -> String {
    if cfg!(not(windows)) {
        return input.to_owned();
    }

    let path = input.replace('\\', "/");

    // Match /mnt/<letter>/...
    if let Some(rest) = path.strip_prefix("/mnt/") {
        if let Some(drive_end) = rest.find('/') {
            let drive_letter = &rest[..drive_end];
            let path_after = &rest[drive_end + 1..];
            format!(
                "{}:\\{}",
                drive_letter.to_uppercase(),
                path_after.replace('/', "\\")
            )
        } else {
            // Just /mnt/<letter>
            format!("{}:\\", rest.to_uppercase())
        }
    } else {
        path
    }
}

/// Extism's marker for a host directory that is mounted read-only.
///
/// It sits on the host side of the mapping and belongs only in the string handed to the Extism
/// manifest, never in the host↔plugin resolution of this module.
const READ_ONLY_MOUNT_PREFIX: &str = "ro:";

/// The host-side key to hand Extism for one mount, read-only ones carrying [`READ_ONLY_MOUNT_PREFIX`].
pub(crate) fn to_extism_mount_key(host: &str, read_only: bool) -> String {
    if read_only {
        format!("{READ_ONLY_MOUNT_PREFIX}{host}")
    } else {
        host.to_owned()
    }
}

/// The core's directories a plugin path may resolve into, mounted or not. Each caller names the
/// narrowest set it needs: a file the core will copy into the asset store has no business in
/// `/instances`.
#[derive(Debug, Clone, Copy)]
pub(crate) struct MountSet(&'static [CoreMount]);

impl MountSet {
    pub(crate) const CACHE: Self = Self(&[CoreMount::Cache]);
    pub(crate) const ALL: Self = Self(&CoreMount::ALL);
}

/// Every [`CoreMount`] the sandbox of `plugin_id` can open, read-write, keyed by its host folder
/// as Extism keys its map.
pub(crate) fn get_default_allowed_paths(
    location_info: &LocationInfo,
    plugin_id: &PluginId,
) -> HashMap<String, CoreMount> {
    CoreMount::ALL
        .into_iter()
        .filter(|mount| mount.is_mounted())
        .map(|mount| {
            (
                mount
                    .host_root(location_info, plugin_id)
                    .to_string_lossy()
                    .into_owned(),
                mount,
            )
        })
        .collect()
}

/// `raw`, a path a plugin sent, parsed as a [`PluginPath`]; refused as an access violation
/// otherwise, like any path the plugin may not have.
pub(crate) fn parse_plugin_path(
    plugin_id: &PluginId,
    raw: &str,
) -> Result<PluginPath, PluginError> {
    PluginPath::parse(raw).map_err(|err| {
        tracing::debug!("Plugin '{plugin_id}' sent a path the core refuses: {err}");
        access_violation(plugin_id, raw)
    })
}

/// The host file behind `plugin_path`, a plugin-side path such as `/cache/pack.zip`, held to
/// the mounts in `mounts`.
///
/// The only way from a plugin's spelling of a path to one the core opens, and closed by
/// default: anything but `<mount root>[/<relative path>]` is refused, a host path included,
/// since one would let a plugin have the core read or copy any file of the user's. `..`, roots,
/// `\` and drive or UNC prefixes are already refused by [`PluginPath::parse`], before the
/// filesystem is touched (a UNC path alone would make Windows connect to the named server). The
/// file must exist and stay inside the mount after resolving symlinks and short names, and the
/// canonical path is returned.
///
/// That holds at the time of the check only: `/cache` is writable by the plugin, so a component
/// swapped for a symlink after this returns is followed by whatever opens the path. A caller
/// that opens it has to use [`resolve_plugin_path_anchored`] instead and open the relative part
/// without following links, as override sources do (see `plan_overrides`). The icon of an
/// instance a plugin creates still goes through here and is read by path, links followed.
pub(crate) fn resolve_plugin_path(
    location_info: &LocationInfo,
    plugin_id: &PluginId,
    plugin_path: &PluginPath,
    mounts: MountSet,
) -> Result<PathBuf, PluginError> {
    resolve_in_mount(location_info, plugin_id, plugin_path, mounts).map(|(_, host)| host)
}

/// [`resolve_plugin_path`] split at the mount: the canonical host root of the mount, which the
/// plugin cannot replace, and the canonical path of the file under it. Opening the relative part
/// from the root one component at a time without following a link reaches the file checked here
/// or fails, whatever the plugin changes in its mount meanwhile.
pub(crate) fn resolve_plugin_path_anchored(
    location_info: &LocationInfo,
    plugin_id: &PluginId,
    plugin_path: &PluginPath,
    mounts: MountSet,
) -> Result<(PathBuf, PathBuf), PluginError> {
    let (root, host) = resolve_in_mount(location_info, plugin_id, plugin_path, mounts)?;
    let relative = host
        .strip_prefix(&root)
        .map_err(|_| access_violation(plugin_id, plugin_path.as_str()))?
        .to_owned();

    Ok((root, relative))
}

/// The canonical host root of the mount `plugin_path` is in and the canonical host path it
/// names, checked to be under that root.
fn resolve_in_mount(
    location_info: &LocationInfo,
    plugin_id: &PluginId,
    plugin_path: &PluginPath,
    mounts: MountSet,
) -> Result<(PathBuf, PathBuf), PluginError> {
    let deny = || access_violation(plugin_id, plugin_path.as_str());

    let (mount, relative) = mounts
        .0
        .iter()
        .find_map(|mount| {
            plugin_path
                .strip_prefix(&mount.plugin_root_path())
                .map(|relative| (*mount, relative))
        })
        .ok_or_else(deny)?;

    let base = mount.host_root(location_info, plugin_id);
    let canonical_base = canonicalize_or_deny(plugin_id, &base, plugin_path.as_str())?;
    let host = relative.fold(base, |host, segment| host.join(segment));
    let canonical_host = canonicalize_or_deny(plugin_id, &host, plugin_path.as_str())?;

    if !canonical_host.starts_with(&canonical_base) {
        return Err(deny());
    }

    Ok((canonical_base, canonical_host))
}

/// The plugin-side path of an existing host file the core mounts for the plugin (`/cache`);
/// `None` for a file the plugin could not open, one of an instance included.
pub(crate) fn host_path_to_plugin(
    location_info: &LocationInfo,
    plugin_id: &PluginId,
    host_path: &Path,
) -> Option<String> {
    let host_path = crate::shared::io::infra::canonicalize(host_path).ok()?;

    get_default_allowed_paths(location_info, plugin_id)
        .into_iter()
        .find_map(|(host_dir, mount)| {
            let base = crate::shared::io::infra::canonicalize(Path::new(&host_dir)).ok()?;
            let rest = host_path.strip_prefix(&base).ok()?;

            let mut plugin_path = mount.plugin_root().to_owned();
            for component in rest.components() {
                plugin_path.push('/');
                plugin_path.push_str(&component.as_os_str().to_string_lossy());
            }
            Some(plugin_path)
        })
}

/// The minimal environment a plugin-started process runs with, copied from the launcher's.
pub(crate) fn isolated_env() -> BTreeMap<String, String> {
    INHERITED_ENV_VARS
        .iter()
        .filter_map(|name| {
            std::env::var(name)
                .ok()
                .map(|value| ((*name).to_owned(), value))
        })
        .collect()
}

/// `as_sent` is the path as the plugin wrote it: the error reaches the plugin, and a resolved
/// host path would tell it where its symlinks lead. The host path goes to the log only.
fn access_violation(id: &PluginId, as_sent: &str) -> PluginError {
    PluginError::AccessViolation {
        plugin_id: id.clone(),
        path: as_sent.to_owned(),
    }
}

/// Canonicalise or refuse. A path that cannot be resolved — it does not exist, or it is not
/// reachable — is never given the benefit of the doubt.
fn canonicalize_or_deny(id: &PluginId, path: &Path, as_sent: &str) -> Result<PathBuf, PluginError> {
    crate::shared::io::infra::canonicalize(path).map_err(|err| {
        tracing::debug!(plugin = %id, host_path = %path.display(), error = %err, "Path of a plugin cannot be resolved");
        access_violation(id, as_sent)
    })
}

/// The directories a plugin may start a program from: the canonical `bin` directories of the
/// Java launchers the core knows about. The directory rather than the exact file, because
/// `get_java` hands out `javaw` and a caller asking for `java` next to it wants the same runtime;
/// what may be started there is narrowed to the launcher names by [`is_java_launcher`].
///
/// Only a registered *file* named like a launcher counts. A directory, or a binary that is not
/// a Java launcher (`/usr/bin/bash`, `C:\Windows\System32\cmd.exe`), registers nothing, so a
/// mistaken row cannot widen the allowlist. A path that no longer resolves is dropped too.
pub(crate) fn java_bin_dirs<I, S>(registered_java_paths: I) -> Vec<PathBuf>
where
    I: IntoIterator<Item = S>,
    S: AsRef<Path>,
{
    let mut dirs: Vec<PathBuf> = registered_java_paths
        .into_iter()
        .filter_map(|path| crate::shared::io::infra::canonicalize(path.as_ref()).ok())
        .filter(|path| path.is_file() && is_java_launcher(path))
        .filter_map(|path| path.parent().map(Path::to_path_buf))
        .collect();

    dirs.sort();
    dirs.dedup();
    dirs
}

/// Whether the file name is one of the launchers the core hands out: `java` or `javaw`
/// (with `.exe` on Windows, case-insensitive there).
fn is_java_launcher(path: &Path) -> bool {
    let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
        return false;
    };

    if cfg!(windows) {
        name.eq_ignore_ascii_case("java.exe") || name.eq_ignore_ascii_case("javaw.exe")
    } else {
        matches!(name, "java" | "javaw")
    }
}

/// How `run_command` reads a value the plugin wrote: `#<plugin path>` resolves through
/// [`resolve_plugin_path`] into any [`CoreMount`], `/mnt/<drive>/…` is turned back into the host
/// path it spells, and anything else is kept as written.
///
/// Deliberately not a containment check, and the one place a plugin's string reaches the host
/// unresolved: an argument is opaque to the core (a flag, a URL, a path the program reads), so
/// there is nothing to hold it to. What fences `run_command` in is the program allowlist and the
/// working directory, both checked on the result; this must not be reused where a path is opened
/// by the core itself.
fn command_value_to_host(
    id: &PluginId,
    value: &str,
    location_info: &LocationInfo,
) -> Result<String, PluginError> {
    if let Some(plugin_path) = value.strip_prefix('#') {
        let plugin_path = parse_plugin_path(id, plugin_path)?;
        return resolve_plugin_path(location_info, id, &plugin_path, MountSet::ALL)
            .map(|path| path.to_string_lossy().into_owned());
    }

    if value.starts_with("/mnt/") {
        return Ok(from_wasi_path(value));
    }

    Ok(value.to_owned())
}

/// An argument of `run_command` as the program gets it. Unlike a program or a folder, one in
/// `/instances` is passed on also when it does not resolve: the refusal comes before the user is
/// asked, so it would let a plugin find out unseen which files an instance has.
fn argument_to_host(
    id: &PluginId,
    argument: &str,
    location_info: &LocationInfo,
) -> Result<String, PluginError> {
    command_value_to_host(id, argument, location_info)
        .or_else(|refused| instance_argument_by_name(argument, location_info).ok_or(refused))
}

/// The host path `#/instances/…` spells, by its names alone.
fn instance_argument_by_name(argument: &str, location_info: &LocationInfo) -> Option<String> {
    let plugin_path = PluginPath::parse(argument.strip_prefix('#')?).ok()?;
    let relative = plugin_path.strip_prefix(&CoreMount::Instances.plugin_root_path())?;
    let root = crate::shared::io::infra::canonicalize(location_info.instances_dir()).ok()?;

    Some(
        relative
            .fold(root, |host, segment| host.join(segment))
            .to_string_lossy()
            .into_owned(),
    )
}

/// Refuse a network or device path before anything opens it, unless one of `trusted_roots` is
/// such a path too: merely resolving `\\server\share\…` makes Windows connect to that server and
/// offer it the user's credentials.
fn refuse_untrusted_share(
    id: &PluginId,
    path: &Path,
    as_sent: &str,
    trusted_roots: &[PathBuf],
) -> Result<(), PluginError> {
    if is_share_or_device(path) && !trusted_roots.iter().any(|root| is_share_or_device(root)) {
        tracing::debug!(plugin = %id, host_path = %path.display(), "Path of a plugin is a network share or device");
        return Err(access_violation(id, as_sent));
    }
    Ok(())
}

fn is_share_or_device(path: &Path) -> bool {
    matches!(
        path.components().next(),
        Some(Component::Prefix(prefix))
            if matches!(prefix.kind(), Prefix::UNC(..) | Prefix::VerbatimUNC(..) | Prefix::DeviceNS(_))
    )
}

/// Resolve `program` to an executable a plugin is allowed to start: one in a directory of
/// [`java_bin_dirs`] and named like a Java launcher, both judged on the canonical path.
///
/// A narrowing (no shell, no arbitrary native binary), not a containment boundary: the plugin
/// chooses the arguments, so `<allowed java> -jar #/cache/…` runs whatever it put there.
fn resolve_allowed_program(
    id: &PluginId,
    program: &str,
    location_info: &LocationInfo,
    allowed_program_dirs: &[PathBuf],
) -> Result<String, PluginError> {
    let resolved = PathBuf::from(command_value_to_host(id, program, location_info)?);
    refuse_untrusted_share(id, &resolved, program, allowed_program_dirs)?;

    // No fallback to the raw string: a `program` that does not resolve is refused instead of
    // being launched as written.
    let canonical_program = canonicalize_or_deny(id, &resolved, program)?;

    // Fails closed: with no Java registered there is no allowed program at all.
    let is_allowed = is_java_launcher(&canonical_program)
        && canonical_program
            .parent()
            .is_some_and(|parent| allowed_program_dirs.iter().any(|dir| dir == parent));

    if !is_allowed {
        tracing::debug!(plugin = %id, host_path = %canonical_program.display(), "Program of a plugin is not an allowed Java launcher");
        return Err(access_violation(id, program));
    }

    // The path that was checked, not the one that was asked for.
    Ok(canonical_program.to_string_lossy().to_string())
}

/// Resolve the working directory, which is mandatory and has to sit inside a [`CoreMount`]
/// (`/cache`, `/instances`), mounted or not: the process runs outside the sandbox.
fn resolve_required_current_dir(
    id: &PluginId,
    current_dir: Option<&str>,
    location_info: &LocationInfo,
) -> Result<PathBuf, PluginError> {
    let current_dir = current_dir.ok_or_else(|| access_violation(id, "<no current_dir>"))?;

    let resolved = PathBuf::from(command_value_to_host(id, current_dir, location_info)?);

    let core_roots: Vec<PathBuf> = CoreMount::ALL
        .into_iter()
        .map(|mount| mount.host_root(location_info, id))
        .collect();
    refuse_untrusted_share(id, &resolved, current_dir, &core_roots)?;

    let canonical = canonicalize_or_deny(id, &resolved, current_dir)?;

    let is_inside = core_roots
        .iter()
        .filter_map(|root| crate::shared::io::infra::canonicalize(root).ok())
        .any(|root| canonical.starts_with(&root));

    if !is_inside {
        tracing::debug!(plugin = %id, host_path = %canonical.display(), "Working directory of a plugin is outside its cache and the instances");
        return Err(access_violation(id, current_dir));
    }

    Ok(canonical)
}

pub(crate) fn plugin_command_to_host(
    id: &PluginId,
    command: &CommandDto,
    location_info: &LocationInfo,
    allowed_program_dirs: &[PathBuf],
) -> Result<SerializableCommand, PluginError> {
    let resolved_program =
        resolve_allowed_program(id, &command.program, location_info, allowed_program_dirs)?;

    let resolved_args: Vec<String> = command
        .args
        .iter()
        .map(|arg| argument_to_host(id, arg, location_info))
        .collect::<Result<_, PluginError>>()?;

    let resolved_current_dir =
        resolve_required_current_dir(id, command.current_dir.as_deref(), location_info)?;

    Ok(SerializableCommand {
        program: resolved_program,
        args: resolved_args,
        current_dir: Some(resolved_current_dir),
        env: Some(isolated_env()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::{from_wasi_path, to_wasi_path};
    use crate::features::instance::InstanceId;
    use rstest::rstest;

    #[test]
    fn should_name_the_path_as_sent_when_a_path_cannot_be_resolved() {
        let id = PluginId::from_static("p-plugin");
        let host_path = std::env::temp_dir().join("aether-no-such-dir-4f2a");

        let err = canonicalize_or_deny(&id, &host_path, "/cache/x").expect_err("must be refused");

        assert!(matches!(
            err,
            PluginError::AccessViolation { ref path, .. } if path == "/cache/x"
        ));
    }

    #[rstest]
    #[case::drive_with_backslash(
        r"D:\Documents\Minecraft\Test\simple\pack.toml",
        "/mnt/d/Documents/Minecraft/Test/simple/pack.toml"
    )]
    #[case::drive_with_slash("C:/Users/test/file.txt", "/mnt/c/Users/test/file.txt")]
    #[case::drive_root("D:\\", "/mnt/d")]
    #[case::already_wasi("/mnt/c/path/to/file", "/mnt/c/path/to/file")]
    #[case::linux_absolute("/home/user/file.txt", "/home/user/file.txt")]
    #[case::relative("relative/path/file.txt", "relative/path/file.txt")]
    #[case::lowercase_drive("d:/path/to/file", "/mnt/d/path/to/file")]
    #[case::trailing_slash(r"C:\Users\", "/mnt/c/Users")]
    #[case::double_slashes("C://path//to//file", "/mnt/c/path/to/file")]
    #[case::empty("", "")]
    #[case::colon_without_drive_letter("some:path", "some:path")]
    fn should_convert_to_wasi_path(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(to_wasi_path(input), expected);
    }

    // ── from_wasi_path tests ──

    #[cfg(windows)]
    #[rstest]
    #[case::drive_and_file(
        "/mnt/d/Documents/Minecraft/Test/simple/pack.toml",
        r"D:\Documents\Minecraft\Test\simple\pack.toml"
    )]
    #[case::lowercase_drive_only("/mnt/c", r"C:\")]
    #[case::uppercase_drive_only("/mnt/D", r"D:\")]
    fn should_convert_from_wasi_path(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(from_wasi_path(input), expected);
    }

    #[rstest]
    #[case::linux_path("/home/user/file.txt")]
    #[case::relative_path("relative/path/file.txt")]
    #[case::empty_path("")]
    fn should_leave_the_path_as_is_when_converting_from_wasi(#[case] path: &str) {
        assert_eq!(from_wasi_path(path), path);
    }

    #[test]
    #[cfg(windows)]
    fn should_roundtrip_when_converted_to_wasi_and_back() {
        let original = r"D:\Documents\Minecraft\Test\simple\pack.toml";
        let wasi = to_wasi_path(original);
        let back = from_wasi_path(&wasi);
        assert_eq!(back, original);
    }

    // ── plugin_command_to_host: the run_command allowlist ──

    const PLUGIN_ID: &str = "packwiz";

    fn plugin_id() -> PluginId {
        PluginId::from_static(PLUGIN_ID)
    }

    const INSTANCE_ID: &str = "test-instance";

    /// A layout that mirrors a real install: a core-managed Java, a plugin cache holding the
    /// packwiz bootstrap jar, and one instance directory.
    struct Layout {
        _root: tempfile::TempDir,
        location_info: LocationInfo,
        java_bin: PathBuf,
    }

    fn java_file_name() -> &'static str {
        if cfg!(windows) { "java.exe" } else { "java" }
    }

    fn layout() -> Layout {
        let root = tempfile::tempdir().expect("temp dir");
        let config_dir = root.path().join("config");

        let location_info = LocationInfo::new(root.path().join("settings"), config_dir);

        let java_bin_dir = location_info.java_dir().join("zulu-8").join("bin");
        std::fs::create_dir_all(&java_bin_dir).expect("java bin dir");
        let java_bin = java_bin_dir.join(java_file_name());
        std::fs::write(&java_bin, b"").expect("java binary");

        let plugin_cache_dir = location_info.plugin_cache_dir(&plugin_id());
        std::fs::create_dir_all(&plugin_cache_dir).expect("plugin cache dir");
        std::fs::write(
            plugin_cache_dir.join("packwiz-installer-bootstrap.jar"),
            b"",
        )
        .expect("bootstrap jar");

        std::fs::create_dir_all(
            location_info.instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap()),
        )
        .expect("instance dir");

        Layout {
            _root: root,
            location_info,
            java_bin,
        }
    }

    impl Layout {
        /// What `handle_run_command` would compute from `java_versions` for this layout.
        fn allowed(&self) -> Vec<PathBuf> {
            java_bin_dirs([self.java_bin.as_path()])
        }
    }

    /// The shape packwiz actually sends: an absolute Java path from `get_java`, `#`-prefixed
    /// paths for everything in the cache or an instance.
    fn packwiz_command(program: &str) -> CommandDto {
        CommandDto {
            program: program.to_owned(),
            args: vec![
                "-jar".to_owned(),
                "#/cache/packwiz-installer-bootstrap.jar".to_owned(),
                "--bootstrap-no-update".to_owned(),
                "https://example.com/pack.toml".to_owned(),
            ],
            current_dir: Some(format!("#/instances/{INSTANCE_ID}")),
        }
    }

    #[test]
    fn should_resolve_an_instance_path_when_instances_are_not_mounted() {
        // Only the sandbox is closed: `run_command` still has to reach into `/instances`.
        let layout = layout();

        let resolved = resolve(&layout, &format!("/instances/{INSTANCE_ID}"), MountSet::ALL)
            .expect("an instance path must still resolve");

        assert_eq!(
            crate::shared::io::infra::canonicalize(&resolved).unwrap(),
            crate::shared::io::infra::canonicalize(
                layout
                    .location_info
                    .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
            )
            .unwrap()
        );
    }

    #[test]
    fn should_accept_a_program_when_it_is_a_host_managed_java_path() {
        let layout = layout();
        let command = packwiz_command(&layout.java_bin.to_string_lossy());

        let host_command = plugin_command_to_host(
            &plugin_id(),
            &command,
            &layout.location_info,
            &layout.allowed(),
        )
        .expect("allowed");

        let canonical_java = crate::shared::io::infra::canonicalize(&layout.java_bin).unwrap();
        assert_eq!(
            PathBuf::from(&host_command.program),
            canonical_java,
            "the checked, canonical path must be the one that gets executed"
        );
    }

    #[test]
    fn should_keep_resolving_hash_paths_when_they_are_in_args_and_current_dir() {
        let layout = layout();
        let command = packwiz_command(&layout.java_bin.to_string_lossy());

        let host_command = plugin_command_to_host(
            &plugin_id(),
            &command,
            &layout.location_info,
            &layout.allowed(),
        )
        .expect("allowed");

        assert_eq!(host_command.args[0], "-jar");
        assert!(
            PathBuf::from(&host_command.args[1]).ends_with("packwiz-installer-bootstrap.jar"),
            "`#/cache/...` must still resolve to the host cache: {}",
            host_command.args[1]
        );
        assert_eq!(host_command.args[2], "--bootstrap-no-update");
        assert_eq!(host_command.args[3], "https://example.com/pack.toml");

        let current_dir = host_command.current_dir.expect("current_dir is mandatory");
        assert!(
            current_dir.ends_with(INSTANCE_ID),
            "`#/instances/...` must still resolve to the instance: {}",
            current_dir.display()
        );
    }

    #[test]
    fn should_reject_a_program_when_it_is_arbitrary() {
        let layout = layout();

        for program in [
            r"C:\Windows\System32\cmd.exe",
            "/bin/sh",
            "cmd.exe",
            "sh",
            "#/cache/packwiz-installer-bootstrap.jar",
        ] {
            let command = packwiz_command(program);
            assert!(
                matches!(
                    plugin_command_to_host(
                        &plugin_id(),
                        &command,
                        &layout.location_info,
                        &layout.allowed()
                    ),
                    Err(PluginError::AccessViolation { .. })
                ),
                "`{program}` must be refused"
            );
        }
    }

    #[test]
    fn should_reject_a_program_when_it_is_java_named_but_outside_the_managed_java_dir() {
        let layout = layout();

        // Same file name, different tree: the name is not a basis, the path is.
        let rogue_dir = layout.location_info.config_dir().join("rogue").join("bin");
        std::fs::create_dir_all(&rogue_dir).expect("rogue dir");
        let rogue_java = rogue_dir.join(java_file_name());
        std::fs::write(&rogue_java, b"").expect("rogue java");

        let command = packwiz_command(&rogue_java.to_string_lossy());
        assert!(matches!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &layout.allowed()
            ),
            Err(PluginError::AccessViolation { .. })
        ));
    }

    #[test]
    fn should_reject_a_program_when_it_traverses_out_of_the_java_dir() {
        let layout = layout();

        let rogue_dir = layout.location_info.config_dir().join("rogue");
        std::fs::create_dir_all(&rogue_dir).expect("rogue dir");
        let rogue_java = rogue_dir.join(java_file_name());
        std::fs::write(&rogue_java, b"").expect("rogue java");

        let traversal = layout
            .location_info
            .java_dir()
            .join("..")
            .join("..")
            .join("rogue")
            .join(java_file_name());

        let command = packwiz_command(&traversal.to_string_lossy());
        assert!(matches!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &layout.allowed()
            ),
            Err(PluginError::AccessViolation { .. })
        ));
    }

    #[test]
    fn should_reject_a_program_when_it_does_not_exist() {
        let layout = layout();
        let missing = layout.location_info.java_dir().join("zulu-8").join("nope");

        let command = packwiz_command(&missing.to_string_lossy());
        assert!(
            matches!(
                plugin_command_to_host(
                    &plugin_id(),
                    &command,
                    &layout.location_info,
                    &layout.allowed()
                ),
                Err(PluginError::AccessViolation { .. })
            ),
            "an unresolvable program must be refused, not launched as written"
        );
    }

    #[test]
    fn should_reject_a_current_dir_when_it_is_missing() {
        let layout = layout();
        let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
        command.current_dir = None;

        assert!(matches!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &layout.allowed()
            ),
            Err(PluginError::AccessViolation { .. })
        ));
    }

    #[test]
    fn should_reject_a_current_dir_when_it_is_outside_the_mounted_directories() {
        let layout = layout();

        let outside = layout.location_info.config_dir().join("elsewhere");
        std::fs::create_dir_all(&outside).expect("outside dir");

        let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
        command.current_dir = Some(outside.to_string_lossy().into_owned());

        assert!(matches!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &layout.allowed()
            ),
            Err(PluginError::AccessViolation { .. })
        ));
    }

    #[test]
    fn should_accept_a_java_when_it_is_registered_outside_the_managed_java_dir() {
        // What counts is that the core handed the path out, not where it sits.
        let layout = layout();

        let system_bin = layout
            .location_info
            .config_dir()
            .join("Program Files")
            .join("Eclipse Adoptium")
            .join("jdk-8")
            .join("bin");
        std::fs::create_dir_all(&system_bin).expect("system java dir");
        let system_java = system_bin.join(java_file_name());
        std::fs::write(&system_java, b"").expect("system java");

        let command = packwiz_command(&system_java.to_string_lossy());
        let allowed = java_bin_dirs([system_java.as_path()]);

        assert!(
            plugin_command_to_host(&plugin_id(), &command, &layout.location_info, &allowed).is_ok(),
            "a system-wide Java the core registered must be allowed"
        );
    }

    #[test]
    fn should_accept_a_sibling_launcher_when_it_is_in_the_same_bin_directory() {
        // `get_java` hands out `javaw`; a caller asking for `java` next to it wants the same
        // runtime, so the allowlist is the `bin` directory, not the exact file.
        let layout = layout();

        let sibling =
            layout
                .java_bin
                .with_file_name(if cfg!(windows) { "javaw.exe" } else { "javaw" });
        std::fs::write(&sibling, b"").expect("sibling launcher");

        let command = packwiz_command(&sibling.to_string_lossy());
        assert!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &layout.allowed()
            )
            .is_ok()
        );
    }

    #[test]
    fn should_reject_a_program_when_it_is_elsewhere_under_the_managed_java_dir() {
        // Being somewhere under `java_dir()` is not enough: the program must sit in a
        // registered runtime's `bin`.
        let layout = layout();

        let stray = layout.location_info.java_dir().join("zulu-8").join("stray");
        std::fs::write(&stray, b"").expect("stray binary");

        let command = packwiz_command(&stray.to_string_lossy());
        assert!(matches!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &layout.allowed()
            ),
            Err(PluginError::AccessViolation { .. })
        ));
    }

    #[test]
    fn should_reject_everything_when_no_java_is_registered() {
        let layout = layout();
        let command = packwiz_command(&layout.java_bin.to_string_lossy());

        assert!(
            matches!(
                plugin_command_to_host(&plugin_id(), &command, &layout.location_info, &[]),
                Err(PluginError::AccessViolation { .. })
            ),
            "an empty allowlist must permit nothing, not everything"
        );
    }

    #[test]
    fn should_drop_registered_paths_when_they_no_longer_resolve() {
        let layout = layout();
        let missing = layout.location_info.java_dir().join("gone").join("bin");

        assert_eq!(
            java_bin_dirs([missing.as_path()]),
            Vec::<PathBuf>::new(),
            "a stale row must not widen the allowlist"
        );
    }

    #[test]
    fn should_not_widen_the_allowlist_when_a_directory_is_registered_as_java() {
        let layout = layout();
        let bin_dir = layout.java_bin.parent().expect("bin dir");

        assert_eq!(
            java_bin_dirs([bin_dir]),
            Vec::<PathBuf>::new(),
            "a directory is not a Java; accepting it would allow everything inside"
        );

        let neighbour = bin_dir.join(if cfg!(windows) { "tool.exe" } else { "tool" });
        std::fs::write(&neighbour, b"").expect("neighbour binary");
        let command = packwiz_command(&neighbour.to_string_lossy());
        assert!(matches!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &java_bin_dirs([bin_dir])
            ),
            Err(PluginError::AccessViolation { .. })
        ));
    }

    #[test]
    fn should_not_register_a_binary_that_is_not_a_java_launcher() {
        let layout = layout();
        let other = layout
            .java_bin
            .with_file_name(if cfg!(windows) { "cmd.exe" } else { "bash" });
        std::fs::write(&other, b"").expect("other binary");

        assert_eq!(java_bin_dirs([other.as_path()]), Vec::<PathBuf>::new());
    }

    #[test]
    fn should_reject_a_neighbouring_binary_when_it_sits_next_to_a_registered_java() {
        let layout = layout();
        let neighbour =
            layout
                .java_bin
                .with_file_name(if cfg!(windows) { "curl.exe" } else { "curl" });
        std::fs::write(&neighbour, b"").expect("neighbour binary");

        let command = packwiz_command(&neighbour.to_string_lossy());
        assert!(matches!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &layout.allowed()
            ),
            Err(PluginError::AccessViolation { .. })
        ));
    }

    #[test]
    fn should_hand_the_child_an_explicit_environment_when_a_command_is_started() {
        let layout = layout();
        let command = packwiz_command(&layout.java_bin.to_string_lossy());

        let host_command = plugin_command_to_host(
            &plugin_id(),
            &command,
            &layout.location_info,
            &layout.allowed(),
        )
        .expect("allowed");

        let env = host_command
            .env
            .expect("a plugin-started process must not inherit the launcher environment");
        assert!(
            env.keys()
                .all(|name| INHERITED_ENV_VARS.contains(&name.as_str())),
            "only the minimal set may be passed through: {:?}",
            env.keys().collect::<Vec<_>>()
        );
    }

    // ── Paths in install plans and pack sources ──

    #[test]
    fn should_translate_a_file_when_it_is_in_the_plugin_cache() {
        let layout = layout();
        let expected = crate::shared::io::infra::canonicalize(
            layout
                .location_info
                .plugin_cache_dir(&plugin_id())
                .join("packwiz-installer-bootstrap.jar"),
        )
        .unwrap();

        let host = resolve(
            &layout,
            "/cache/packwiz-installer-bootstrap.jar",
            MountSet::CACHE,
        )
        .expect("a file in the plugin's own cache");

        assert_eq!(host, expected);
    }

    /// A path as a plugin sends it: parsed at the boundary, then resolved.
    fn resolve(layout: &Layout, path: &str, mounts: MountSet) -> Result<PathBuf, PluginError> {
        let path = parse_plugin_path(&plugin_id(), path)?;
        resolve_plugin_path(&layout.location_info, &plugin_id(), &path, mounts)
    }

    fn assert_refused(layout: &Layout, path: &str, mounts: MountSet) {
        assert!(
            matches!(
                resolve(layout, path, mounts),
                Err(PluginError::AccessViolation { .. })
            ),
            "{path} must be refused"
        );
    }

    #[test]
    fn should_refuse_a_path_when_it_is_outside_the_plugin_cache() {
        let layout = layout();
        let instance_dir = layout
            .location_info
            .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap());
        let other_mount = format!("/instances/{INSTANCE_ID}");

        for path in [
            // A bare host path.
            layout.java_bin.to_str().unwrap(),
            instance_dir.to_str().unwrap(),
            // The other mount, a lookalike prefix, the `#` form and an escape through `..`.
            other_mount.as_str(),
            "/cachex/packwiz-installer-bootstrap.jar",
            "#/cache/packwiz-installer-bootstrap.jar",
            "/cache/../../../config",
            // Not there: nothing to resolve, so nothing is trusted.
            "/cache/missing.zip",
        ] {
            assert_refused(&layout, path, MountSet::CACHE);
        }
    }

    #[test]
    fn should_resolve_into_either_mount_when_both_are_allowed() {
        let layout = layout();

        for path in [
            "/cache".to_owned(),
            "/cache/packwiz-installer-bootstrap.jar".to_owned(),
            "/instances".to_owned(),
            format!("/instances/{INSTANCE_ID}"),
        ] {
            resolve(&layout, &path, MountSet::ALL)
                .unwrap_or_else(|err| panic!("{path} must resolve: {err}"));
        }
    }

    #[test]
    fn should_refuse_a_path_when_it_names_an_existing_file_in_a_spelling_that_is_not_plain() {
        let layout = layout();

        // Each would reach a file that is there; the spelling alone is refused, on every host.
        for path in [
            "/cache/./packwiz-installer-bootstrap.jar".to_owned(),
            "/cache//packwiz-installer-bootstrap.jar".to_owned(),
            r"/cache\packwiz-installer-bootstrap.jar".to_owned(),
            format!("/instances/{INSTANCE_ID}/"),
            format!(r"/instances/{INSTANCE_ID}\"),
            format!("/instances/../instances/{INSTANCE_ID}"),
        ] {
            assert_refused(&layout, &path, MountSet::ALL);
        }
    }

    #[test]
    fn should_refuse_a_path_when_a_segment_is_a_device_name_or_ends_with_a_dot() {
        let layout = layout();

        for path in [
            "/cache/nul",
            "/cache/CON.txt",
            "/cache/com1",
            "/cache/packwiz-installer-bootstrap.jar.",
            "/cache/packwiz-installer-bootstrap.jar ",
            "/cache/a\0b",
        ] {
            assert_refused(&layout, path, MountSet::ALL);
        }
    }

    #[test]
    fn should_refuse_a_path_when_it_leaves_the_mount() {
        let layout = layout();

        for path in [
            "/cache/..",
            "/cache/../packwiz",
            "/cache/sub/../../x",
            "/instances/..",
            "/instances/../plugins",
            // Another plugin's cache sits next to this one.
            "/cache/../another-plugin",
            "/cache//../x",
            "",
            "/",
            "cache/packwiz-installer-bootstrap.jar",
            "/Cache/packwiz-installer-bootstrap.jar",
            "/instancesx",
        ] {
            assert_refused(&layout, path, MountSet::ALL);
        }
    }

    #[test]
    fn should_refuse_a_host_path_when_it_is_absolute_in_any_spelling() {
        let layout = layout();
        let config = layout
            .location_info
            .config_dir()
            .to_string_lossy()
            .into_owned();

        for path in [
            config.as_str(),
            "/etc/passwd",
            "/mnt/c/Windows/System32/cmd.exe",
            r"C:\Windows\System32\cmd.exe",
            "C:/Windows",
            r"\\server\share\file",
            r"\\?\C:\Windows",
            r"\\?\UNC\server\share",
            r"\\.\pipe\name",
            r"C:\PROGRA~1",
        ] {
            assert_refused(&layout, path, MountSet::ALL);
        }
    }

    #[test]
    fn should_refuse_a_prefix_or_root_when_it_is_inside_the_relative_part() {
        let layout = layout();

        // A `\` is refused on every host, so these never reach the file system.
        for path in [
            r"/cache/C:\Windows",
            r"/cache/\\server\share",
            r"/cache/\\?\C:\Windows",
        ] {
            assert_refused(&layout, path, MountSet::ALL);
        }

        for path in [
            "/cache/C:/Windows",
            "/cache/packwiz-installer-bootstrap.jar:stream",
        ] {
            let result = resolve(&layout, path, MountSet::ALL);
            if cfg!(windows) {
                assert!(
                    matches!(result, Err(PluginError::AccessViolation { .. })),
                    "{path} must be refused"
                );
            } else {
                // Colons are plain file name characters off Windows: whatever such a name
                // resolves to has to stay in the mount.
                match result {
                    Ok(host) => assert!(
                        host.starts_with(
                            crate::shared::io::infra::canonicalize(
                                layout.location_info.plugin_cache_dir(&plugin_id())
                            )
                            .unwrap()
                        ),
                        "{path} resolved outside the mount: {host:?}"
                    ),
                    Err(err) => assert!(
                        matches!(err, PluginError::AccessViolation { .. }),
                        "{path} failed with something other than a refusal: {err:?}"
                    ),
                }
            }
        }
    }

    #[test]
    fn should_refuse_a_traversal_when_it_is_spelled_with_backslashes() {
        let layout = layout();

        for path in [
            r"/cache\..\..\config",
            r"/cache/sub\..\..\x",
            r"/instances\..",
        ] {
            assert_refused(&layout, path, MountSet::ALL);
        }
    }

    #[test]
    fn should_refuse_the_instances_mount_when_only_the_cache_is_allowed() {
        let layout = layout();
        std::fs::write(
            layout
                .location_info
                .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
                .join("pack.toml"),
            b"",
        )
        .unwrap();

        for path in [
            "/instances".to_owned(),
            format!("/instances/{INSTANCE_ID}/pack.toml"),
        ] {
            assert_refused(&layout, &path, MountSet::CACHE);
        }
    }

    #[test]
    #[cfg(unix)]
    fn should_refuse_a_symlink_when_it_points_out_of_the_mount() {
        let layout = layout();
        let cache = layout.location_info.plugin_cache_dir(&plugin_id());
        std::os::unix::fs::symlink(layout.location_info.config_dir(), cache.join("escape"))
            .unwrap();

        assert_refused(&layout, "/cache/escape", MountSet::ALL);
    }

    #[test]
    fn should_refuse_a_hash_argument_when_it_leaves_the_mounts() {
        let layout = layout();

        for arg in [
            "#/cache/../../config",
            "#C:/Windows",
            "#/etc",
            r"#\\server\share",
        ] {
            let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
            command.args.push(arg.to_owned());

            assert!(
                matches!(
                    plugin_command_to_host(
                        &plugin_id(),
                        &command,
                        &layout.location_info,
                        &layout.allowed()
                    ),
                    Err(PluginError::AccessViolation { .. })
                ),
                "{arg} must be refused"
            );
        }
    }

    #[test]
    fn should_refuse_a_hash_path_when_it_is_not_plain_names_in_args_or_current_dir() {
        let layout = layout();
        let refused = |command: &CommandDto| {
            matches!(
                plugin_command_to_host(
                    &plugin_id(),
                    command,
                    &layout.location_info,
                    &layout.allowed()
                ),
                Err(PluginError::AccessViolation { .. })
            )
        };

        for arg in [
            "#/cache/./packwiz-installer-bootstrap.jar",
            r"#/cache\packwiz-installer-bootstrap.jar",
            "#/cache/nul",
        ] {
            let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
            command.args.push(arg.to_owned());
            assert!(refused(&command), "{arg} must be refused");
        }

        for current_dir in [
            format!("#/instances/{INSTANCE_ID}/"),
            format!("#/instances//{INSTANCE_ID}"),
        ] {
            let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
            command.current_dir = Some(current_dir.clone());
            assert!(refused(&command), "{current_dir} must be refused");
        }
    }

    #[test]
    fn should_not_tell_whether_an_instance_file_exists_when_a_command_is_refused() {
        let layout = layout();
        let instance = layout
            .location_info
            .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap());
        std::fs::write(instance.join("servers.dat"), b"").unwrap();

        for name in ["servers.dat", "missing.dat"] {
            let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
            command
                .args
                .push(format!("#/instances/{INSTANCE_ID}/{name}"));
            let to_host = |command: &CommandDto| {
                plugin_command_to_host(
                    &plugin_id(),
                    command,
                    &layout.location_info,
                    &layout.allowed(),
                )
            };

            let host_command = to_host(&command).expect("an instance argument is passed on");
            assert_eq!(
                PathBuf::from(host_command.args.last().unwrap()),
                crate::shared::io::infra::canonicalize(&instance)
                    .unwrap()
                    .join(name)
            );

            command.args.push("#/cache/missing.jar".to_owned());
            assert!(
                matches!(
                    to_host(&command),
                    Err(PluginError::AccessViolation { path, .. }) if path == "/cache/missing.jar"
                ),
                "the refusal must not be about {name}"
            );
        }
    }

    #[test]
    fn should_pass_a_plain_argument_through_when_it_is_not_a_mount_path() {
        let layout = layout();
        let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
        command.args.push("/etc/hosts".to_owned());

        let host_command = plugin_command_to_host(
            &plugin_id(),
            &command,
            &layout.location_info,
            &layout.allowed(),
        )
        .expect("allowed");

        assert_eq!(host_command.args.last().unwrap(), "/etc/hosts");
    }

    #[test]
    #[cfg(windows)]
    fn should_refuse_a_program_when_it_is_on_a_network_share() {
        let layout = layout();

        for program in [r"\\server\share\java.exe", r"\\?\UNC\server\share\java.exe"] {
            let command = packwiz_command(program);
            assert!(
                matches!(
                    plugin_command_to_host(
                        &plugin_id(),
                        &command,
                        &layout.location_info,
                        &layout.allowed()
                    ),
                    Err(PluginError::AccessViolation { .. })
                ),
                "{program} must be refused"
            );
        }
    }

    #[test]
    #[cfg(windows)]
    fn should_refuse_a_current_dir_when_it_is_on_a_network_share() {
        let layout = layout();
        let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
        command.current_dir = Some(r"\\server\share\instances".to_owned());

        assert!(matches!(
            plugin_command_to_host(
                &plugin_id(),
                &command,
                &layout.location_info,
                &layout.allowed()
            ),
            Err(PluginError::AccessViolation { .. })
        ));
    }

    #[test]
    fn should_accept_a_current_dir_when_it_is_a_host_path_inside_a_mount() {
        let layout = layout();
        let mut command = packwiz_command(&layout.java_bin.to_string_lossy());
        command.current_dir = Some(
            layout
                .location_info
                .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
                .to_string_lossy()
                .into_owned(),
        );

        let host_command = plugin_command_to_host(
            &plugin_id(),
            &command,
            &layout.location_info,
            &layout.allowed(),
        )
        .expect("a host path inside `/instances` is an allowed working directory");

        assert!(host_command.current_dir.unwrap().ends_with(INSTANCE_ID));
    }

    #[test]
    fn should_name_a_host_file_through_the_plugin_mount_when_the_plugin_can_read_it() {
        let layout = layout();

        assert_eq!(
            host_path_to_plugin(
                &layout.location_info,
                &plugin_id(),
                &layout
                    .location_info
                    .plugin_cache_dir(&plugin_id())
                    .join("packwiz-installer-bootstrap.jar"),
            )
            .as_deref(),
            Some("/cache/packwiz-installer-bootstrap.jar")
        );
    }

    #[test]
    fn should_not_name_a_host_file_when_the_plugin_cannot_read_it() {
        let layout = layout();
        let pack = layout
            .location_info
            .instance_dir(&InstanceId::try_from(INSTANCE_ID).unwrap())
            .join("pack.toml");
        std::fs::write(&pack, b"").unwrap();

        assert_eq!(
            host_path_to_plugin(&layout.location_info, &plugin_id(), &pack),
            None,
            "the instances are not mounted"
        );
        assert_eq!(
            host_path_to_plugin(&layout.location_info, &plugin_id(), &layout.java_bin),
            None
        );
        assert_eq!(
            host_path_to_plugin(
                &layout.location_info,
                &PluginId::from_static("another-plugin"),
                &layout
                    .location_info
                    .plugin_cache_dir(&plugin_id())
                    .join("packwiz-installer-bootstrap.jar"),
            ),
            None,
            "another plugin's cache is not mounted for this one"
        );
    }

    #[test]
    #[cfg(windows)]
    fn should_keep_system_root_when_building_the_environment_so_the_jvm_still_starts() {
        // env_clear() without SystemRoot breaks JVM startup on Windows.
        assert!(isolated_env().contains_key("SystemRoot"));
    }
}
