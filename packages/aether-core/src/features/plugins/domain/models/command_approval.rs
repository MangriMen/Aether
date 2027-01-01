//! What the user is asked, and what is remembered, when a plugin wants to run a command.
//!
//! A command is `<java> <options> -jar <jar> <arguments>`, run in a folder. What the user can
//! approve for good is that very run: the same command in the same folder, with every file the
//! launcher can tell the program may load unchanged. The jar alone is not enough: a tool that
//! loads another jar (named by an argument, or found in its folder) would run any code the plugin
//! puts there. Anything the launcher is not sure about can still be approved once, never for good.

use std::time::Instant;

use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::features::instance::PluginId;

/// What a "always" answer is remembered by.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommandIdentity {
    /// Lowercase hex sha256 of the jar.
    pub jar_sha256: String,
    /// The JVM options in the order they were given, each on the allowlist
    /// ([`parse_jar_launch`]), without `-jar`.
    pub jvm_options: Vec<String>,
    /// Hash of the Java launcher, the working folder and every argument. Only the hash is kept: an
    /// argument can hold a token (a pack URL).
    pub command_sha256: String,
    /// Hash of what the program may load besides the jar: the files its arguments name, those
    /// that are not there included, and the jars and libraries in its working folder.
    pub files_sha256: String,
}

/// A command the user approved for good.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommandApproval {
    pub identity: CommandIdentity,
    /// Hash of the plugin's wasm when the user approved: what was trusted is that build asking for
    /// this run, so another one starts over.
    pub plugin_sha256: String,
    /// The jar as the plugin names it (`/cache/...`), for the list the user can take approvals
    /// back from.
    pub jar: String,
    /// The folder the command runs in, which tells the runs of one program apart in that list.
    pub current_dir: String,
    pub approved_at: DateTime<Utc>,
}

impl CommandApproval {
    pub fn covers(&self, identity: &CommandIdentity, plugin_sha256: &str) -> bool {
        self.identity == *identity && self.plugin_sha256 == plugin_sha256
    }
}

/// Why a command can be approved this once only.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OnceOnlyReason {
    /// No `-jar`, or no file after it.
    NotJarLaunch,
    /// `-jar` more than once.
    RepeatedJarFlag,
    /// An `@argfile` before the jar: the options it holds are unseen.
    ArgFile,
    /// An option outside the short list of harmless ones.
    UnlistedOption { option: String },
    /// The jar is not a file in the plugin's own cache, which is where the core can tell what it
    /// is.
    TargetNotInCache,
    /// The jar, or another one the program may load, pulls in more jars, which are not checked.
    JarHasClassPath,
    /// The jar cannot be read as a jar.
    JarUnreadable,
    /// The jar is over [`crate::shared::limits::MAX_APPROVED_COMMAND_BYTES`].
    JarTooLarge,
    /// An argument is a folder, a network path or something else whose files cannot be told. Which
    /// one is not said: it can hold a token.
    UncheckedArgument,
    /// The files the program may load cannot be read, or are too many or too large.
    UncheckedFiles,
}

/// The parts of a `-jar` command line.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JarLaunch {
    pub jvm_options: Vec<String>,
    /// The token after the options, as the plugin wrote it.
    pub target: String,
    /// What follows the target: the tool's own arguments.
    pub rest: Vec<String>,
}

