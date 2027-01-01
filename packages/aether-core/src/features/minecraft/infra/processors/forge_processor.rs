use std::{
    collections::HashMap,
    io::{BufRead, BufReader},
    path::Path,
    sync::Arc,
};

use async_trait::async_trait;
use tokio::process::Command;

use crate::{
    features::{
        events::{ProgressBarId, ProgressService, ProgressServiceExt, ProgressStage},
        java::Java,
        minecraft::{
            GameVersion, MinecraftDomainError, ModLoaderProcessor, ProcessorFailure,
            get_class_paths_jar, get_lib_path, modded, vanilla::VersionInfo,
        },
        settings::LocationInfo,
    },
    processor_rules,
    shared::{
        hash::{HashAlgorithm, infra::hash_file_hex_async},
        io::domain::IoError,
    },
};

pub struct ForgeProcessor<PS: ProgressService> {
    progress_service: Arc<PS>,
    location_info: Arc<LocationInfo>,
}

impl<PS: ProgressService> ForgeProcessor<PS> {
    pub fn new(progress_service: Arc<PS>, location_info: Arc<LocationInfo>) -> Self {
        Self {
            progress_service,
            location_info,
        }
    }

    /// Says which processor is being run, when the caller supplied a progress bar.
    async fn report_running(&self, bar: Option<&ProgressBarId>, current: u32, total: u32) {
        if let Some(bar) = bar {
            self.progress_service
                .set_progress_stage_safe(bar, ProgressStage::ProcessingLoader { current, total })
                .await;
        }
    }

    /// Emits a progress step when the caller supplied a progress bar.
    async fn report_step(&self, bar: Option<&ProgressBarId>, delta: f64) {
        if let Some(bar) = bar {
            self.progress_service
                .emit_progress_safe(bar, delta, None)
                .await;
        }
    }
}

#[async_trait]
impl<PS: ProgressService> ModLoaderProcessor for ForgeProcessor<PS> {
    async fn run(
        &self,
        game_version: GameVersion,
        version_jar: String,
        minecraft_dir: &Path,
        version_info: &mut VersionInfo,
        java_version: &Java,
        loading_bar: Option<&ProgressBarId>,
    ) -> Result<(), MinecraftDomainError> {
        let (Some(processors), Some(data)) =
            (version_info.processors.as_ref(), version_info.data.as_mut())
        else {
            return Ok(());
        };

        let libraries_dir = self.location_info.libraries_dir();
        let client_jar = self.location_info.version_jar_path(&version_jar);

        fill_client_data(
            data,
            &client_jar,
            minecraft_dir,
            &libraries_dir,
            &game_version,
        );

        // The server ones are never run, so they are not counted.
        let client: Vec<_> = processors.iter().filter(|p| runs_on_client(p)).collect();
        let total = u32::try_from(client.len()).unwrap_or(u32::MAX);
        let step = progress_step(client.len());
        for (current, processor) in (1..).zip(client) {
            self.report_running(loading_bar, current, total).await;

            if outputs_ready(processor, data, &libraries_dir).await {
                tracing::debug!(
                    "Skipping forge processor {}: its outputs are in place",
                    processor.jar
                );
            } else {
                execute_processor(processor, data, &libraries_dir, java_version).await?;
            }

            self.report_step(loading_bar, step).await;
        }

        Ok(())
    }
}

/// Fills the well-known Forge data keys; the server side stays empty.
fn fill_client_data(
    data: &mut HashMap<String, modded::SidedDataEntry>,
    client_jar: &Path,
    minecraft_dir: &Path,
    libraries_dir: &Path,
    game_version: &str,
) {
    processor_rules! {
        data;
        "SIDE":
            client => "client",
            server => "";
        "MINECRAFT_JAR":
            client => client_jar.to_string_lossy(),
            server => "";
        "MINECRAFT_VERSION":
            client => game_version,
            server => "";
        "ROOT":
            client => minecraft_dir.to_string_lossy(),
            server => "";
        "LIBRARY_DIR":
            client => libraries_dir.to_string_lossy(),
            server => "";
    }
}

