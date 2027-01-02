use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use async_trait::async_trait;
use tokio::process::Command;

use crate::{
    features::{
        auth::Credential,
        java::{
            InstallJava, Java, JavaApplicationError, JavaInstallService, JavaInstallationService,
            JavaPath, JavaQueryService,
        },
        minecraft::{
            GameVersion, JvmArgumentsParams, LaunchSettings, LoaderVersionPreference,
            LoaderVersionService, MinecraftApplicationError, MinecraftDomainError,
            MinecraftDownloader, MinecraftLaunchCommandService, ModLoader, VersionManifestService,
            get_class_paths, get_compatible_java_version, get_jvm_arguments, get_logging_argument,
            resolve_minecraft_version, vanilla, version_jar_name,
        },
        settings::LocationInfo,
    },
    shared::{
        io::{IoError, infra::create_dir_all},
        request_client::Retries,
        serializable_command::Wrapper,
    },
};

use super::get_minecraft_arguments::get_minecraft_arguments;

#[derive(Debug, Clone)]
pub struct GetMinecraftLaunchCommandParams {
    pub game_version: GameVersion,
    pub loader: ModLoader,
    pub loader_version: Option<LoaderVersionPreference>,
    pub launch_dir: PathBuf,
    pub java_path: Option<JavaPath>,
    /// The wrapper of the launch settings' hooks, already read: the caller checks it before the
    /// pre-launch hook runs.
    pub wrapper: Option<Wrapper>,
}

/// The process to start, and the values it is given that must not be kept in logs.
pub struct MinecraftLaunchCommand {
    pub command: Command,
    /// The java is started by the user's wrapper command, so it is not the process started.
    pub wrapped: bool,
    pub secrets: Vec<String>,
}

pub struct GetMinecraftLaunchCommandUseCase {
    loader_version_resolver: Arc<dyn LoaderVersionService>,
    get_version_manifest_use_case: Arc<dyn VersionManifestService>,
    minecraft_downloader: Arc<dyn MinecraftDownloader>,
    java_installation_service: Arc<dyn JavaInstallationService>,
    get_java_use_case: Arc<dyn JavaQueryService>,
    install_java_use_case: Arc<dyn JavaInstallService>,
    location_info: Arc<LocationInfo>,
}

/// The first Java that reads the encoding of the standard streams from public properties.
const PUBLIC_STREAM_ENCODING_JAVA: u32 = 19;

/// The launcher reads the game's piped output as UTF-8; without these the JVM writes in the
/// console code page. Placed first, so an argument of the user's for the same property wins.
fn utf8_output_arguments(java_major_version: u32) -> [&'static str; 2] {
    if java_major_version >= PUBLIC_STREAM_ENCODING_JAVA {
        ["-Dstdout.encoding=UTF-8", "-Dstderr.encoding=UTF-8"]
    } else {
        ["-Dsun.stdout.encoding=UTF-8", "-Dsun.stderr.encoding=UTF-8"]
    }
}

