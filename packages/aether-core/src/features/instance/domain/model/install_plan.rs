//! The install plan: what a provider wants an instance to contain, described as data and
//! carried out by the core.
//!
//! One contract covers a single mod and a whole modpack, installing and updating alike; only
//! [`InstallTarget`] differs. A provider never writes into the instance: it hands the core the
//! full list of files, and the core decides what to download, verify, write and remove.
//!
//! [`InstallFileEntry`] is a file the plan wants, [`PackFile`](super::PackFile) one the pack
//! storage has recorded, and [`ContentFile`](super::ContentFile) one on disk. Which recorded files
//! a plan may replace or remove is told by
//! [`PackFile::installed_by`](super::PackFile::installed_by), the [`PlanOrigin`] that installed it.

use std::{
    fmt,
    path::{Component, Path, PathBuf},
    str::FromStr,
};

use crate::{
    features::{
        instance::{
            ContentId, ContentMetadata, ContentPath, ContentType, ContentVersionDependency,
            ContentVersionId, ContentVersionMetadata, InstallReason, Instance, InstanceError,
            InstanceId, NewInstance, PlatformId, ProviderId,
        },
        minecraft::{GameVersion, LoaderVersionPreference, ModLoader},
    },
    shared::{hash::FileHash, web_url::HttpsUrl},
};

/// Everything a provider wants installed, and where.
#[derive(Debug, Clone, PartialEq)]
pub struct InstallPlan {
    pub target: InstallTarget,
    pub files: Vec<InstallFileEntry>,
    /// Applied in order, a later source's file replacing an earlier one's at the same path.
    pub overrides: Vec<OverrideSource>,
}

/// Whose plan an [`InstallPlan`] is: the provider that returned it, and the content it was
/// resolved for (`ResolveInstallPlanParams::content_id` — a mod, or a modpack, as
/// [`PackInfo::modpack_id`](super::PackInfo) names it).
///
/// A plan is the whole set of files of its content, so this is also what the files it installs
/// are recorded under ([`PackFile::installed_by`](super::PackFile::installed_by)): the next plan
/// of the same origin replaces that set and leaves every other file in the instance alone.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct PlanOrigin {
    /// Also whose word the plan's direct URLs are: they are downloaded under its network policy.
    pub provider_id: ProviderId,
    pub content_id: ContentId,
}

/// The instance a plan applies to. This is the whole difference between install and update:
/// a new instance gets every file, an existing one only the delta against what it has.
#[derive(Debug, Clone, PartialEq)]
pub enum InstallTarget {
    Existing {
        instance_id: InstanceId,
        /// The game the instance runs once the plan is applied; `None` keeps its game.
        ///
        /// `Some` is accepted only from a plan of the pack the instance was installed from (its
        /// [`PackInfo`](super::PackInfo) names the plan's [`PlanOrigin`]): a plan of a single mod
        /// must not move an instance to another game. The plan's refs are resolved against it.
        game: Option<InstanceGame>,
    },
    New(NewInstance),
}

impl InstallTarget {
    /// An existing instance, keeping its game.
    pub fn existing(instance_id: InstanceId) -> Self {
        Self::Existing {
            instance_id,
            game: None,
        }
    }
}

/// What an instance runs: the game version, the loader and its version — as a
/// [`NewInstance`] describes them, and as a pack update may change them.
#[derive(Debug, Clone, PartialEq)]
pub struct InstanceGame {
    pub game_version: GameVersion,
    pub mod_loader: ModLoader,
    /// `None` — not pinned: the instance keeps its loader version while the game version and
    /// loader stay, and gets the default one for a new game or loader, as a new instance does.
    pub loader_version: Option<LoaderVersionPreference>,
}

impl InstanceGame {
    /// What `instance` runs now.
    pub fn of(instance: &Instance) -> Self {
        Self {
            game_version: instance.game_version.clone(),
            mod_loader: instance.loader,
            loader_version: instance.loader_version.clone(),
        }
    }

