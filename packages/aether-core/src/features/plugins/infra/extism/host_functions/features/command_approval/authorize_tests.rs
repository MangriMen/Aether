//! `authorize_command` as a whole: a real jar in a real cache folder, a stored approval, and an
//! approver that answers as the test says.

use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use async_trait::async_trait;
use rstest::rstest;
use uuid::Uuid;

use super::super::command_files::write_archive;
use super::*;
use crate::features::{
    events::test_support::NoOpEmitter,
    instance::{InstanceGame, InstanceId},
    minecraft::{GameVersion, ModLoader},
    plugins::{
        CommandApprovalAnswer, PendingCommandApproval, PendingCommandApprovals,
        PluginInternalEvent, PluginSettingsStorage as SettingsStorage, infra::PluginSettingsV1,
        test_support::calling_plugin,
    },
};
use crate::shared::{
    io::IoError,
    limits::{MAX_APPROVED_COMMAND_BYTES, MAX_APPROVED_COMMAND_FILES},
};
use crate::test_support::link_dir;

const WASM: &str = "wasm-hash-1";

fn plugin() -> PluginId {
    PluginId::try_from("packwiz").unwrap()
}

/// Answers every question with `answer` and remembers what was asked. `before_answer` runs
/// while the user is "still deciding".
struct ScriptedApprover {
    answer: Result<CommandGrant, CommandApprovalRefusal>,
    asked: Mutex<Vec<CommandApprovalRequest>>,
    before_answer: Mutex<Option<Box<dyn FnOnce() + Send>>>,
}

impl ScriptedApprover {
    fn new(answer: Result<CommandGrant, CommandApprovalRefusal>) -> Self {
        Self {
            answer,
            asked: Mutex::default(),
            before_answer: Mutex::default(),
        }
    }

    fn asked(&self) -> Vec<CommandApprovalRequest> {
        self.asked.lock().unwrap().clone()
    }
}

#[async_trait]
impl CommandApprover for ScriptedApprover {
    async fn request(
        &self,
        request: CommandApprovalRequest,
    ) -> Result<CommandGrant, CommandApprovalRefusal> {
        self.asked.lock().unwrap().push(request);
        if let Some(hook) = self.before_answer.lock().unwrap().take() {
            hook();
        }
        self.answer
    }

    fn pending(&self) -> Vec<PendingCommandApproval> {
        vec![]
    }

    fn answer(&self, _id: Uuid, _answer: CommandApprovalAnswer) -> Result<(), PluginError> {
        Ok(())
    }

    fn cancel_plugin(&self, _plugin_id: &PluginId) -> bool {
        false
    }

    fn forget_denials(&self, _plugin_id: &PluginId) {}
}

#[derive(Default)]
struct MemorySettings {
    stored: Mutex<Option<PluginSettings>>,
    unreadable: bool,
    refuses_saves: bool,
}

#[async_trait]
impl SettingsStorage for MemorySettings {
    async fn get(&self, _plugin_id: &PluginId) -> Result<Option<PluginSettings>, PluginError> {
        if self.unreadable {
            return Err(PluginError::Storage(IoError::DeserializationError(
                "broken".into(),
            )));
        }
        Ok(self.stored.lock().unwrap().clone())
    }

    async fn upsert(
        &self,
        _plugin_id: &PluginId,
        settings: &PluginSettings,
    ) -> Result<(), PluginError> {
        if self.refuses_saves {
            return Err(PluginError::Storage(IoError::DeserializationError(
                "read-only".into(),
            )));
        }
        *self.stored.lock().unwrap() = Some(settings.clone());
        Ok(())
    }
}

struct Fixture {
    _root: tempfile::TempDir,
    data_dir: PathBuf,
    location: LocationInfo,
    registry: PluginRegistry,
    settings: MemorySettings,
    java: String,
    work_dir: PathBuf,
}

impl Fixture {
    fn new() -> Self {
        Self::with_data_folder("config")
    }

