//! The user's say on one `run_command`: reading what the command starts, matching it against what
//! was approved for good, and asking when it was not.
//!
//! Runs after the program and the working directory passed their checks, so the question is only
//! ever about a command that could run.
use std::path::{Path, PathBuf};

use aether_core_plugin_api::v0::CommandDto;
use serde::Serialize;
use uuid::Uuid;

use crate::{
    features::{
        instance::PluginId,
        plugins::{
            CommandApproval, CommandApprovalRefusal, CommandApprovalRequest, CommandApprover,
            CommandGrant, CommandIdentity, CommandJar, JarLaunch, OnceOnlyReason, PluginError,
            PluginPath, PluginRegistry, PluginSettings, PluginSettingsStorage, UserAction,
            parse_jar_launch,
        },
        settings::LocationInfo,
    },
    shared::{
        hash::infra::sha256_hex, io::infra::canonicalize,
        serializable_command::domain::SerializableCommand,
    },
};

use super::super::super::super::plugin_utils::{self, MountSet};
use super::command_files::{
    CheckedFile, CheckedFiles, HostArgument, check_files, doubt_about_jar, read_jar,
};
use super::java_text::reaches_java_unchanged;

/// Goes into every hash an approval is remembered by: one made of other parts must not match.
const KEY_VERSION: u32 = 1;

/// What `authorize_command` works with, so that it can be driven without the whole container.
pub(crate) struct CommandAuthority<'a> {
    pub approver: &'a dyn CommandApprover,
    pub settings: &'a dyn PluginSettingsStorage,
    pub registry: &'a PluginRegistry,
    pub location_info: &'a LocationInfo,
}

/// What the core could tell about a command. Equal for two looks at it when nothing the core can
/// see has changed in between.
#[derive(PartialEq, Eq)]
struct Inspected {
    jar: Option<CommandJar>,
    /// The files besides the jar that could be read, also of a command that is not remembered.
    files: Vec<CheckedFile>,
    /// What "always" is remembered by, or why it cannot be given.
    always: Result<CommandIdentity, OnceOnlyReason>,
}

impl Inspected {
    fn nothing(reason: OnceOnlyReason) -> Self {
        Self {
            jar: None,
            files: Vec::new(),
            always: Err(reason),
        }
    }
}

/// Lets the command run, or says why it may not. Returns once the command may be started.
///
/// A refusal is logged, with the reason only: the user is told in the app, but the log is what
/// they attach to a bug report, and it must say why a command did not run.
pub(crate) async fn authorize_command(
    plugin_id: &PluginId,
    plugin_sha256: &str,
    command: &CommandDto,
    host_command: &SerializableCommand,
    authority: &CommandAuthority<'_>,
) -> Result<(), PluginError> {
    let result = authorize(plugin_id, plugin_sha256, command, host_command, authority).await;
    if let Err(PluginError::CommandNotApproved { reason, .. }) = &result {
        match reason {
            // Nothing the user did: the file changed under them, before or after they were asked.
            CommandApprovalRefusal::JarChanged => tracing::warn!(
                target: "plugin",
                "[{plugin_id}]: command not run, its jar or a file it may load changed before it \
                 could start"
            ),
            reason => tracing::info!(
                target: "plugin",
                "[{plugin_id}]: command not approved: {}",
                reason.as_wire()
            ),
        }
    }
    result
}

async fn authorize(
    plugin_id: &PluginId,
    plugin_sha256: &str,
    command: &CommandDto,
    host_command: &SerializableCommand,
    authority: &CommandAuthority<'_>,
) -> Result<(), PluginError> {
    let refused = |reason| PluginError::CommandNotApproved {
        plugin_id: plugin_id.clone(),
        reason,
    };
    let inspect = || inspect(plugin_id, command, host_command, authority.location_info);

    let inspected = inspect().await;
    let current_dir = host_command
        .current_dir
        .as_ref()
        .map_or_default(|dir| dir.to_string_lossy().into_owned());

    let is_approved = match &inspected.always {
        Ok(identity) => is_approved(authority.settings, plugin_id, identity, plugin_sha256).await,
        Err(_) => false,
    };
    let grant = if is_approved {
        // Nothing to save: it is saved already.
        CommandGrant::Once
    } else {
        let request = CommandApprovalRequest {
            id: Uuid::new_v4(),
            plugin_id: plugin_id.clone(),
            java: host_command.program.clone(),
            current_dir: current_dir.clone(),
            arguments: command.args.clone(),
            jar: inspected.jar.clone(),
            always: inspected.always.clone().map(|_| ()),
            user_action_began_at: UserAction::current()
                .filter(|action| is_for_action(action, host_command, authority.location_info))
                .map(|action| action.began_at()),
        };
        authority.approver.request(request).await.map_err(refused)?
    };

    // What was approved is what runs: a file swapped since it was looked at, while the question
    // was open above all, is refused.
    if inspect().await != inspected {
        return Err(refused(CommandApprovalRefusal::JarChanged));
    }

    // The approver refuses "always" for a command that allows "once" only; the core does not
    // rely on it, since an approval is trust that outlives the question.
    if grant == CommandGrant::Always
        && let Ok(identity) = inspected.always
        && let Some(jar) = inspected.jar
    {
        let approval = CommandApproval {
            identity,
            plugin_sha256: plugin_sha256.to_owned(),
            jar: jar.plugin_path,
            current_dir,
            approved_at: chrono::Utc::now(),
        };
        remember(authority, plugin_id, approval).await;
    }

    Ok(())
}