    /// Whether `instance` already runs this game, so moving it here changes nothing.
    pub fn is_run_by(&self, instance: &Instance) -> bool {
        instance.game_version == self.game_version
            && instance.loader == self.mod_loader
            && (self.mod_loader == ModLoader::Vanilla
                || self.loader_version.is_none()
                || instance.loader_version == self.loader_version)
    }

    /// Whether it is the game version and the loader of `instance`, in no exact version of the
    /// loader: only looking that version up tells if the instance runs this game.
    pub fn leaves_loader_version_of(&self, instance: &Instance) -> bool {
        instance.game_version == self.game_version
            && instance.loader == self.mod_loader
            && !matches!(self.loader_version, Some(LoaderVersionPreference::Exact(_)))
    }
}

/// One file the plan wants in the instance.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InstallFileEntry {
    pub source: ContentSource,
    /// Where the file goes, relative to the instance directory, `/`-separated whatever the
    /// host. Resolving a [`ContentSource::ProviderRef`] never changes it.
    ///
    /// Already checked to be a plain relative path outside `.metadata` ([`ContentPath::parse`]);
    /// whether it stays inside the instance on disk (symlinks) is only known where the file is
    /// written.
    pub relative_path: ContentPath,
    pub content_type: ContentType,
    /// `None` — the file is required. `Some` — the user may leave it out, and the plan carries
    /// everything the selection UI needs to offer that choice.
    pub optional: Option<OptionalFile>,
    /// The provider reports the side and never drops files itself; skipping a side is the
    /// core's decision.
    pub side: FileSide,
    /// Expected size in bytes, when the provider knows it. Informational (progress); the hash is
    /// what is verified.
    pub size: Option<u64>,
    /// Shown in the instance's content list instead of the file name. For a ref without one,
    /// the name its resolution gives is taken.
    pub name: Option<String>,
    /// What the provider says about the project of the [`ContentSource::Direct`] identity, when
    /// it already knows it: the core caches it at install time, so the content list shows a
    /// fresh install at once. The provider may give it incomplete (without an author, say): it
    /// is cached as stale, and the next list asks for the rest. `None` otherwise; never crosses
    /// the plugin boundary.
    pub metadata: Option<ContentMetadata>,
    /// The same for the version of that identity.
    pub version_metadata: Option<ContentVersionMetadata>,
    /// What the version of the file depends on. Read only when single content is installed into
    /// an existing instance: a pack lists all of its files itself.
    pub dependencies: Vec<ContentVersionDependency>,
    /// The content the file is recorded as installed by, when that is not the plan's own: a
    /// dependency the core added to the plan of a mod. `None` as a provider gives it.
    pub owner: Option<ContentId>,
    /// Recorded with the file ([`PackFile::install_reason`](super::PackFile::install_reason)).
    /// Told by the core when it installs single content; `None` as a provider gives it.
    pub reason: Option<InstallReason>,
}

impl InstallFileEntry {
    /// A required entry for both sides, of unknown size and without a name, metadata or
    /// dependencies.
    pub fn new(
        source: ContentSource,
        relative_path: ContentPath,
        content_type: ContentType,
    ) -> Self {
        Self {
            source,
            relative_path,
            content_type,
            optional: None,
            side: FileSide::default(),
            size: None,
            name: None,
            metadata: None,
            version_metadata: None,
            dependencies: Vec::new(),
            owner: None,
            reason: None,
        }
    }
}

/// What makes an [`InstallFileEntry`] optional: whether it is selected unless the user changes
/// that, and what to tell them about it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OptionalFile {
    pub default_enabled: bool,
    pub description: Option<String>,
}

/// The side of the game an [`InstallFileEntry`] is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum FileSide {
    #[default]
    Both,
    Client,
    Server,
}

impl FileSide {
    /// As the pack storage keeps it (the spelling of packwiz's `side`).
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Both => "both",
            Self::Client => "client",
            Self::Server => "server",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("Unknown file side `{name}`, expected one of both, client, server")]