    fn with_data_folder(name: &str) -> Self {
        let root = tempfile::tempdir().unwrap();
        // As the core resolves every path of a command.
        let data_dir = crate::shared::io::infra::canonicalize(root.path())
            .unwrap()
            .join(name);
        let location = LocationInfo::new(root.path().join("settings"), data_dir.clone());
        // The plugin's cache folder is a mount: a path in it resolves only once it exists.
        std::fs::create_dir_all(data_dir.join("cache/plugins/packwiz")).unwrap();
        let work_dir = data_dir.join("instances/pack");
        std::fs::create_dir_all(&work_dir).unwrap();
        Self {
            _root: root,
            data_dir,
            location,
            registry: PluginRegistry::new(Arc::new(NoOpEmitter)),
            settings: MemorySettings::default(),
            java: "java".to_owned(),
            work_dir,
        }
    }

    /// Where `#/cache/<name>` is on disk. The file need not exist yet, so the path is built
    /// rather than resolved.
    fn host_path(&self, name: &str) -> PathBuf {
        self.data_dir.join("cache/plugins/packwiz").join(name)
    }

    fn write_jar(&self, name: &str, manifest: &str) -> PathBuf {
        let host = self.host_path(name);
        write_archive(&host, &[("META-INF/MANIFEST.MF", manifest)]);
        host
    }

    /// Writes `#/cache/<name>`, or a file named from the working folder.
    fn write_file(&self, name: &str, body: &str) -> PathBuf {
        let host = match name.strip_prefix("#/cache/") {
            Some(name) => self.host_path(name),
            None => self.work_dir.join(name),
        };
        std::fs::create_dir_all(host.parent().unwrap()).unwrap();
        std::fs::write(&host, body).unwrap();
        host
    }

    /// How many questions the same command raises when "always" is the answer to each, `change`
    /// being made after it ran twice.
    async fn questions_around(&mut self, args: &[&str], change: impl FnOnce(&mut Self)) -> usize {
        let approver = ScriptedApprover::new(Ok(CommandGrant::Always));
        self.authorize(&approver, WASM, args).await.unwrap();
        self.authorize(&approver, WASM, args).await.unwrap();
        assert_eq!(approver.asked().len(), 1, "nothing has changed yet");

        change(self);
        self.authorize(&approver, WASM, args).await.unwrap();
        approver.asked().len()
    }

    /// Why "always" is not offered for the command, which is asked about each time and never
    /// saved.
    async fn once_only_reason(&self, args: &[&str]) -> OnceOnlyReason {
        // An approver that wrongly grants "always" must not get it kept.
        let approver = ScriptedApprover::new(Ok(CommandGrant::Always));
        self.authorize(&approver, WASM, args).await.unwrap();
        self.authorize(&approver, WASM, args).await.unwrap();

        let asked = approver.asked();
        assert_eq!(asked.len(), 2, "{args:?} must be asked about every time");
        assert!(self.stored_approvals().is_empty());
        asked[0].always.clone().unwrap_err()
    }

    fn stored_approvals(&self) -> Vec<CommandApproval> {
        self.settings
            .stored
            .lock()
            .unwrap()
            .clone()
            .map_or_default(|settings| settings.command_approvals)
    }

    async fn authorize(
        &self,
        approver: &dyn CommandApprover,
        wasm: &str,
        args: &[&str],
    ) -> Result<(), PluginError> {
        let command = CommandDto {
            program: "java".into(),
            args: args.iter().map(|arg| (*arg).to_owned()).collect(),
            current_dir: Some("#/instances/pack".into()),
        };
        let to_host = |arg: &String| {
            arg.strip_prefix('#')
                .and_then(|path| PluginPath::parse(path).ok())
                .and_then(|path| {
                    plugin_utils::resolve_plugin_path(
                        &self.location,
                        &plugin(),
                        &path,
                        MountSet::ALL,
                    )
                    .ok()
                })
                .map_or_else(|| arg.clone(), |path| path.to_string_lossy().into_owned())
        };
        let host_command = SerializableCommand {
            program: self.java.clone(),
            args: command.args.iter().map(to_host).collect(),
            current_dir: Some(self.work_dir.clone()),
            env: None,
        };
        authorize_command(
            &plugin(),
            wasm,
            &command,
            &host_command,
            &CommandAuthority {
                approver,
                settings: &self.settings,
                registry: &self.registry,
                location_info: &self.location,
            },
        )
        .await
    }
}