/// Resolves classpath, entry point and arguments of one processor and runs it with java.
async fn execute_processor(
    processor: &modded::Processor,
    data: &HashMap<String, modded::SidedDataEntry>,
    libraries_dir: &Path,
    java_version: &Java,
) -> Result<(), MinecraftDomainError> {
    log::debug!("Running forge processor {}", processor.jar);

    let class_path_entries: Vec<String> = processor
        .classpath
        .iter()
        .chain(std::iter::once(&processor.jar))
        .cloned()
        .collect();
    let class_path = get_class_paths_jar(libraries_dir, &class_path_entries)?;

    let jar_path = get_lib_path(libraries_dir, &processor.jar, false)?;
    let Some(main_class) = get_processor_main_class(jar_path).await? else {
        return Err(MinecraftDomainError::ProcessorFailed {
            reason: ProcessorFailure::MainClassNotFound {
                jar: processor.jar.clone(),
            },
        });
    };

    let args = get_processor_arguments(libraries_dir, &processor.args, data)?;

    let output = build_processor_command(java_version.path(), &class_path, &main_class, &args)
        .output()
        .await
        .map_err(|err| MinecraftDomainError::ProcessorFailed {
            reason: ProcessorFailure::SpawnFailed(IoError::with_path(err, java_version.path())),
        })?;

    if output.status.success() {
        return Ok(());
    }
    Err(MinecraftDomainError::ProcessorFailed {
        reason: ProcessorFailure::Exited {
            code: output.status.code(),
            stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
        },
    })
}

/// `java -cp <class_path> <main_class> <args...>`
fn build_processor_command(
    java_path: &str,
    class_path: &str,
    main_class: &str,
    args: &[String],
) -> Command {
    let mut command = Command::new(java_path);
    // A cancelled install drops the run; the process must not outlive the version lock.
    command
        .args(["-cp", class_path, main_class])
        .args(args)
        .kill_on_drop(true);
    // No console window may flash for a processor.
    #[cfg(windows)]
    command.creation_flags(windows::Win32::System::Threading::CREATE_NO_WINDOW.0);
    command
}

/// A processor without `sides` runs everywhere; otherwise `client` must be listed.
fn runs_on_client(processor: &modded::Processor) -> bool {
    processor
        .sides
        .as_ref()
        .is_none_or(|sides| sides.iter().any(|s| s == "client"))
}

/// Whether every output the processor declares is in place with the sha1 it names, as the Forge
/// installer checks before running one: running it again would only rewrite the same files,
/// which a running game of the version may hold open. A processor that declares none always
/// runs; an output that cannot be resolved or read counts as missing.
async fn outputs_ready(
    processor: &modded::Processor,
    data: &HashMap<String, modded::SidedDataEntry>,
    libraries_dir: &Path,
) -> bool {
    let Some(outputs) = processor
        .outputs
        .as_ref()
        .filter(|outputs| !outputs.is_empty())
    else {
        return false;
    };
    for (path, sha1) in outputs {
        if !output_ready(path, sha1, data, libraries_dir).await {
            return false;
        }
    }
    true
}

/// `path` and `sha1` are resolved as the arguments are: `[coordinates]` or `{DATA}` keys.
async fn output_ready(
    path: &str,
    sha1: &str,
    data: &HashMap<String, modded::SidedDataEntry>,
    libraries_dir: &Path,
) -> bool {
    let resolved = process_argument(libraries_dir, path, data)
        .and_then(|path| Ok((path, process_argument(libraries_dir, sha1, data)?)));
    let (path, expected) = match resolved {
        Ok(resolved) => resolved,
        Err(err) => {
            tracing::debug!("Cannot resolve the forge processor output {path}: {err}");
            return false;
        }
    };
    match hash_file_hex_async(HashAlgorithm::Sha1, &path).await {
        Ok(actual) => actual.eq_ignore_ascii_case(literal(&expected)),
        Err(_) => false,
    }
}

/// A data value in quotes is a literal (a digest); the Forge installer drops the quotes.
fn literal(value: &str) -> &str {
    value
        .strip_prefix('\'')
        .and_then(|rest| rest.strip_suffix('\''))
        .unwrap_or(value)
}

/// Share of the overall progress (in percent) that all processors together may fill.
const PROCESSORS_PROGRESS_SPAN: f64 = 30.0;