impl GetMinecraftLaunchCommandUseCase {
    pub fn new(
        loader_version_resolver: Arc<dyn LoaderVersionService>,
        get_version_manifest_use_case: Arc<dyn VersionManifestService>,
        minecraft_downloader: Arc<dyn MinecraftDownloader>,
        java_installation_service: Arc<dyn JavaInstallationService>,
        get_java_use_case: Arc<dyn JavaQueryService>,
        install_java_use_case: Arc<dyn JavaInstallService>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            loader_version_resolver,
            get_version_manifest_use_case,
            minecraft_downloader,
            java_installation_service,
            get_java_use_case,
            install_java_use_case,
            location_info,
        }
    }

    pub async fn execute(
        &self,
        get_minecraft_launch_command_params: GetMinecraftLaunchCommandParams,
        launch_settings: LaunchSettings,
        credentials: Credential,
    ) -> Result<MinecraftLaunchCommand, MinecraftApplicationError> {
        let GetMinecraftLaunchCommandParams {
            game_version,
            loader,
            loader_version,
            launch_dir,
            java_path,
            wrapper,
        } = get_minecraft_launch_command_params;

        let version_manifest = self
            .get_version_manifest_use_case
            .execute(Retries::Full, Some(&game_version))
            .await?;

        let (version, minecraft_updated) =
            resolve_minecraft_version(&game_version, &version_manifest)?;

        let loader_version = self
            .loader_version_resolver
            .resolve(&game_version, &loader, loader_version.as_ref())
            .await?;

        let version_jar = version_jar_name(
            &version.id,
            loader_version.as_ref().map(|it| it.id.as_str()),
        )?;

        let version_info = self
            .minecraft_downloader
            .get_version_info(&version, loader_version.as_ref(), None, None)
            .await?;

        let java = self.resolve_java(java_path.as_ref(), &version_info).await?;

        let client_path = self.location_info.version_jar_path(&version_jar);

        let args = version_info.arguments.clone().unwrap_or_default();

        let env_args_vec = launch_settings.env_vars.clone();

        let natives_dir = self.ensure_natives_dir(&version_jar).await?;

        let libraries_dir = self.location_info.libraries_dir();
        // One canonicalize per library: off the async worker.
        let class_paths = {
            let libraries_dir = libraries_dir.clone();
            let libraries = version_info.libraries.clone();
            let java_arch = java.architecture().to_owned();
            tokio::task::spawn_blocking(move || {
                get_class_paths(
                    &libraries_dir,
                    &libraries,
                    &client_path,
                    &java_arch,
                    minecraft_updated,
                )
            })
            .await
            .map_err(|err| {
                MinecraftDomainError::from(IoError::from(std::io::Error::other(err)))
            })??
        };
        let mut jvm_arguments = get_jvm_arguments(JvmArgumentsParams {
            arguments: args
                .get(&vanilla::ArgumentType::Jvm)
                .map(std::vec::Vec::as_slice),
            natives_path: &natives_dir,
            libraries_path: &libraries_dir,
            class_paths: &class_paths,
            version_name: &version_jar,
            max_memory: launch_settings.memory.maximum.get(),
            custom_args: &launch_settings.launch_args,
            java_arch: java.architecture(),
        })?;
        if let Some(logging_argument) = get_logging_argument(&version_info, &self.location_info)? {
            jvm_arguments.insert(0, logging_argument);
        }
        jvm_arguments.splice(
            0..0,
            utf8_output_arguments(java.major_version()).map(String::from),
        );

        let game_assets_dir = self.prepare_game_assets(&version_info, &launch_dir).await;
        let minecraft_arguments = get_minecraft_arguments(
            args.get(&vanilla::ArgumentType::Game)
                .map(std::vec::Vec::as_slice),
            version_info.minecraft_arguments.as_deref(),
            &credentials,
            &version.id,
            &version_info.asset_index.id,
            &launch_dir,
            &self.location_info.assets_dir(),
            &game_assets_dir,
            &version.type_,
            &launch_settings.window,
            java.architecture(),
        )?
        .into_iter()
        .collect::<Vec<_>>();

        let (mut command, wrapped) = java_command(wrapper.as_ref(), java.path().as_path());

        command
            .args(jvm_arguments)
            .arg(version_info.main_class.clone())
            .args(minecraft_arguments)
            .current_dir(launch_dir.clone());

        apply_launch_environment(&mut command, env_args_vec);

        // options.txt override

        Ok(MinecraftLaunchCommand {
            command,
            wrapped,
            secrets: vec![credentials.access_token().to_owned()],
        })
    }

    /// Put the assets where a version before 1.6 looks for them, and tell the directory an old
    /// version is given for its assets (`${game_assets}`).
    async fn prepare_game_assets(
        &self,
        version_info: &vanilla::VersionInfo,
        launch_dir: &Path,
    ) -> PathBuf {
        // Without them the game runs, only silent: not worth refusing the launch.
        if let Err(err) = self
            .minecraft_downloader
            .place_game_resources(version_info, launch_dir)
            .await
        {
            tracing::warn!("Could not put the sounds into the game's directory: {err}");
        }

        match version_info.assets_layout() {
            vanilla::AssetsLayout::SharedNames => self.location_info.legacy_assets_dir(),
            // A version with its own resources ignores the argument.
            vanilla::AssetsLayout::Objects | vanilla::AssetsLayout::GameResources => {
                self.location_info.assets_dir()
            }
        }
    }

    /// The Java the game runs on: the one at the given path, else one compatible with the
    /// version, installed when there is none yet.
    async fn resolve_java(
        &self,
        java_path: Option<&JavaPath>,
        version_info: &vanilla::VersionInfo,
    ) -> Result<Java, MinecraftApplicationError> {
        let java = if let Some(java_path) = java_path {
            self.java_installation_service
                .locate_java(java_path.as_path())
                .await
                .map_err(|err| {
                    MinecraftApplicationError::JavaError(JavaApplicationError::Domain(err))
                })
        } else {
            let compatible_java_version = get_compatible_java_version(version_info);

            let java = self
                .get_java_use_case
                .execute(compatible_java_version)
                .await;

            match java {
                Ok(java) => Ok(java),
                Err(_) => self
                    .install_java_use_case
                    .execute(InstallJava::new(compatible_java_version), None)
                    .await
                    .map_err(Into::into),
            }
        }?;

        Ok(java)
    }

    async fn ensure_natives_dir(
        &self,
        version_jar: &str,
    ) -> Result<PathBuf, MinecraftApplicationError> {
        let natives_dir = self.location_info.version_natives_dir(version_jar);
        if !natives_dir.exists() {
            create_dir_all(&natives_dir).await?;
        }
        Ok(natives_dir)
    }
}