const PLAIN: &str = "Manifest-Version: 1.0\r\n\r\n";
const WITH_CLASS_PATH: &str = "Manifest-Version: 1.0\r\nClass-Path: other.jar\r\n\r\n";

fn refused_with(result: Result<(), PluginError>) -> CommandApprovalRefusal {
    match result {
        Err(PluginError::CommandNotApproved { reason, .. }) => reason,
        other => panic!("expected a refusal, got {other:?}"),
    }
}

#[tokio::test]
async fn should_run_the_command_once_without_saving_when_the_user_allows_it_once() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Once));
    let args = ["-jar", "#/cache/a.jar"];

    fixture.authorize(&approver, WASM, &args).await.unwrap();
    fixture.authorize(&approver, WASM, &args).await.unwrap();

    assert_eq!(approver.asked().len(), 2);
    assert!(fixture.stored_approvals().is_empty());
}

#[tokio::test]
async fn should_ask_again_when_an_argument_differs_from_the_approved_ones() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));
    let args = ["-jar", "#/cache/a.jar", "--any", "thing"];

    fixture.authorize(&approver, WASM, &args).await.unwrap();
    fixture.authorize(&approver, WASM, &args).await.unwrap();

    assert_eq!(approver.asked().len(), 1, "the same run is not asked about");
    let saved = fixture.stored_approvals();
    assert_eq!(saved.len(), 1);
    assert_eq!(saved[0].plugin_sha256, WASM);
    assert_eq!(Path::new(&saved[0].current_dir), fixture.work_dir);

    for (asked, other) in [
        (2, &["-jar", "#/cache/a.jar", "--any", "other"][..]),
        // The same text, parted in another place.
        (3, &["-jar", "#/cache/a.jar", "--anyt", "hing"][..]),
        (4, &["-jar", "#/cache/a.jar", "--any"][..]),
    ] {
        fixture.authorize(&approver, WASM, other).await.unwrap();
        let questions = approver.asked();
        assert_eq!(questions.len(), asked, "{other:?}");
        assert_eq!(questions[asked - 1].always, Ok(()), "{other:?}");
    }
}

#[tokio::test]
async fn should_ask_again_when_the_working_folder_differs() {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar"], |fixture| {
            fixture.work_dir = fixture.data_dir.join("instances/other");
            std::fs::create_dir_all(&fixture.work_dir).unwrap();
        })
        .await;

    assert_eq!(asked, 2);
}

#[tokio::test]
async fn should_ask_again_when_the_java_differs() {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar"], |fixture| {
            fixture.java = "other-java".to_owned();
        })
        .await;

    assert_eq!(asked, 2);
}

#[rstest]
#[case::in_the_cache("#/cache/x", "#/cache/x")]
#[case::named_like_an_option("--evil", "--evil")]
#[case::named_like_a_short_option("-j", "-j")]
#[case::named_like_an_option_with_a_value("--a=b", "--a=b")]
#[case::value_of_an_option("--a=lib/x.jar", "lib/x.jar")]
#[case::path("lib/x.jar", "lib/x.jar")]
#[cfg_attr(unix, case::named_like_a_url("https://x/y.jar", "https:/x/y.jar"))]
#[tokio::test]
async fn should_ask_again_when_a_file_named_in_the_arguments_changed(
    #[case] argument: &str,
    #[case] file: &str,
) {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    fixture.write_file(file, "before");

    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar", argument], |fixture| {
            fixture.write_file(file, "after!");
        })
        .await;

    assert_eq!(asked, 2);
}

/// `packwiz-bootstrap` loads this very file, so a plugin could have its own code run by changing it.
#[tokio::test]
async fn should_ask_again_when_a_jar_in_the_working_folder_changed() {
    for name in [
        "packwiz-installer.jar",
        "TOOL.JAR",
        "x.dll",
        "x.dylib",
        "x.jnilib",
    ] {
        let mut fixture = Fixture::new();
        fixture.write_jar("a.jar", PLAIN);
        fixture.write_file(name, "before");

        let asked = fixture
            .questions_around(&["-jar", "#/cache/a.jar"], |fixture| {
                fixture.write_file(name, "after!");
            })
            .await;

        assert_eq!(asked, 2, "{name}");
    }
}