pub struct UnknownFileSide {
    pub name: String,
}

impl FromStr for FileSide {
    type Err = UnknownFileSide;

    /// Parses the spelling [`FileSide::as_str`] produces, packwiz's `side`.
    fn from_str(name: &str) -> Result<Self, Self::Err> {
        [Self::Both, Self::Client, Self::Server]
            .into_iter()
            .find(|side| side.as_str() == name)
            .ok_or_else(|| UnknownFileSide {
                name: name.to_owned(),
            })
    }
}

/// Where the bytes of an [`InstallFileEntry`] come from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ContentSource {
    /// A URL to download. With a hash, the download is verified against it.
    ///
    /// `identity` — which content of a platform the file is, when the provider knows it (a
    /// Modrinth CDN URL names the project and the version). The file is then recorded for
    /// updates as a resolved ref would be; without it the file is only bytes at a URL.
    Direct {
        url: HttpsUrl,
        hash: Option<FileHash>,
        identity: Option<ContentIdentity>,
    },

    /// Content hosted on a platform, resolved by the core through a provider serving that
    /// platform (`resolve_file`) before downloading. Lets one provider point at content it does
    /// not host without knowing which plugin serves the platform.
    ///
    /// * `platform` — the platform's logical name (`modrinth`, `curseforge`,
    ///   `[a-z0-9][a-z0-9_-]*`) as a provider declares it in
    ///   [`platform`](super::ContentProviderCapabilityMetadata::platform), not a
    ///   [`ProviderId`](super::ProviderId). The core picks the provider; a platform no provider
    ///   serves is an error, never a fallback.
    /// * `content_id` — the platform's stable project id, as in
    ///   [`ContentFileUpdateInfo::content_id`](super::ContentFileUpdateInfo) (Modrinth
    ///   `AANobbMI`, `CurseForge` `238222`).
    /// * `version` — the platform's id of one file of the project (Modrinth `IZskON6d`,
    ///   `CurseForge` `4512345`); `None` asks for the newest compatible file.
    ///
    /// Both ids are the platform's, so every provider of it must accept them unchanged and
    /// swapping the provider never invalidates a ref. The core treats them as opaque and only
    /// compares them for equality.
    ProviderRef {
        platform: PlatformId,
        content_id: ContentId,
        version: Option<ContentVersionId>,
    },
}

impl ContentSource {
    /// A direct source with no known identity.
    pub fn direct(url: HttpsUrl, hash: Option<FileHash>) -> Self {
        Self::Direct {
            url,
            hash,
            identity: None,
        }
    }
}

/// One concrete file of a platform's content, in the ids of [`ContentSource::ProviderRef`]
/// (same format and rules) — except that the version is always known.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ContentIdentity {
    pub platform: PlatformId,
    pub content_id: ContentId,
    pub version: ContentVersionId,
}

/// Human-readable, for logs and error messages. Not a format to parse back.
impl fmt::Display for ContentSource {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Direct {
                url, hash: None, ..
            } => f.write_str(url.as_str()),
            Self::Direct {
                url,
                hash: Some(hash),
                ..
            } => write!(f, "{url} ({hash})"),
            Self::ProviderRef {
                platform,
                content_id,
                version,
            } => write!(
                f,
                "{platform}/{content_id}@{}",
                version.as_deref().unwrap_or("latest")
            ),
        }
    }
}

/// Files copied into the instance as they are, on top of the planned ones (a modpack's
/// `overrides/`, `client-overrides/`).
///
/// `side` is read as [`InstallFileEntry::side`]: the provider reports it and keeps the source in
/// the plan, the core leaves out what is not for its side.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OverrideSource {
    pub location: OverrideLocation,
    pub side: FileSide,
}

impl OverrideSource {
    pub fn new(location: OverrideLocation, side: FileSide) -> Self {
        Self { location, side }
    }
}