#[async_trait]
impl MinecraftLaunchCommandService for GetMinecraftLaunchCommandUseCase {
    async fn execute(
        &self,
        params: GetMinecraftLaunchCommandParams,
        launch_settings: LaunchSettings,
        credentials: Credential,
    ) -> Result<MinecraftLaunchCommand, MinecraftApplicationError> {
        self.execute(params, launch_settings, credentials).await
    }
}

/// The process to start: the java binary, behind the user's wrapper command when one is set
/// (then `true`). The java path goes after the wrapper's own arguments.
fn java_command(wrapper: Option<&Wrapper>, java_path: &Path) -> (Command, bool) {
    match wrapper {
        None => (Command::new(java_path), false),
        Some(wrapper) => {
            let mut command = Command::new(&wrapper.program);
            command.args(&wrapper.args).arg(java_path);
            (command, true)
        }
    }
}

/// Environment of the game process: scrub inherited variables, then apply the instance's own.
fn apply_launch_environment<I, K, V>(command: &mut Command, instance_env: I)
where
    I: IntoIterator<Item = (K, V)>,
    K: AsRef<std::ffi::OsStr>,
    V: AsRef<std::ffi::OsStr>,
{
    // When the launcher itself runs under cargo, the inherited DYLD_FALLBACK_LIBRARY_PATH
    // makes the dynamic loader of a macOS child process look up libraries in cargo's
    // directories, which breaks the game. Drop it for the child only.
    #[cfg(target_os = "macos")]
    if std::env::var("CARGO").is_ok() {
        command.env_remove("DYLD_FALLBACK_LIBRARY_PATH");
    }

    // A set _JAVA_OPTIONS is applied by the JVM on top of the command line and would
    // override the per-instance settings, so the inherited value never reaches the game.
    command.env_remove("_JAVA_OPTIONS");

    if let Some(appdir) = std::env::var_os("APPDIR").and_then(|v| v.into_string().ok()) {
        let inherited = std::env::vars_os()
            .filter_map(|(k, v)| Some((k.into_string().ok()?, v.into_string().ok()?)));
        for (name, change) in appimage_scrub(&appdir, inherited) {
            match change {
                Some(value) => command.env(name, value),
                None => command.env_remove(name),
            };
        }
    }

    command.envs(instance_env);
}

/// Variables that the `AppImage` runtime sets to describe itself.
const APPIMAGE_OWN_VARS: [&str; 4] = ["APPDIR", "APPIMAGE", "ARGV0", "OWD"];