#[tokio::test]
async fn should_ask_again_when_a_jar_appears_in_the_working_folder() {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar"], |fixture| {
            fixture.write_file("packwiz-installer.jar", "new");
        })
        .await;

    assert_eq!(asked, 2);
}

#[tokio::test]
async fn should_ask_again_when_a_missing_argument_file_appears() {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar", "lib/x.bin"], |fixture| {
            fixture.write_file("lib/x.bin", "new");
        })
        .await;

    assert_eq!(asked, 2);
}

#[tokio::test]
async fn should_not_ask_again_when_other_files_in_the_working_folder_changed() {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    fixture.write_file("packwiz.json", "1");

    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar"], |fixture| {
            fixture.write_file("packwiz.json", "2");
            fixture.write_file("mods/new.jar", "installed by the program");
        })
        .await;

    assert_eq!(asked, 1);
}

#[rstest]
#[case::plain("https://example.com/pack.toml")]
#[case::other_case("HTTPS://example.com/pack.toml?t=1%20&b=*")]
#[case::long_token(&format!("https://example.com/{}/pack.toml", "a".repeat(300)))]
#[case::value("--url=https://example.com/pack.toml")]
#[tokio::test]
async fn should_not_ask_again_when_an_argument_is_a_url(#[case] url: &str) {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    let asked = fixture
        .questions_around(
            &["-jar", "#/cache/a.jar", "--bootstrap-no-update", url],
            |_| {},
        )
        .await;

    assert_eq!(asked, 1);
}

#[tokio::test]
async fn should_offer_always_when_the_data_folder_has_a_comma() {
    let mut fixture = Fixture::with_data_folder("games, mine");
    fixture.write_jar("a.jar", PLAIN);
    fixture.write_file("#/cache/x", "x");
    fixture.write_file("#/cache/a,b", "x");

    assert_eq!(
        fixture
            .once_only_reason(&["-jar", "#/cache/a.jar", "#/cache/a,b"])
            .await,
        OnceOnlyReason::UncheckedArgument
    );
    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar", "#/cache/x"], |_| {})
        .await;
    assert_eq!(asked, 1);
}

#[tokio::test]
async fn should_not_write_the_arguments_when_an_approval_is_saved() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));

    fixture
        .authorize(
            &approver,
            WASM,
            &["-jar", "#/cache/a.jar", "https://x/pack.toml?token=secret"],
        )
        .await
        .unwrap();

    let saved = fixture.settings.stored.lock().unwrap().clone().unwrap();
    let text = toml::to_string(&PluginSettingsV1::from(saved)).unwrap();
    assert!(text.contains("commandSha256"), "{text}");
    assert!(!text.contains("secret"), "{text}");
}

#[tokio::test]
async fn should_ask_every_time_when_a_decoy_file_is_named_like_a_list() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    fixture.write_file("a.bin,b.bin", "harmless");

    assert_eq!(
        fixture
            .once_only_reason(&["-jar", "#/cache/a.jar", "a.bin,b.bin"])
            .await,
        OnceOnlyReason::UncheckedArgument
    );
}

#[tokio::test]
async fn should_ask_every_time_when_a_missing_argument_looks_like_a_list() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    fixture.write_file("lib/a.bin", "a");

    assert_eq!(
        fixture
            .once_only_reason(&["-jar", "#/cache/a.jar", "lib/a.bin lib/b.bin"])
            .await,
        OnceOnlyReason::UncheckedArgument
    );
}

#[tokio::test]
async fn should_ask_every_time_when_an_argument_is_a_folder() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    for folder in ["#/instances/pack", "#/cache", ".", "--dir=.."] {
        assert_eq!(
            fixture
                .once_only_reason(&["-jar", "#/cache/a.jar", folder])
                .await,
            OnceOnlyReason::UncheckedArgument,
            "{folder}"
        );
    }
}