/// Progress increment reported after each processor run.
fn progress_step(total_processors: usize) -> f64 {
    #[expect(
        clippy::cast_precision_loss,
        reason = "a count of processors, far below the precision of an f64"
    )]
    let total = total_processors as f64;
    PROCESSORS_PROGRESS_SPAN / total
}

/// Resolves `[group:artifact:version]` to a library path; any other text is returned as is.
fn resolve_library_reference(
    libraries_path: &Path,
    text: &str,
) -> Result<String, MinecraftDomainError> {
    match text
        .strip_prefix('[')
        .and_then(|rest| rest.strip_suffix(']'))
    {
        Some(coordinate) => get_lib_path(libraries_path, coordinate, true),
        None => Ok(text.to_owned()),
    }
}

fn process_argument(
    libraries_path: &Path,
    argument: &str,
    data: &HashMap<String, modded::SidedDataEntry>,
) -> Result<String, MinecraftDomainError> {
    if argument.starts_with('[') && argument.ends_with(']') {
        return resolve_library_reference(libraries_path, argument);
    }

    let mut result = String::with_capacity(argument.len());
    let mut rest = argument;
    while let Some(open) = rest.find('{') {
        result.push_str(&rest[..open]);
        let after_open = &rest[open + 1..];
        let entry = after_open
            .find('}')
            .and_then(|close| data.get(&after_open[..close]).map(|entry| (close, entry)));
        if let Some((close, entry)) = entry {
            result.push_str(&resolve_library_reference(libraries_path, &entry.client)?);
            rest = &after_open[close + 1..];
        } else {
            result.push('{');
            rest = after_open;
        }
    }
    result.push_str(rest);

    if result.contains('{') && result.contains('}') {
        return Err(MinecraftDomainError::ProcessorFailed {
            reason: ProcessorFailure::UnresolvedPlaceholder { argument: result },
        });
    }

    Ok(result)
}

pub(super) fn get_processor_arguments<T: AsRef<str>>(
    libraries_path: &Path,
    arguments: &[T],
    data: &HashMap<String, modded::SidedDataEntry>,
) -> Result<Vec<String>, MinecraftDomainError> {
    arguments
        .iter()
        .map(|argument| process_argument(libraries_path, argument.as_ref(), data))
        .collect()
}

pub(super) async fn get_processor_main_class(
    path: String,
) -> Result<Option<String>, MinecraftDomainError> {
    tokio::task::spawn_blocking(move || read_main_class(&path))
        .await
        .map_err(|err| MinecraftDomainError::ProcessorFailed {
            reason: ProcessorFailure::TaskFailed(std::sync::Arc::new(err)),
        })?
}