/// Reads `args` (everything after the program) as `[options] -jar <target> [arguments]`.
///
/// The Java launcher takes every leading `-` token as an option, `-jar` included, so the target
/// is the first token that does not start with `-`, wherever `-jar` stood. Whatever is not
/// recognised for certain is refused: an unknown option may run code (`-javaagent`,
/// `-XX:OnError=…`) or take the next token as its value and shift the target.
pub fn parse_jar_launch(args: &[String]) -> Result<JarLaunch, OnceOnlyReason> {
    let mut jar_flags = 0_u32;
    let mut jvm_options = Vec::new();

    for (index, arg) in args.iter().enumerate() {
        if arg.starts_with('@') {
            return Err(OnceOnlyReason::ArgFile);
        }
        if !arg.starts_with('-') {
            return match jar_flags {
                0 => Err(OnceOnlyReason::NotJarLaunch),
                1 => Ok(JarLaunch {
                    jvm_options,
                    target: arg.clone(),
                    rest: args[index + 1..].to_vec(),
                }),
                _ => Err(OnceOnlyReason::RepeatedJarFlag),
            };
        }
        if arg == "-jar" {
            jar_flags += 1;
        } else if is_harmless_option(arg) {
            jvm_options.push(arg.clone());
        } else {
            return Err(OnceOnlyReason::UnlistedOption {
                option: arg.clone(),
            });
        }
    }

    Err(OnceOnlyReason::NotJarLaunch)
}

/// The options a command may carry and still be approved for good: memory sizes and two
/// properties that only change how the tool prints. Every other `-D` and `-XX` can load code or
/// run a command (`-Djava.ext.dirs`, `-XX:OnOutOfMemoryError`), so none of them is here.
fn is_harmless_option(option: &str) -> bool {
    for prefix in ["-Xmx", "-Xms", "-Xss"] {
        if let Some(size) = option.strip_prefix(prefix) {
            return is_memory_size(size);
        }
    }

    if let Some(encoding) = option.strip_prefix("-Dfile.encoding=") {
        return !encoding.is_empty()
            && encoding
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'));
    }

    matches!(
        option,
        "-Djava.awt.headless=true" | "-Djava.awt.headless=false"
    )
}

fn is_memory_size(size: &str) -> bool {
    let digits = size
        .strip_suffix(['k', 'K', 'm', 'M', 'g', 'G'])
        .unwrap_or(size);
    !digits.is_empty() && digits.len() <= 10 && digits.chars().all(|c| c.is_ascii_digit())
}

/// The manifest attributes that make Java load more jars when it starts one: the class path, and
/// an agent of the jar's own with its boot class path (Java 9 and later; the plugin chooses the
/// version).
const ATTRIBUTES_NAMING_JARS: [&str; 3] = ["Class-Path", "Launcher-Agent-Class", "Boot-Class-Path"];

/// Whether a jar manifest has one of [`ATTRIBUTES_NAMING_JARS`] anywhere. Lines are cut the way
/// Java cuts them (`\r\n`, `\n` or a lone `\r`), and a line that starts with a space continues the
/// one before it, so only the attribute name at a line start counts. Sections are not told apart:
/// Java only reads the main one, but a parser that stops early can be fooled by a layout it reads
/// differently, and a false alarm only costs the "always" answer.
pub fn manifest_names_other_jars(manifest: &str) -> bool {
    manifest
        .split(['\r', '\n'])
        .filter_map(|line| line.split_once(':'))
        .any(|(name, _)| {
            ATTRIBUTES_NAMING_JARS
                .iter()
                .any(|attribute| attribute.eq_ignore_ascii_case(name))
        })
}

/// The command line split the way it is checked, for showing.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct CommandLine {
    /// The JVM options before the jar; empty when the command is not a plain `-jar` launch.
    pub options: Vec<String>,
    /// The jar as the plugin wrote it; `None` when the command is not a plain `-jar` launch.
    pub target: Option<String>,
    /// The arguments after the jar, or every argument when the launch was not told apart. Can hold
    /// a token (a pack URL), so the UI shows it folded.
    pub rest: Vec<String>,
}

impl CommandLine {
    pub fn of(args: &[String]) -> Self {
        match parse_jar_launch(args) {
            Ok(launch) => Self {
                options: launch.jvm_options,
                target: Some(launch.target),
                rest: launch.rest,
            },
            Err(_) => Self {
                options: Vec::new(),
                target: None,
                rest: args.to_vec(),
            },
        }
    }
}