/// U+20000 is a letter no Windows code page but UTF-8 has: Java gets `??.dat`, a pattern.
#[cfg(windows)]
#[tokio::test]
async fn should_ask_every_time_when_java_would_get_an_argument_changed() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    for argument in [
        "\u{20000}.dat",
        "--a=\u{20000}.dat",
        "https://x/\u{20000}",
        "#/cache/\u{20000}.dat",
    ] {
        assert_eq!(
            fixture
                .once_only_reason(&["-jar", "#/cache/a.jar", argument])
                .await,
            OnceOnlyReason::UncheckedArgument,
            "{argument}"
        );
    }
}

#[cfg(windows)]
#[tokio::test]
async fn should_not_show_the_jar_as_checked_when_java_would_get_its_name_changed() {
    let fixture = Fixture::new();
    fixture.write_jar("\u{20000}.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));

    fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/\u{20000}.jar"])
        .await
        .unwrap();

    let asked = approver.asked();
    assert!(asked[0].jar.is_none());
    assert_eq!(asked[0].always, Err(OnceOnlyReason::JarUnreadable));
    assert!(fixture.stored_approvals().is_empty());
}

#[tokio::test]
async fn should_ask_every_time_when_a_folder_is_named_like_a_jar() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    std::fs::create_dir(fixture.work_dir.join("packwiz-installer.jar")).unwrap();

    assert_eq!(
        fixture.once_only_reason(&["-jar", "#/cache/a.jar"]).await,
        OnceOnlyReason::UncheckedFiles
    );
}

#[rstest]
#[case::class_path("META-INF/MANIFEST.MF", WITH_CLASS_PATH)]
#[case::agent(
    "META-INF/MANIFEST.MF",
    "Manifest-Version: 1.0\r\nLauncher-Agent-Class: a.B\r\n\r\n"
)]
#[case::boot_class_path(
    "META-INF/MANIFEST.MF",
    "Manifest-Version: 1.0\r\nBoot-Class-Path: x.jar\r\n\r\n"
)]
#[case::index("META-INF/index.list", "JarIndex-Version: 1.0\n\nx.jar\na\n")]
#[tokio::test]
async fn should_ask_every_time_when_a_loaded_jar_names_other_jars(
    #[case] entry: &str,
    #[case] body: &str,
) {
    let mut entries = vec![(entry, body)];
    if entry != "META-INF/MANIFEST.MF" {
        entries.push(("META-INF/MANIFEST.MF", PLAIN));
    }

    // The jar that is started, and one that is only named, without an extension at that.
    let fixture = Fixture::new();
    write_archive(&fixture.host_path("a.jar"), &entries);
    assert_eq!(
        fixture.once_only_reason(&["-jar", "#/cache/a.jar"]).await,
        OnceOnlyReason::JarHasClassPath
    );

    fixture.write_jar("a.jar", PLAIN);
    write_archive(&fixture.host_path("blob"), &entries);
    assert_eq!(
        fixture
            .once_only_reason(&["-jar", "#/cache/a.jar", "#/cache/blob"])
            .await,
        OnceOnlyReason::JarHasClassPath
    );
}

#[tokio::test]
async fn should_ask_every_time_when_a_loaded_archive_cannot_be_read() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    fixture.write_file("#/cache/blob", "PK, but no archive");

    assert_eq!(
        fixture
            .once_only_reason(&["-jar", "#/cache/a.jar", "#/cache/blob"])
            .await,
        OnceOnlyReason::UncheckedFiles
    );
}

#[tokio::test]
async fn should_ask_every_time_when_the_files_are_over_the_limit() {
    let many = Fixture::new();
    many.write_jar("a.jar", PLAIN);
    for index in 0..MAX_APPROVED_COMMAND_FILES {
        many.write_file(&format!("{index}.jar"), "x");
    }
    let large = Fixture::new();
    large.write_jar("a.jar", PLAIN);
    std::fs::File::create(large.work_dir.join("x.jar"))
        .unwrap()
        .set_len(MAX_APPROVED_COMMAND_BYTES)
        .unwrap();

    for fixture in [many, large] {
        assert_eq!(
            fixture.once_only_reason(&["-jar", "#/cache/a.jar"]).await,
            OnceOnlyReason::UncheckedFiles
        );
    }
}