fn read_main_class(path: &str) -> Result<Option<String>, MinecraftDomainError> {
    let file = std::fs::File::open(path).map_err(|err| IoError::with_path(err, path))?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|_| MinecraftDomainError::ProcessorFailed {
            reason: ProcessorFailure::CannotReadProcessor {
                path: path.to_owned(),
            },
        })?;
    let manifest = archive.by_name("META-INF/MANIFEST.MF").map_err(|_| {
        MinecraftDomainError::ProcessorFailed {
            reason: ProcessorFailure::CannotReadManifest {
                path: path.to_owned(),
            },
        }
    })?;

    for line in BufReader::new(manifest).lines() {
        let line = line.map_err(|err| IoError::with_path(err, path))?;
        if let Some(value) = line.trim().strip_prefix("Main-Class:") {
            return Ok(Some(value.trim().to_owned()));
        }
    }
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;
    use std::io::Write;

    fn entry(client: &str) -> modded::SidedDataEntry {
        modded::SidedDataEntry {
            client: client.to_string(),
            server: "server-value".to_string(),
        }
    }

    fn data(entries: &[(&str, &str)]) -> HashMap<String, modded::SidedDataEntry> {
        entries
            .iter()
            .map(|(k, v)| ((*k).to_string(), entry(v)))
            .collect()
    }

    fn libs_dir() -> (tempfile::TempDir, std::path::PathBuf) {
        let tmp = tempfile::tempdir().unwrap();
        let libs = tmp.path().join("libraries");
        std::fs::create_dir_all(&libs).unwrap();
        (tmp, libs)
    }

    fn canon(p: &Path) -> String {
        crate::shared::io::infra::canonicalize(p)
            .unwrap()
            .to_string_lossy()
            .to_string()
    }

    fn make_lib(libs: &Path, rel: &str) -> String {
        let p = libs.join(rel);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(&p, b"jar").unwrap();
        canon(&p)
    }

    fn unresolved(err: &MinecraftDomainError) -> bool {
        matches!(
            err,
            MinecraftDomainError::ProcessorFailed {
                reason: ProcessorFailure::UnresolvedPlaceholder { .. }
            }
        )
    }

    // ---- get_processor_arguments ----

    #[test]
    fn client_data_gets_all_known_keys_with_empty_server_side() {
        let mut data = HashMap::new();
        fill_client_data(
            &mut data,
            Path::new("/v/1.20/1.20.jar"),
            Path::new("/mc"),
            Path::new("/libs"),
            "1.20",
        );
        assert_eq!(data.len(), 5);
        assert_eq!(data["SIDE"].client, "client");
        assert_eq!(data["MINECRAFT_VERSION"].client, "1.20");
        assert_eq!(
            data["MINECRAFT_JAR"].client,
            Path::new("/v/1.20/1.20.jar").to_string_lossy()
        );
        assert_eq!(data["ROOT"].client, Path::new("/mc").to_string_lossy());
        assert_eq!(
            data["LIBRARY_DIR"].client,
            Path::new("/libs").to_string_lossy()
        );
        assert!(data.values().all(|entry| entry.server.is_empty()));
    }

    #[test]
    fn processor_command_is_java_cp_main_then_args() {
        let args = vec!["--a".to_string(), "b".to_string()];
        let command = build_processor_command("java", "x.jar;y.jar", "Main", &args);
        let std_command = command.as_std();
        assert_eq!(std_command.get_program(), "java");
        let got: Vec<_> = std_command.get_args().collect();
        assert_eq!(got, ["-cp", "x.jar;y.jar", "Main", "--a", "b"]);
    }

    fn processor_with_sides(sides: Option<&[&str]>) -> modded::Processor {
        modded::Processor {
            jar: "a:b:1".into(),
            classpath: vec![],
            args: vec![],
            outputs: None,
            sides: sides.map(|s| s.iter().map(ToString::to_string).collect()),
        }
    }

    #[rstest]
    #[case::without_sides_runs_on_client(None, true)]
    #[case::with_client_side_runs(Some(&["server", "client"][..]), true)]
    #[case::server_only_is_skipped(Some(&["server"][..]), false)]
    #[case::empty_sides_is_skipped(Some(&[][..]), false)]
    #[case::extract_only_is_skipped(Some(&["extract"][..]), false)]
    fn processor_runs_on_client_by_sides(#[case] sides: Option<&[&str]>, #[case] expected: bool) {
        assert_eq!(runs_on_client(&processor_with_sides(sides)), expected);
    }

    #[test]
    fn progress_step_splits_thirty_percent_evenly() {
        assert_eq!(progress_step(1), 30.0);
        assert_eq!(progress_step(3), 10.0);
        assert!((progress_step(7) * 7.0 - 30.0).abs() < 1e-9);
    }

    #[rstest]
    #[case::empty_list_gives_empty_vec(&[], &[], &[])]
    #[case::plain_values_pass_through_in_order(
        &["--task", "MERGE_MAPPING", "--debug", ""],
        &[("SIDE", "client")],
        &["--task", "MERGE_MAPPING", "--debug", ""]
    )]
    #[case::unbalanced_bracket_is_plain_text(
        &["[g:a:1", "g:a:1]"],
        &[],
        &["[g:a:1", "g:a:1]"]
    )]
    #[case::key_placeholder_uses_client_value(
        &["{SIDE}", "{MINECRAFT_VERSION}"],
        &[("SIDE", "client"), ("MINECRAFT_VERSION", "1.20.1")],
        &["client", "1.20.1"]
    )]
    #[case::key_placeholder_inside_composite_value(
        &["{ROOT}/libraries/", "--in={ROOT}/a/{NAME}.txt"],
        &[("ROOT", "/game"), ("NAME", "x")],
        &["/game/libraries/", "--in=/game/a/x.txt"]
    )]
    #[case::repeated_placeholder_is_replaced_everywhere(&["{A}-{A}"], &[("A", "z")], &["z-z"])]
    #[case::data_value_with_unbalanced_bracket_is_literal(
        &["{M}"],
        &[("M", "[not-closed")],
        &["[not-closed"]
    )]
    // An invalid library reference in an unused entry must not matter
    #[case::unused_data_entries_are_not_resolved(
        &["--plain"],
        &[("BAD", "[broken]")],
        &["--plain"]
    )]
    #[case::use_client_side_only(&["{K}"], &[("K", "c")], &["c"])]
    fn processor_arguments_are_resolved(
        #[case] args: &[&str],
        #[case] entries: &[(&str, &str)],
        #[case] expected: &[&str],
    ) {
        let (_t, libs) = libs_dir();
        let out = get_processor_arguments(&libs, args, &data(entries)).unwrap();
        assert_eq!(out, expected);
    }

    #[rstest]
    #[case::bracket_form_resolves_existing_library(
        "net/minecraftforge/forge/1.20-47/forge-1.20-47-client.jar",
        "[net.minecraftforge:forge:1.20-47:client]"
    )]
    #[case::bracket_form_supports_extension(
        "de/oceanlabs/mcp/mcp_config/1.20/mcp_config-1.20.zip",
        "[de.oceanlabs.mcp:mcp_config:1.20@zip]"
    )]
    fn processor_arguments_bracket_form_resolves_library(
        #[case] rel_path: &str,
        #[case] arg: &str,
    ) {
        let (_t, libs) = libs_dir();
        let path = make_lib(&libs, rel_path);
        let out = get_processor_arguments(&libs, &[arg], &data(&[])).unwrap();
        assert_eq!(out, vec![path]);
    }

    #[rstest]
    #[case::bracket_form(&["[g:a:1]"], &[])]
    #[case::data_value_in_brackets(&["{M}"], &[("M", "[g:a:1]")])]
    fn processor_arguments_missing_library_gives_uncanonicalized_path(
        #[case] args: &[&str],
        #[case] entries: &[(&str, &str)],
    ) {
        let (_t, libs) = libs_dir();
        let out = get_processor_arguments(&libs, args, &data(entries)).unwrap();
        let mut expected = libs.clone();
        expected.push("g/a/1/a-1.jar");
        assert_eq!(out, vec![expected.to_string_lossy().to_string()]);
    }

    #[rstest]
    #[case::bracket_form(&["[broken]"], &[])]
    #[case::data_value(&["{M}"], &[("M", "[broken]")])]
    fn processor_arguments_invalid_library_coordinate_fails(
        #[case] args: &[&str],
        #[case] entries: &[(&str, &str)],
    ) {
        let (_t, libs) = libs_dir();
        let err = get_processor_arguments(&libs, args, &data(entries)).unwrap_err();
        assert!(matches!(err, MinecraftDomainError::ParseFailed { .. }));
    }

    #[test]
    fn processor_arguments_data_value_in_brackets_resolves_library() {
        let (_t, libs) = libs_dir();
        let path = make_lib(&libs, "g/a/1/a-1.jar");
        let out = get_processor_arguments(
            &libs,
            &["{MAPPINGS}", "--out={MAPPINGS}"],
            &data(&[("MAPPINGS", "[g:a:1]")]),
        )
        .unwrap();
        assert_eq!(out, vec![path.clone(), format!("--out={path}")]);
    }

    #[rstest]
    #[case::unknown_placeholder(&["{UNKNOWN}"], &[("SIDE", "client")])]
    #[case::braces_coming_from_data_values(&["{A}"], &[("A", "{B}")])]
    #[case::error_in_any_argument_fails_whole_call(&["ok", "{NOPE}", "ok2"], &[])]
    fn processor_arguments_unresolved_placeholder_fails(
        #[case] args: &[&str],
        #[case] entries: &[(&str, &str)],
    ) {
        let (_t, libs) = libs_dir();
        let err = get_processor_arguments(&libs, args, &data(entries)).unwrap_err();
        assert!(unresolved(&err));
    }

    #[test]
    fn processor_arguments_message_contains_partially_resolved_argument() {
        let (_t, libs) = libs_dir();
        let err = get_processor_arguments(&libs, &["{A}/{B}"], &data(&[("A", "x")])).unwrap_err();
        assert!(matches!(
            err,
            MinecraftDomainError::ProcessorFailed {
                reason: ProcessorFailure::UnresolvedPlaceholder { ref argument }
            } if argument.ends_with("x/{B}")
        ));
    }

    #[test]
    fn processor_arguments_any_brace_pair_after_substitution_fails() {
        let (_t, libs) = libs_dir();
        for arg in ["{}", "a{b", "a}b{c", "json={\"k\":1}"] {
            let res = get_processor_arguments(&libs, &[arg], &data(&[]));
            if arg == "a{b" {
                // only an opening brace: nothing to complain about
                assert_eq!(res.unwrap(), vec!["a{b"]);
            } else {
                assert!(unresolved(&res.unwrap_err()), "arg {arg}");
            }
        }
    }

    // ---- get_processor_main_class ----

    fn write_jar(dir: &Path, name: &str, manifest: Option<&str>) -> String {
        let path = dir.join(name);
        let file = std::fs::File::create(&path).unwrap();
        let mut zip = zip::ZipWriter::new(file);
        let opts = zip::write::SimpleFileOptions::default();
        if let Some(m) = manifest {
            zip.start_file("META-INF/MANIFEST.MF", opts).unwrap();
            zip.write_all(m.as_bytes()).unwrap();
        } else {
            zip.start_file("other.txt", opts).unwrap();
            zip.write_all(b"x").unwrap();
        }
        zip.finish().unwrap();
        path.to_string_lossy().to_string()
    }

    #[rstest]
    #[case::read_from_manifest(
        "Manifest-Version: 1.0\r\nMain-Class: net.example.Main\r\nCreated-By: x\r\n",
        Some("net.example.Main")
    )]
    #[case::value_is_trimmed("Main-Class:    a.B   \n", Some("a.B"))]
    #[case::first_occurrence_wins("Main-Class: first\nMain-Class: second\n", Some("first"))]
    #[case::absent_gives_none("Manifest-Version: 1.0\n", None)]
    #[case::key_is_case_sensitive("main-class: a.B\n", None)]
    #[tokio::test]
    async fn main_class_is_read_from_manifest(
        #[case] manifest: &str,
        #[case] expected: Option<&str>,
    ) {
        let tmp = tempfile::tempdir().unwrap();
        let jar = write_jar(tmp.path(), "a.jar", Some(manifest));
        assert_eq!(
            get_processor_main_class(jar).await.unwrap(),
            expected.map(str::to_string)
        );
    }

    #[tokio::test]
    async fn main_class_missing_manifest_is_processor_error() {
        let tmp = tempfile::tempdir().unwrap();
        let jar = write_jar(tmp.path(), "a.jar", None);
        let err = get_processor_main_class(jar).await.unwrap_err();
        assert!(matches!(
            err,
            MinecraftDomainError::ProcessorFailed {
                reason: ProcessorFailure::CannotReadManifest { .. }
            }
        ));
    }

    #[tokio::test]
    async fn main_class_not_a_zip_is_processor_error() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("bad.jar");
        std::fs::write(&path, b"not a zip").unwrap();
        let err = get_processor_main_class(path.to_string_lossy().to_string())
            .await
            .unwrap_err();
        assert!(matches!(
            err,
            MinecraftDomainError::ProcessorFailed {
                reason: ProcessorFailure::CannotReadProcessor { .. }
            }
        ));
    }

    #[tokio::test]
    async fn main_class_missing_file_is_error() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("missing.jar");
        let result = get_processor_main_class(path.to_string_lossy().to_string()).await;
        assert!(
            matches!(result, Err(MinecraftDomainError::StorageFailure { .. })),
            "{result:?}"
        );
    }

    // ---- skipping the processors whose outputs are in place ----

    const PROCESSOR_JAR: &str = "com.example:processor:1.0";
    const SLIM: &str = "net.minecraft:client:1.20.1-1:slim";
    const SLIM_BODY: &[u8] = b"slim client";
    const EXTRA: &str = "net.minecraft:client:1.20.1-1:extra";
    const EXTRA_BODY: &[u8] = b"extra client";

    type Progress = crate::features::events::ProgressServiceImpl<
        crate::features::events::infra::InMemoryProgressBarStorage,
    >;

    /// A game directory with the processor's jar in place, and a Java that is not there: a
    /// processor that is run fails to start, one that is skipped does not.
    struct Install {
        processor: ForgeProcessor<Progress>,
        progress: Arc<Progress>,
        storage: Arc<crate::features::events::infra::InMemoryProgressBarStorage>,
        location_info: Arc<LocationInfo>,
        java: Java,
        _temp: tempfile::TempDir,
    }

    fn install() -> Install {
        let temp = tempfile::tempdir().unwrap();
        let location_info = Arc::new(LocationInfo::new(
            temp.path().join("settings"),
            temp.path().to_path_buf(),
        ));
        let libraries = location_info.libraries_dir();
        let jar_dir = libraries.join("com/example/processor/1.0");
        std::fs::create_dir_all(&jar_dir).unwrap();
        write_jar(&jar_dir, "processor-1.0.jar", Some("Main-Class: a.Main\n"));
        let storage =
            Arc::new(crate::features::events::infra::InMemoryProgressBarStorage::default());
        let progress = Arc::new(Progress::new(
            Arc::new(crate::features::events::test_support::NoOpEmitter),
            storage.clone(),
        ));
        let java_path = temp.path().join("no-java").join("java");
        let java = Java::new(
            17,
            "17".to_owned(),
            "x86_64".to_owned(),
            crate::features::java::JavaPath::parse(&java_path.to_string_lossy()).unwrap(),
        );
        Install {
            processor: ForgeProcessor::new(progress.clone(), location_info.clone()),
            progress,
            storage,
            location_info,
            java,
            _temp: temp,
        }
    }

    impl Install {
        /// Put `body` where the library `coordinates` goes.
        fn put(&self, coordinates: &str, body: &[u8]) {
            let path = self
                .location_info
                .libraries_dir()
                .join(daedalus::get_path_from_artifact(coordinates).unwrap());
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, body).unwrap();
        }

        /// Run a version whose one processor declares `outputs` and runs on `sides`, with the
        /// data of a Forge profile: the outputs by coordinates, their digests as literals.
        async fn run(
            &self,
            outputs: Option<serde_json::Value>,
            sides: Option<&[&str]>,
        ) -> Result<(), MinecraftDomainError> {
            let mut processor = serde_json::json!({
                "jar": PROCESSOR_JAR, "classpath": [], "args": ["--slim", "{MC_SLIM}"]
            });
            if let Some(outputs) = outputs {
                processor["outputs"] = outputs;
            }
            if let Some(sides) = sides {
                processor["sides"] = sides.into();
            }
            self.run_processors(vec![processor], None).await
        }

        async fn run_processors(
            &self,
            processors: Vec<serde_json::Value>,
            bar: Option<&ProgressBarId>,
        ) -> Result<(), MinecraftDomainError> {
            let digest = |body: &[u8]| format!("'{}'", sha1_smol::Sha1::from(body).hexdigest());
            let mut version_info: VersionInfo = serde_json::from_value(serde_json::json!({
                "assetIndex": { "id": "1", "sha1": "0", "size": 1, "totalSize": 1, "url": "" },
                "assets": "1",
                "downloads": {},
                "id": "1.20.1-forge-1",
                "javaVersion": null,
                "libraries": [],
                "mainClass": "Main",
                "minimumLauncherVersion": 1,
                "releaseTime": "2020-01-01T00:00:00Z",
                "time": "2020-01-01T00:00:00Z",
                "type": "release",
                "data": {
                    "MC_SLIM": { "client": format!("[{SLIM}]"), "server": "" },
                    "MC_SLIM_SHA": { "client": digest(SLIM_BODY), "server": "" },
                    "MC_EXTRA": { "client": format!("[{EXTRA}]"), "server": "" },
                    "MC_EXTRA_SHA": { "client": digest(EXTRA_BODY), "server": "" },
                },
                "processors": processors,
            }))
            .unwrap();
            let minecraft_dir = self.location_info.libraries_dir();
            self.processor
                .run(
                    GameVersion::from_static("1.20.1"),
                    "1.20.1-forge-1".to_owned(),
                    minecraft_dir.parent().unwrap(),
                    &mut version_info,
                    &self.java,
                    bar,
                )
                .await
        }
    }

    #[tokio::test]
    async fn should_keep_the_processor_count_on_the_bar_when_processors_run() {
        use crate::features::events::{ProgressBarStorage, ProgressEventType};

        let install = install();
        install.put(SLIM, SLIM_BODY);
        let processor = |side: &str| {
            serde_json::json!({
                "jar": PROCESSOR_JAR, "classpath": [], "args": [], "sides": [side],
                "outputs": { "{MC_SLIM}": "{MC_SLIM_SHA}" },
            })
        };
        let bar = install
            .progress
            .init_progress(
                ProgressEventType::JavaDownload { version: 17 },
                100.0,
                ProgressStage::Downloading,
            )
            .await
            .unwrap();

        install
            .run_processors(
                vec![
                    processor("client"),
                    processor("server"),
                    processor("client"),
                ],
                Some(&bar),
            )
            .await
            .unwrap();

        let shown = install.storage.get(bar.id).await.unwrap().stage;
        assert_eq!(
            shown,
            ProgressStage::ProcessingLoader {
                current: 2,
                total: 2
            }
        );
    }

    fn slim_and_extra() -> serde_json::Value {
        serde_json::json!({ "{MC_SLIM}": "{MC_SLIM_SHA}", "{MC_EXTRA}": "{MC_EXTRA_SHA}" })
    }

    fn ran(result: &Result<(), MinecraftDomainError>) -> bool {
        matches!(
            result,
            Err(MinecraftDomainError::ProcessorFailed {
                reason: ProcessorFailure::SpawnFailed(_)
            })
        )
    }

    #[tokio::test]
    async fn should_skip_a_processor_when_its_outputs_are_in_place_with_their_digests() {
        let install = install();
        install.put(SLIM, SLIM_BODY);
        install.put(EXTRA, EXTRA_BODY);

        let result = install
            .run(Some(slim_and_extra()), Some(&["client"][..]))
            .await;

        assert!(result.is_ok(), "{result:?}");
    }

    #[tokio::test]
    async fn should_skip_a_processor_when_its_outputs_are_named_by_coordinates_and_digests() {
        let install = install();
        install.put(SLIM, SLIM_BODY);
        let digest = sha1_smol::Sha1::from(SLIM_BODY).hexdigest().to_uppercase();

        let result = install
            .run(
                Some(serde_json::json!({ format!("[{SLIM}]"): digest })),
                None,
            )
            .await;

        assert!(result.is_ok(), "{result:?}");
    }

    #[tokio::test]
    async fn should_run_a_processor_when_one_of_its_outputs_is_missing() {
        let install = install();
        install.put(SLIM, SLIM_BODY);

        let result = install
            .run(Some(slim_and_extra()), Some(&["client"][..]))
            .await;

        assert!(ran(&result), "{result:?}");
    }

    #[tokio::test]
    async fn should_run_a_processor_when_the_digest_of_an_output_differs() {
        let install = install();
        install.put(SLIM, SLIM_BODY);
        install.put(EXTRA, b"half-written extra");

        let result = install
            .run(Some(slim_and_extra()), Some(&["client"][..]))
            .await;

        assert!(ran(&result), "{result:?}");
    }

    #[rstest]
    #[case::no_outputs(None)]
    #[case::empty_outputs(Some(serde_json::json!({})))]
    #[case::unknown_digest_key(Some(serde_json::json!({ "{MC_SLIM}": "{NO_SUCH_SHA}" })))]
    #[tokio::test]
    async fn should_run_a_processor_when_its_outputs_cannot_be_checked(
        #[case] outputs: Option<serde_json::Value>,
    ) {
        let install = install();
        install.put(SLIM, SLIM_BODY);
        install.put(EXTRA, EXTRA_BODY);

        let result = install.run(outputs, None).await;

        assert!(ran(&result), "{result:?}");
    }

    #[tokio::test]
    async fn should_not_run_a_server_processor_when_its_outputs_are_missing() {
        let install = install();

        let result = install
            .run(Some(slim_and_extra()), Some(&["server"][..]))
            .await;

        assert!(result.is_ok(), "{result:?}");
    }
}