/// Whether the command is for what the user has started: no instance it names, by its folder or
/// by an argument, is another one. Updating one instance says nothing of what was denied in the
/// next.
///
/// Arguments are seen only as a whole, spelled as the core spells a path: an instance named inside
/// a longer one, by a relative path or in a file is missed. The cost is one question more.
fn is_for_action(
    action: &UserAction,
    host_command: &SerializableCommand,
    location_info: &LocationInfo,
) -> bool {
    // Canonical, as the folder and the `#/instances/…` arguments are.
    let Ok(instances) = canonicalize(location_info.instances_dir()) else {
        return false;
    };
    let Some(current_dir) = host_command.current_dir.as_deref() else {
        return false;
    };

    // Folders and not ids: on disk the name may be spelled in another case than the id. One that
    // is a link to a folder above would take in every instance.
    let acted_on: Vec<PathBuf> = action
        .instances()
        .iter()
        .filter_map(|id| canonicalize(location_info.instance_dir(id)).ok())
        .filter(|dir| dir.parent() == Some(instances.as_path()))
        .collect();

    host_command
        .args
        .iter()
        .map(Path::new)
        .chain([current_dir])
        .filter(|path| path.starts_with(&instances))
        .all(|path| acted_on.iter().any(|dir| path.starts_with(dir)))
}

async fn is_approved(
    settings: &dyn PluginSettingsStorage,
    plugin_id: &PluginId,
    identity: &CommandIdentity,
    plugin_sha256: &str,
) -> bool {
    match settings.get(plugin_id).await {
        Ok(Some(settings)) => settings
            .command_approvals
            .iter()
            .any(|approval| approval.covers(identity, plugin_sha256)),
        Ok(None) => false,
        Err(err) => {
            // A broken settings file is repaired from the settings screen; here it only means
            // there is nothing to go by, so the user is asked.
            tracing::warn!(target: "plugin", "[{plugin_id}]: settings unreadable, asking: {err}");
            false
        }
    }
}

/// Saves "always". A failed save is not a failed command: the user said yes, so it runs, and
/// they are asked again next time.
async fn remember(
    authority: &CommandAuthority<'_>,
    plugin_id: &PluginId,
    approval: CommandApproval,
) {
    let _lock = authority.registry.lock_settings(plugin_id).await;
    let storage = authority.settings;

    let mut settings: PluginSettings = match storage.get(plugin_id).await {
        Ok(settings) => settings.unwrap_or_default(),
        Err(err) => {
            // Saving over a file that does not parse would delete what the user wrote in it.
            tracing::warn!(
                target: "plugin",
                "[{plugin_id}]: approval not saved, settings unreadable: {err}"
            );
            return;
        }
    };
    // The same command with other files is replaced: a pack on disk would leave one approval for
    // each of its versions, all of them good. Those of another build of the plugin cover nothing.
    settings.command_approvals.retain(|saved| {
        saved.identity.command_sha256 != approval.identity.command_sha256
            && saved.plugin_sha256 == approval.plugin_sha256
    });
    settings.command_approvals.push(approval);

    if let Err(err) = storage.upsert(plugin_id, &settings).await {
        tracing::warn!(target: "plugin", "[{plugin_id}]: approval not saved: {err}");
    }
}