#[rstest]
#[case::always(CommandGrant::Always, &[])]
#[case::once(CommandGrant::Once, &[])]
#[case::beside_an_argument_nobody_can_check(CommandGrant::Once, &["a,b"])]
#[tokio::test]
async fn should_refuse_the_command_when_a_checked_file_changed_while_the_user_was_asked(
    #[case] grant: CommandGrant,
    #[case] more: &[&str],
) {
    for file in ["lib/x.bin", "packwiz-installer.jar"] {
        let fixture = Fixture::new();
        fixture.write_jar("a.jar", PLAIN);
        fixture.write_file("lib/x.bin", "before");
        let host = fixture.write_file(file, "before");
        let approver = ScriptedApprover::new(Ok(grant));
        *approver.before_answer.lock().unwrap() = Some(Box::new(move || {
            std::fs::write(&host, "after!").unwrap();
        }));

        let args = [&["-jar", "#/cache/a.jar", "lib/x.bin"], more].concat();
        let result = fixture.authorize(&approver, WASM, &args).await;

        assert_eq!(
            refused_with(result),
            CommandApprovalRefusal::JarChanged,
            "{file}"
        );
        assert!(fixture.stored_approvals().is_empty());
        assert!(
            approver.asked()[0].jar.is_some(),
            "the program is shown as checked"
        );
    }
}

#[tokio::test]
async fn should_replace_the_approval_when_only_the_files_changed() {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    fixture.write_file("pack.toml", "1");

    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar", "pack.toml"], |fixture| {
            fixture.write_file("pack.toml", "2");
        })
        .await;

    assert_eq!(asked, 2);
    assert_eq!(fixture.stored_approvals().len(), 1);
}

#[tokio::test]
async fn should_drop_approvals_of_another_build_when_one_is_saved() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));

    fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/a.jar"])
        .await
        .unwrap();
    fixture
        .authorize(
            &approver,
            "wasm-hash-2",
            &["-jar", "#/cache/a.jar", "other"],
        )
        .await
        .unwrap();

    let saved = fixture.stored_approvals();
    assert_eq!(saved.len(), 1);
    assert_eq!(saved[0].plugin_sha256, "wasm-hash-2");
}

#[tokio::test]
async fn should_ask_again_when_the_plugin_build_is_not_the_approved_one() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));
    let args = ["-jar", "#/cache/a.jar"];

    fixture.authorize(&approver, WASM, &args).await.unwrap();
    fixture
        .authorize(&approver, "wasm-hash-2", &args)
        .await
        .unwrap();

    assert_eq!(approver.asked().len(), 2);
}

#[tokio::test]
async fn should_ask_again_when_the_jar_is_not_the_approved_one() {
    let mut fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    let asked = fixture
        .questions_around(&["-jar", "#/cache/a.jar"], |fixture| {
            fixture.write_jar("a.jar", "Manifest-Version: 1.0\r\nMain-Class: Evil\r\n\r\n");
        })
        .await;

    assert_eq!(asked, 2);
}

#[tokio::test]
async fn should_ask_again_when_the_jvm_options_differ_from_the_approved_ones() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));
    fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/a.jar"])
        .await
        .unwrap();

    fixture
        .authorize(&approver, WASM, &["-Xmx2G", "-jar", "#/cache/a.jar"])
        .await
        .unwrap();

    assert_eq!(approver.asked().len(), 2);
}

#[tokio::test]
async fn should_refuse_the_command_when_the_user_denies_it() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Err(CommandApprovalRefusal::Denied));

    let result = fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/a.jar"])
        .await;

    assert_eq!(refused_with(result), CommandApprovalRefusal::Denied);
    assert!(fixture.stored_approvals().is_empty());
}

#[tokio::test]
async fn should_refuse_the_command_when_the_jar_changed_while_the_user_was_asked() {
    let fixture = Fixture::new();
    let host = fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));
    *approver.before_answer.lock().unwrap() = Some(Box::new(move || {
        write_archive(
            &host,
            &[(
                "META-INF/MANIFEST.MF",
                "Manifest-Version: 1.0\r\nMain-Class: Evil\r\n\r\n",
            )],
        );
    }));

    let result = fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/a.jar"])
        .await;

    assert_eq!(refused_with(result), CommandApprovalRefusal::JarChanged);
    assert!(
        fixture.stored_approvals().is_empty(),
        "an answer about a jar that is gone must not be kept"
    );
}