/// How to change the environment inherited from a launcher that runs from an `AppImage`, so that
/// the game does not see the `AppImage`: its own variables go, and so do the entries under
/// `appdir` in the others (`LD_LIBRARY_PATH`, `PATH`, `GIO_EXTRA_MODULES`, ...), which would make
/// the game load the libraries bundled with the launcher. `None` removes the variable, `Some`
/// sets a new value.
fn appimage_scrub(
    appdir: &str,
    inherited: impl IntoIterator<Item = (String, String)>,
) -> Vec<(String, Option<String>)> {
    let appdir = appdir.trim_end_matches('/');
    if appdir.is_empty() {
        // An empty or root `APPDIR` would match every path.
        return Vec::new();
    }
    let under_appdir = |entry: &str| {
        entry == appdir
            || entry
                .strip_prefix(appdir)
                .is_some_and(|rest| rest.starts_with('/'))
    };

    let mut changes = Vec::new();
    for (name, value) in inherited {
        if APPIMAGE_OWN_VARS.contains(&name.as_str()) {
            changes.push((name, None));
            continue;
        }
        let entries: Vec<&str> = value.split(':').collect();
        if !entries.iter().any(|entry| under_appdir(entry)) {
            continue;
        }
        let kept: Vec<&str> = entries
            .into_iter()
            .filter(|entry| !under_appdir(entry))
            .collect();
        let rest = (!kept.is_empty()).then(|| kept.join(":"));
        changes.push((name, rest));
    }
    changes
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;

    use super::*;

    #[derive(Debug, PartialEq)]
    enum EnvChange {
        Untouched,
        Removed,
        Set(String),
    }

    fn env_of(command: &Command, key: &str) -> EnvChange {
        match command
            .as_std()
            .get_envs()
            .find(|(k, _)| *k == OsStr::new(key))
        {
            None => EnvChange::Untouched,
            Some((_, None)) => EnvChange::Removed,
            Some((_, Some(v))) => EnvChange::Set(v.to_string_lossy().into_owned()),
        }
    }

    fn vars(pairs: &[(&str, &str)]) -> Vec<(String, String)> {
        pairs
            .iter()
            .map(|(k, v)| ((*k).to_owned(), (*v).to_owned()))
            .collect()
    }

    #[test]
    fn should_remove_the_variables_of_the_appimage_runtime() {
        let changes = appimage_scrub(
            "/tmp/.mount_x",
            vars(&[
                ("APPDIR", "/tmp/.mount_x"),
                ("APPIMAGE", "/a.AppImage"),
                ("HOME", "/h"),
            ]),
        );

        assert_eq!(
            changes,
            [("APPDIR".to_owned(), None), ("APPIMAGE".to_owned(), None)]
        );
    }

    #[test]
    fn should_drop_only_the_entries_under_the_appdir_from_a_list() {
        let changes = appimage_scrub(
            "/tmp/.mount_x/",
            vars(&[(
                "LD_LIBRARY_PATH",
                "/tmp/.mount_x/usr/lib:/opt/lib:/tmp/.mount_xy/lib:/tmp/.mount_x",
            )]),
        );

        assert_eq!(
            changes,
            [(
                "LD_LIBRARY_PATH".to_owned(),
                Some("/opt/lib:/tmp/.mount_xy/lib".to_owned())
            )]
        );
    }

    #[test]
    fn should_leave_the_environment_alone_when_the_appdir_is_empty_or_the_root() {
        for appdir in ["", "/"] {
            let changes = appimage_scrub(appdir, vars(&[("PATH", "/usr/bin:/bin")]));

            assert!(changes.is_empty(), "appdir {appdir:?}");
        }
    }

    #[test]
    fn should_remove_a_variable_that_holds_nothing_but_the_appdir() {
        let changes = appimage_scrub(
            "/tmp/.mount_x",
            vars(&[
                ("GTK_EXEC_PREFIX", "/tmp/.mount_x/usr"),
                ("PATH", "/usr/bin"),
            ]),
        );

        assert_eq!(changes, [("GTK_EXEC_PREFIX".to_owned(), None)]);
    }

    #[test]
    fn should_use_the_property_the_java_reads_when_choosing_the_output_encoding() {
        assert_eq!(
            utf8_output_arguments(21),
            ["-Dstdout.encoding=UTF-8", "-Dstderr.encoding=UTF-8"]
        );
        assert_eq!(
            utf8_output_arguments(17),
            ["-Dsun.stdout.encoding=UTF-8", "-Dsun.stderr.encoding=UTF-8"]
        );
    }

    fn program_and_args(command: &Command) -> (String, Vec<String>) {
        let command = command.as_std();
        (
            command.get_program().to_string_lossy().into_owned(),
            command
                .get_args()
                .map(|arg| arg.to_string_lossy().into_owned())
                .collect(),
        )
    }

    #[test]
    fn should_start_java_itself_when_there_is_no_wrapper() {
        let (command, wrapped) = java_command(None, Path::new("/jdk/bin/java"));

        assert!(!wrapped);
        assert_eq!(
            program_and_args(&command),
            ("/jdk/bin/java".to_owned(), Vec::new())
        );
    }

    #[test]
    fn should_put_the_arguments_of_the_wrapper_before_the_java_path() {
        let wrapper = Wrapper {
            program: "env".to_owned(),
            args: vec!["VAR=1".to_owned(), "prime run".to_owned()],
        };

        let (command, is_wrapped) = java_command(Some(&wrapper), Path::new("/jdk/bin/java"));

        assert!(is_wrapped);
        assert_eq!(
            program_and_args(&command),
            (
                "env".to_owned(),
                vec![
                    "VAR=1".to_owned(),
                    "prime run".to_owned(),
                    "/jdk/bin/java".to_owned()
                ]
            )
        );
    }

    #[test]
    fn java_options_variable_is_removed_from_child_environment() {
        let mut command = Command::new("java");
        apply_launch_environment(&mut command, Vec::<(String, String)>::new());
        assert_eq!(env_of(&command, "_JAVA_OPTIONS"), EnvChange::Removed);
    }

    #[test]
    fn instance_variables_are_applied() {
        let mut command = Command::new("java");
        apply_launch_environment(&mut command, [("FOO", "bar")]);
        assert_eq!(env_of(&command, "FOO"), EnvChange::Set("bar".to_string()));
    }

    #[test]
    fn instance_may_set_java_options_explicitly() {
        let mut command = Command::new("java");
        apply_launch_environment(&mut command, [("_JAVA_OPTIONS", "-Xmx1G")]);
        assert_eq!(
            env_of(&command, "_JAVA_OPTIONS"),
            EnvChange::Set("-Xmx1G".to_string())
        );
    }
}