/// Looks at everything the core can tell about the command and the files it may load.
async fn inspect(
    plugin_id: &PluginId,
    command: &CommandDto,
    host_command: &SerializableCommand,
    location_info: &LocationInfo,
) -> Inspected {
    let launch = match parse_jar_launch(&command.args) {
        Ok(launch) => launch,
        Err(reason) => return Inspected::nothing(reason),
    };

    // Only a file in the plugin's own cache: that is where the core can tell what the file is.
    let Some((plugin_path, jar_path)) = launch.target.strip_prefix('#').and_then(|path| {
        let path = PluginPath::parse(path).ok()?;
        let host =
            plugin_utils::resolve_plugin_path(location_info, plugin_id, &path, MountSet::CACHE)
                .ok()?;
        Some((path, host))
    }) else {
        return Inspected::nothing(OnceOnlyReason::TargetNotInCache);
    };

    // The arguments of the program come last, after the jar. What is hashed has to be what Java is
    // told to open.
    let first = command.args.len() - launch.rest.len();
    if host_command.args.len() != command.args.len()
        || Path::new(&host_command.args[first - 1]) != jar_path
    {
        return Inspected::nothing(OnceOnlyReason::TargetNotInCache);
    }
    // Java may start another jar than the one by this name, so none is shown as checked.
    if !host_command.args[..first]
        .iter()
        .all(|arg| reaches_java_unchanged(arg))
    {
        return Inspected::nothing(OnceOnlyReason::JarUnreadable);
    }
    let arguments: Vec<_> = launch
        .rest
        .iter()
        .zip(&host_command.args[first..])
        .map(|(sent, value)| HostArgument {
            value: value.clone(),
            below_mount: part_below_mount(plugin_id, sent, value, location_info),
        })
        .collect();

    let host_command = host_command.clone();
    tokio::task::spawn_blocking(move || {
        read_command(launch, &plugin_path, jar_path, &arguments, &host_command)
    })
    .await
    .unwrap_or_else(|_| Inspected::nothing(OnceOnlyReason::JarUnreadable))
}

/// Of an argument the plugin wrote as a path in a mount, the part below that mount.
fn part_below_mount(
    plugin_id: &PluginId,
    sent: &str,
    value: &str,
    location_info: &LocationInfo,
) -> Option<String> {
    let path = PluginPath::parse(sent.strip_prefix('#')?).ok()?;
    let (root, _) =
        plugin_utils::resolve_plugin_path_anchored(location_info, plugin_id, &path, MountSet::ALL)
            .ok()?;

    Some(
        Path::new(value)
            .strip_prefix(root)
            .ok()?
            .to_str()?
            .to_owned(),
    )
}

/// The part of [`inspect`] that reads files.
fn read_command(
    launch: JarLaunch,
    plugin_path: &PluginPath,
    jar_path: PathBuf,
    arguments: &[HostArgument],
    host_command: &SerializableCommand,
) -> Inspected {
    let jar = match read_jar(jar_path) {
        Ok(jar) => jar,
        Err(reason) => return Inspected::nothing(reason),
    };
    let current_dir = host_command.current_dir.as_deref().unwrap_or(Path::new(""));

    // The files are read for a command that is allowed once as well: it must not run with others
    // than it was shown with.
    let CheckedFiles { files, once_only } = check_files(&jar, arguments, current_dir);
    let doubt = doubt_about_jar(&jar.path).or(once_only);

    let always = match doubt {
        Some(reason) => Err(reason),
        None => command_hash(host_command)
            .zip(files_hash(&files))
            .map(|(command_sha256, files_sha256)| CommandIdentity {
                jar_sha256: jar.sha256.clone(),
                jvm_options: launch.jvm_options,
                command_sha256,
                files_sha256,
            })
            .ok_or(OnceOnlyReason::UncheckedFiles),
    };

    Inspected {
        jar: Some(CommandJar {
            plugin_path: plugin_path.as_str().to_owned(),
            sha256: jar.sha256,
            size: jar.size,
        }),
        files,
        always,
    }
}

/// `None` for a folder whose name is not text: it would be written as another one.
fn command_hash(command: &SerializableCommand) -> Option<String> {
    #[derive(Serialize)]
    struct Key<'a> {
        version: u32,
        java: &'a str,
        current_dir: &'a str,
        arguments: &'a [String],
    }

    hash_of_key(&Key {
        version: KEY_VERSION,
        java: &command.program,
        current_dir: command.current_dir.as_ref()?.to_str()?,
        arguments: &command.args,
    })
}

fn files_hash(files: &[CheckedFile]) -> Option<String> {
    #[derive(Serialize)]
    struct Key<'a> {
        version: u32,
        files: &'a [CheckedFile],
    }

    hash_of_key(&Key {
        version: KEY_VERSION,
        files,
    })
}

/// Hashed as JSON, not as strings put together: `["a b"]` and `["a", "b"]` are not the same.
fn hash_of_key(key: &impl Serialize) -> Option<String> {
    serde_json::to_vec(key).ok().map(|json| sha256_hex(&json))
}

#[cfg(test)]
mod authorize_tests;