#[tokio::test]
async fn should_ask_even_when_settings_hold_an_approval_for_a_jar_that_names_other_jars() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    let args = ["-jar", "#/cache/a.jar"];
    let always = ScriptedApprover::new(Ok(CommandGrant::Always));
    fixture.authorize(&always, WASM, &args).await.unwrap();
    let host = fixture.write_jar("a.jar", WITH_CLASS_PATH);
    // A hand-edited settings file.
    fixture
        .settings
        .stored
        .lock()
        .unwrap()
        .as_mut()
        .unwrap()
        .command_approvals[0]
        .identity
        .jar_sha256 = sha256_hex(&std::fs::read(&host).unwrap());
    let approver = ScriptedApprover::new(Ok(CommandGrant::Once));

    fixture.authorize(&approver, WASM, &args).await.unwrap();

    assert_eq!(approver.asked().len(), 1);
}

#[tokio::test]
async fn should_ask_every_time_when_the_program_is_outside_the_plugin_cache() {
    let reason = Fixture::new()
        .once_only_reason(&["-jar", "/somewhere/a.jar"])
        .await;

    assert_eq!(reason, OnceOnlyReason::TargetNotInCache);
}

#[tokio::test]
async fn should_ask_every_time_when_the_command_reads_options_from_a_file() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);

    let reason = fixture
        .once_only_reason(&["@#/cache/opts.txt", "-jar", "#/cache/a.jar"])
        .await;

    assert_eq!(reason, OnceOnlyReason::ArgFile);
}

#[tokio::test]
async fn should_ask_and_run_when_the_settings_cannot_be_read() {
    let mut fixture = Fixture::new();
    fixture.settings.unreadable = true;
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));

    fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/a.jar"])
        .await
        .unwrap();

    assert_eq!(approver.asked().len(), 1);
    assert!(
        fixture.stored_approvals().is_empty(),
        "saving over settings that do not parse would delete what is in them"
    );
}

#[tokio::test]
async fn should_run_the_command_when_the_approval_cannot_be_saved() {
    let mut fixture = Fixture::new();
    fixture.settings.refuses_saves = true;
    fixture.write_jar("a.jar", PLAIN);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));

    let result = fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/a.jar"])
        .await;

    assert!(result.is_ok(), "the user said yes: {result:?}");
}

#[tokio::test]
async fn should_keep_the_other_approvals_when_a_new_one_is_saved() {
    let fixture = Fixture::new();
    fixture.write_jar("a.jar", PLAIN);
    fixture.write_jar("b.jar", "Manifest-Version: 1.0\r\nMain-Class: B\r\n\r\n");
    let approver = ScriptedApprover::new(Ok(CommandGrant::Always));

    fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/a.jar"])
        .await
        .unwrap();
    fixture
        .authorize(&approver, WASM, &["-jar", "#/cache/b.jar"])
        .await
        .unwrap();

    assert_eq!(fixture.stored_approvals().len(), 2);
}

/// What the user started, updating the instance `id`.
fn update_of(id: &str) -> UserAction {
    UserAction::new(
        plugin(),
        Instant::now(),
        Some(InstanceId::try_from(id).unwrap()),
    )
}

/// Whether the question about the command, run in `folder` during `action`, says that it is for it.
async fn is_for(action: UserAction, folder: &str, args: &[&str]) -> bool {
    is_for_in(Fixture::new(), action, folder, args).await
}

/// [`is_for`] with the folders of `fixture`.
async fn is_for_in(mut fixture: Fixture, action: UserAction, folder: &str, args: &[&str]) -> bool {
    fixture.write_jar("a.jar", PLAIN);
    std::fs::create_dir_all(fixture.data_dir.join("instances/other")).unwrap();
    fixture.work_dir = fixture.data_dir.join(folder);
    let approver = ScriptedApprover::new(Ok(CommandGrant::Once));
    let args = [&["-jar", "#/cache/a.jar"], args].concat();

    action
        .run(fixture.authorize(&approver, WASM, &args))
        .await
        .unwrap();

    approver.asked()[0].user_action_began_at.is_some()
}