/// Where the files of an [`OverrideSource`] are. Paths are host paths: anything a plugin names
/// is translated at the plugin boundary, before it gets here.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OverrideLocation {
    /// The `subdir` directory inside a zip archive.
    Archive {
        archive_path: AnchoredPath,
        subdir: String,
    },
    Directory {
        path: AnchoredPath,
    },
}

/// A host path split into a `root` the core trusts and a `relative` path under it that it does
/// not.
///
/// The root is opened by its path, symlinks and all; every component of `relative` is then
/// opened from the one before it without following a symlink. A path a plugin names is anchored
/// at the root of the plugin's mount, which the plugin cannot replace, so nothing the plugin can
/// write is ever followed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AnchoredPath {
    root: PathBuf,
    relative: PathBuf,
}

impl AnchoredPath {
    /// `relative` under `root`; refused unless it is a chain of plain names (empty for `root`
    /// itself).
    pub fn new(root: PathBuf, relative: PathBuf) -> Result<Self, InstanceError> {
        let plain = relative
            .components()
            .all(|component| matches!(component, Component::Normal(_)));
        if !plain {
            return Err(InstanceError::InvalidRelativePath {
                path: relative.display().to_string(),
                reason: crate::shared::safe_path::PathRejection::NotPlain,
            });
        }

        Ok(Self { root, relative })
    }

    /// `path` anchored at its parent: only its last component is opened without following a
    /// symlink. For a path the core made itself, never for one a plugin names.
    pub(crate) fn at_parent(path: &Path) -> Self {
        match (path.parent(), path.file_name()) {
            (Some(parent), Some(name)) => Self {
                root: if parent.as_os_str().is_empty() {
                    PathBuf::from(".")
                } else {
                    parent.to_owned()
                },
                relative: PathBuf::from(name),
            },
            _ => Self {
                root: path.to_owned(),
                relative: PathBuf::new(),
            },
        }
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn relative(&self) -> &Path {
        &self.relative
    }

    /// The whole host path, for messages and for whatever does not open it.
    pub fn to_path_buf(&self) -> PathBuf {
        if self.relative.as_os_str().is_empty() {
            self.root.clone()
        } else {
            self.root.join(&self.relative)
        }
    }
}

impl fmt::Display for AnchoredPath {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.to_path_buf().display().fmt(f)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::instance::InstanceName;
    use crate::features::minecraft::LoaderVersionId;
    use crate::shared::hash::HashAlgorithm;

    const SHA1_ABC: &str = "a9993e364706816aba3e25717850c26c9cd0d89d";

    fn provider_ref(platform: &str, content_id: &str, version: Option<&str>) -> ContentSource {
        ContentSource::ProviderRef {
            platform: PlatformId::try_from(platform).unwrap(),
            content_id: content_id.try_into().unwrap(),
            version: version.map(|v| v.try_into().unwrap()),
        }
    }

    #[test]
    fn should_refuse_an_anchored_path_when_it_is_not_a_chain_of_plain_names() {
        let mut bad = vec!["../x", "a/../x", "./x"];
        if cfg!(windows) {
            bad.extend(["C:x", "C:\\x", "\\\\server\\share\\x"]);
        } else {
            bad.push("/x");
        }
        for relative in bad {
            let result = AnchoredPath::new(PathBuf::from("root"), PathBuf::from(relative));
            assert!(
                matches!(result, Err(InstanceError::InvalidRelativePath { .. })),
                "{relative}: {result:?}"
            );
        }
        assert!(AnchoredPath::new(PathBuf::from("root"), PathBuf::from("a/b")).is_ok());
    }

    #[test]
    fn should_build_a_direct_source_when_given_manifest_strings() {
        // A packwiz index entry: `hash-format = "sha1"`, `hash = "<HEX>"`.
        let source = ContentSource::direct(
            HttpsUrl::parse("https://cdn.modrinth.com/data/AANobbMI/versions/IZskON6d/sodium.jar")
                .unwrap(),
            Some(FileHash::new(HashAlgorithm::Sha1, SHA1_ABC.to_ascii_uppercase()).unwrap()),
        );

        assert_eq!(
            source,
            ContentSource::direct(
                HttpsUrl::parse(
                    "https://cdn.modrinth.com/data/AANobbMI/versions/IZskON6d/sodium.jar"
                )
                .unwrap(),
                Some(FileHash::new(HashAlgorithm::Sha1, SHA1_ABC).unwrap())
            )
        );
    }