/// What the user is shown.
#[derive(Debug, Clone)]
pub struct CommandApprovalRequest {
    pub id: Uuid,
    pub plugin_id: PluginId,
    /// The Java launcher the command starts, as resolved on the host.
    pub java: String,
    pub current_dir: String,
    /// The arguments as the plugin sent them. They can hold a token (a pack URL), so they travel
    /// to the UI only when it asks for the request, never in an event or the log.
    pub arguments: Vec<String>,
    pub jar: Option<CommandJar>,
    /// `Ok` when the user may answer "always".
    pub always: Result<(), OnceOnlyReason>,
    /// When the user began what the command is for; `None` when the plugin runs it on its own.
    /// A denial from before that moment is asked about again.
    pub user_action_began_at: Option<Instant>,
}

impl CommandApprovalRequest {
    /// The arguments split as they were checked, so the two cannot differ.
    pub fn line(&self) -> CommandLine {
        CommandLine::of(&self.arguments)
    }
}

/// A question that waits for the user.
#[derive(Debug, Clone)]
pub struct PendingCommandApproval {
    pub request: CommandApprovalRequest,
    /// When the question is refused for want of an answer.
    pub expires_at: DateTime<Utc>,
}

/// The jar a command starts, as the core read it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommandJar {
    /// `/cache/...`, as the plugin names it.
    pub plugin_path: String,
    pub sha256: String,
    pub size: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CommandApprovalAnswer {
    Once,
    Always,
    Deny,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CommandGrant {
    Once,
    Always,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CommandApprovalRefusal {
    /// The user said no, or said it earlier and has since neither started anything the command is
    /// for nor reloaded the plugin.
    Denied,
    /// Nobody answered in time.
    TimedOut,
    /// The plugin was stopped or removed.
    Cancelled,
    /// The jar, or a file it may load, changed between the check and the start.
    JarChanged,
}

impl CommandApprovalRefusal {
    /// The word a plugin is told, stable and free of paths and hashes.
    pub fn as_wire(self) -> &'static str {
        match self {
            Self::Denied => "denied",
            Self::TimedOut => "timedOut",
            Self::Cancelled => "cancelled",
            Self::JarChanged => "jarChanged",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    fn args(raw: &[&str]) -> Vec<String> {
        raw.iter().map(|arg| (*arg).to_owned()).collect()
    }

    #[test]
    fn should_find_the_jar_when_options_come_before_and_after_the_jar_flag() {
        let launch = parse_jar_launch(&args(&[
            "-Xmx1G",
            "-jar",
            "-Dfile.encoding=UTF-8",
            "#/cache/tool.jar",
            "--flag",
        ]))
        .unwrap();

        assert_eq!(launch.target, "#/cache/tool.jar");
        assert_eq!(launch.jvm_options, ["-Xmx1G", "-Dfile.encoding=UTF-8"]);
    }

    #[test]
    fn should_split_the_line_the_way_the_key_is_built_for_showing() {
        let line = CommandLine::of(&args(&["-Xmx1G", "-jar", "#/cache/a.jar", "-Xmx9G", "url"]));

        assert_eq!(line.options, ["-Xmx1G"]);
        assert_eq!(line.target.as_deref(), Some("#/cache/a.jar"));
        assert_eq!(line.rest, ["-Xmx9G", "url"]);
    }

    #[test]
    fn should_show_every_argument_as_one_list_when_the_launch_is_not_told_apart() {
        let line = CommandLine::of(&args(&["-javaagent:x", "-jar", "#/cache/a.jar"]));

        assert_eq!(line.options, Vec::<String>::new());
        assert_eq!(line.target, None);
        assert_eq!(line.rest, ["-javaagent:x", "-jar", "#/cache/a.jar"]);
    }

    #[test]
    fn should_keep_arguments_after_the_jar_out_of_the_options_when_they_look_like_options() {
        let launch =
            parse_jar_launch(&args(&["-jar", "#/cache/a.jar", "-javaagent:x", "-Xmx9G"])).unwrap();

        assert!(launch.jvm_options.is_empty());
    }

    #[rstest]
    #[case::agent("-javaagent:#/cache/a.jar")]
    #[case::native_agent("-agentlib:jdwp=transport=dt_socket")]
    #[case::on_error("-XX:OnError=calc")]
    #[case::on_oom("-XX:OnOutOfMemoryError=calc")]
    #[case::boot_class_path("-Xbootclasspath/a:x.jar")]
    #[case::ext_dirs("-Djava.ext.dirs=x")]
    #[case::class_loader("-Djava.system.class.loader=x.Y")]
    #[case::class_path("-cp")]
    #[case::add_opens("--add-opens")]
    #[case::jar_equals("-jar=x.jar")]
    #[case::version("-version")]
    #[case::memory_with_tail("-Xmx1G;x")]
    #[case::memory_without_size("-Xmx")]
    fn should_offer_once_only_when_an_option_is_not_on_the_allowlist(#[case] option: &str) {
        let result = parse_jar_launch(&args(&[option, "-jar", "#/cache/a.jar"]));

        assert!(matches!(result, Err(OnceOnlyReason::UnlistedOption { .. })));
    }

    #[test]
    fn should_offer_once_only_when_an_argfile_precedes_the_target() {
        let result = parse_jar_launch(&args(&["@opts.txt", "-jar", "#/cache/a.jar"]));

        assert_eq!(result, Err(OnceOnlyReason::ArgFile));
    }

    #[rstest]
    #[case::no_jar_flag(&["#/cache/a.jar"], OnceOnlyReason::NotJarLaunch)]
    #[case::class_name(&["Main.java"], OnceOnlyReason::NotJarLaunch)]
    #[case::repeated(&["-jar", "-jar", "#/cache/a.jar"], OnceOnlyReason::RepeatedJarFlag)]
    #[case::no_target(&["-jar"], OnceOnlyReason::NotJarLaunch)]
    #[case::nothing(&[], OnceOnlyReason::NotJarLaunch)]
    fn should_offer_once_only_when_the_jar_flag_is_missing_repeated_or_has_no_target(
        #[case] raw: &[&str],
        #[case] expected: OnceOnlyReason,
    ) {
        assert_eq!(parse_jar_launch(&args(raw)), Err(expected));
    }

    #[test]
    fn should_find_other_jars_when_the_manifest_names_them() {
        for attribute in ["Class-Path", "launcher-agent-class", "Boot-Class-Path"] {
            let manifest =
                format!("Manifest-Version: 1.0\r\nMain-Class: a.B\r\n{attribute}: x\r\n\r\n");

            assert!(manifest_names_other_jars(&manifest), "{attribute}");
        }
    }

    #[test]
    fn should_not_find_a_class_path_when_it_is_only_the_continuation_of_another_line() {
        let manifest = "Manifest-Version: 1.0\r\nMain-Class: a.B\r\nX: y\r\n Class-Path: z\r\n\r\n";

        assert!(!manifest_names_other_jars(manifest));
    }

    #[rstest]
    #[case::lone_cr("Manifest-Version: 1.0\rMain-Class: a.B\rClass-Path: evil.jar\r\r")]
    #[case::space_line("Manifest-Version: 1.0\n \nClass-Path: evil.jar\n\n")]
    #[case::later_section("Manifest-Version: 1.0\n\nName: a/B.class\nClass-Path: q\n")]
    fn should_find_a_class_path_when_the_manifest_is_laid_out_to_hide_it(#[case] manifest: &str) {
        assert!(manifest_names_other_jars(manifest));
    }

    #[rstest]
    #[case("-Xmx512M")]
    #[case("-Xms64m")]
    #[case("-Xss1024")]
    #[case("-Dfile.encoding=UTF-8")]
    #[case("-Djava.awt.headless=true")]
    fn should_accept_an_option_when_it_is_on_the_allowlist(#[case] option: &str) {
        assert!(is_harmless_option(option));
    }
}