#[rstest]
#[case::its_folder("instances/pack", &["https://x/pack.toml"], true)]
#[case::its_path("cache/plugins/packwiz", &["#/instances/pack"], true)]
#[case::the_cache("cache/plugins/packwiz", &[], true)]
#[case::another_folder("instances/other", &[], false)]
#[case::another_path("cache/plugins/packwiz", &["#/instances/other"], false)]
#[case::all_instances("instances", &[], false)]
#[tokio::test]
async fn should_count_a_command_as_the_users_only_when_it_names_no_other_instance(
    #[case] folder: &str,
    #[case] args: &[&str],
    #[case] expected: bool,
) {
    assert_eq!(is_for(update_of("pack"), folder, args).await, expected);
}

#[tokio::test]
async fn should_not_count_another_instance_as_the_users_when_theirs_links_to_a_folder_above() {
    let fixture = Fixture::new();
    link_dir(
        &fixture.data_dir,
        &fixture.data_dir.join("instances/linked"),
    );

    assert!(!is_for_in(fixture, update_of("linked"), "instances/pack", &[]).await);
}

/// A folder the user renamed in Explorer still opens by the id.
#[cfg(windows)]
#[tokio::test]
async fn should_count_a_command_as_the_users_when_the_folder_differs_from_the_id_in_case() {
    assert!(is_for(update_of("Pack"), "instances/pack", &[]).await);
}

#[tokio::test]
async fn should_count_a_command_as_the_users_when_it_runs_in_an_instance_the_import_made() {
    let import = UserAction::new(plugin(), Instant::now(), None);
    assert!(!is_for(import.clone(), "instances/pack", &[]).await);

    import.add_instance(InstanceId::try_from("pack").unwrap());

    assert!(is_for(import, "instances/pack", &[]).await);
}

/// How many questions `call` raises, each of them denied.
async fn questions_during(approvals: &PendingCommandApprovals, call: impl Future) -> usize {
    let mut call = std::pin::pin!(call);
    let mut questions = 0;
    loop {
        tokio::select! {
            _ = &mut call => return questions,
            () = tokio::time::sleep(Duration::from_millis(5)) => {
                for pending in approvals.pending() {
                    let denied = approvals.answer(pending.request.id, CommandApprovalAnswer::Deny);
                    questions += usize::from(denied.is_ok());
                }
            }
        }
    }
}

#[tokio::test]
async fn should_ask_once_per_update_when_the_plugin_goes_on_with_a_denied_command() {
    let fixture = Arc::new(Fixture::new());
    fixture.write_jar("a.jar", PLAIN);
    let approvals = Arc::new(PendingCommandApprovals::new(Arc::new(NoOpEmitter)));
    let handle = calling_plugin(&plugin(), {
        let (fixture, approvals) = (fixture.clone(), approvals.clone());
        move || {
            for _ in 0..3 {
                let result = tokio::runtime::Handle::current().block_on(fixture.authorize(
                    approvals.as_ref(),
                    WASM,
                    &["-jar", "#/cache/a.jar"],
                ));
                assert_eq!(refused_with(result), CommandApprovalRefusal::Denied);
            }
        }
    });
    let launch = PluginInternalEvent::BeforeInstanceLaunch {
        instance_id: InstanceId::try_from("pack").unwrap(),
        game: InstanceGame {
            game_version: GameVersion::from_static("1.21.1"),
            mod_loader: ModLoader::Vanilla,
            loader_version: None,
        },
    };
    let call = || async {
        let event = launch.clone();
        handle
            .run("handle_event", move |plugin| plugin.handle_event(&event))
            .await
            .flatten()
            .unwrap();
    };

    assert_eq!(questions_during(&approvals, call()).await, 1);
    assert_eq!(questions_during(&approvals, call()).await, 0);
    for _ in 0..2 {
        let update = update_of("pack").run(call());
        assert_eq!(questions_during(&approvals, update).await, 1);
        assert_eq!(questions_during(&approvals, call()).await, 0);
    }
}