    #[test]
    fn should_display_a_direct_source_when_formatted() {
        let url = "https://example.com/a.jar";
        assert_eq!(
            ContentSource::direct(HttpsUrl::parse(url).unwrap(), None).to_string(),
            url
        );
        assert_eq!(
            ContentSource::direct(
                HttpsUrl::parse(url).unwrap(),
                Some(FileHash::new(HashAlgorithm::Sha1, SHA1_ABC).unwrap())
            )
            .to_string(),
            format!("{url} (sha1:{SHA1_ABC})")
        );
    }

    #[test]
    fn should_display_a_provider_ref_when_formatted() {
        assert_eq!(
            provider_ref("curseforge", "238222", Some("4512345")).to_string(),
            "curseforge/238222@4512345"
        );
        assert_eq!(
            provider_ref("modrinth", "AANobbMI", None).to_string(),
            "modrinth/AANobbMI@latest"
        );
    }

    fn fabric_instance(loader_version: Option<&str>) -> Instance {
        crate::features::instance::InstanceBuilder::new(
            crate::features::instance::InstanceId::try_from("instance").unwrap(),
            InstanceName::parse("Instance").unwrap(),
            GameVersion::from_static("1.21.1"),
            ModLoader::Fabric,
        )
        .with_loader_version(
            loader_version
                .map(|v| LoaderVersionPreference::Exact(LoaderVersionId::parse(v).unwrap())),
        )
        .build()
    }

    fn game(
        game_version: &str,
        mod_loader: ModLoader,
        loader_version: Option<&str>,
    ) -> InstanceGame {
        InstanceGame {
            game_version: GameVersion::parse(game_version).unwrap(),
            mod_loader,
            loader_version: loader_version
                .map(|v| LoaderVersionPreference::Exact(LoaderVersionId::parse(v).unwrap())),
        }
    }

    #[test]
    fn should_tell_whether_an_instance_runs_a_game_when_game_and_loader_are_compared() {
        let instance = fabric_instance(Some("0.16.5"));

        assert!(game("1.21.1", ModLoader::Fabric, Some("0.16.5")).is_run_by(&instance));
        // Not pinned: whatever loader version the instance has will do.
        assert!(game("1.21.1", ModLoader::Fabric, None).is_run_by(&instance));
        assert!(!game("1.21.1", ModLoader::Fabric, Some("0.16.9")).is_run_by(&instance));
        assert!(!game("1.21.4", ModLoader::Fabric, Some("0.16.5")).is_run_by(&instance));
        assert!(!game("1.21.1", ModLoader::Quilt, Some("0.16.5")).is_run_by(&instance));
    }

    #[test]
    fn should_ignore_the_loader_version_when_the_game_is_vanilla() {
        let instance = crate::features::instance::InstanceBuilder::new(
            crate::features::instance::InstanceId::try_from("instance").unwrap(),
            InstanceName::parse("Instance").unwrap(),
            GameVersion::from_static("1.21.1"),
            ModLoader::Vanilla,
        )
        .build();

        assert!(game("1.21.1", ModLoader::Vanilla, Some("0.16.5")).is_run_by(&instance));
    }

    #[test]
    fn should_normalize_backslashes_when_the_host_is_not_windows() {
        let entry = InstallFileEntry::new(
            provider_ref("modrinth", "AANobbMI", None),
            ContentPath::parse("mods\\sodium.jar").unwrap(),
            ContentType::Mod,
        );

        assert_eq!(entry.relative_path.as_str(), "mods/sodium.jar");
    }
}
