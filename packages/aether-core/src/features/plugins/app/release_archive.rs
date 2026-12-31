use crate::features::instance::PluginId;
use crate::features::plugins::{
    PluginError, PluginProvider, PluginProviderError, PluginSource, PluginSourceStorage,
    PluginSourceType, ProviderFailure, ProviderPluginPreview, ProviderReleaseInfo,
};

use std::sync::Arc;

use crate::shared::hash::HashAlgorithm;
use crate::shared::hash::infra::hash_file_hex_async;
use crate::shared::io::domain::IoError;

use super::{
    DownloadedArchive, PluginProviderFactory, ReleaseArchiveCache, RepositoryArchive,
    download_to_temp_file,
};

/// With no tag: the first stable release, else the first.
pub(super) fn pick_release<'a>(
    releases: &'a [ProviderReleaseInfo],
    tag: Option<&str>,
) -> Option<&'a ProviderReleaseInfo> {
    match tag {
        Some(tag) => releases.iter().find(|r| r.tag_name == tag),
        None => releases
            .iter()
            .find(|r| !r.is_prerelease)
            .or_else(|| releases.first()),
    }
}

fn provider_of<'a>(
    factory: &'a PluginProviderFactory,
    source_type: &PluginSourceType,
) -> Result<&'a dyn PluginProvider, PluginProviderError> {
    factory
        .get_provider(source_type)
        .ok_or_else(|| PluginProviderError::ProviderFetchError {
            source_type: source_type.clone(),
            reason: ProviderFailure::NotRegistered,
        })
}

/// A release as its provider lists it.
pub(super) struct ListedRelease {
    /// What the provider calls the plugin now: this, and not the name it was asked for, is
    /// where the release is from.
    pub identifier: String,
    /// What the provider was asked for, if that is another plugin than `identifier`.
    pub redirected_from: Option<String>,
    pub release: ProviderReleaseInfo,
}

pub(super) struct ReleaseArchive {
    pub listed: ListedRelease,
    pub archive: Arc<RepositoryArchive>,
}

impl ReleaseArchive {
    pub(super) fn into_source(self, source_type: PluginSourceType) -> BuildSource {
        BuildSource::Release {
            source_type,
            identifier: self.listed.identifier,
            repository_id: self.archive.repository_id.clone(),
            tag: self.listed.release.tag_name,
            version: self.listed.release.version,
        }
    }
}

/// Where a build that is about to be installed comes from. The preview showed it to the user.
pub(super) enum BuildSource {
    /// An archive on this computer.
    File,
    Release {
        source_type: PluginSourceType,
        identifier: String,
        /// The provider's own id of the repository `identifier` names.
        repository_id: String,
        tag: String,
        version: String,
    },
}

impl BuildSource {
    /// What is written about it into the plugin's folder.
    pub(super) fn to_recorded(&self) -> PluginSource {
        match self {
            Self::File => PluginSource::Local,
            Self::Release {
                source_type,
                identifier,
                tag,
                version,
                ..
            } => PluginSource::Remote {
                source_type: source_type.clone(),
                identifier: identifier.clone(),
                current_tag: tag.clone(),
                current_version: version.clone(),
            },
        }
    }
}

/// How a caller names a plugin to its provider.
#[derive(Debug, Clone, Copy)]
pub(super) enum ReleaseSource<'a> {
    /// As the user entered it, such as a repository URL: the provider normalizes it.
    Entered(&'a str),
    /// As the provider normalized it before: what a preview showed, or an installed plugin's
    /// source records.
    Recorded(&'a str),
}

/// What a provider lists for a plugin, with the releases that have no archive left out: such a
/// release cannot be installed, so it must not be offered or picked by default. The same list,
/// held briefly, serves listing, previewing, installing and updating. Returns with it the
/// identifier the provider was asked for, as the provider normalizes it.
pub(super) async fn fetch_release_listing(
    factory: &PluginProviderFactory,
    cache: &ReleaseArchiveCache,
    source_type: &PluginSourceType,
    identifier: ReleaseSource<'_>,
) -> Result<(String, Arc<ProviderPluginPreview>), PluginError> {
    let provider = provider_of(factory, source_type)?;
    let identifier = match identifier {
        ReleaseSource::Entered(raw) => provider.parse_identifier(raw)?,
        ReleaseSource::Recorded(identifier) => identifier.to_owned(),
    };

    let key = |identifier: &str| format!("{source_type}:{identifier}");
    let listing = cache
        .get_or_fetch_listing(
            &key(&identifier),
            // The install asks for what the preview showed, which is the provider's name for it.
            |listing| key(&listing.identifier),
            || async {
                let mut listing = provider.fetch_preview(&identifier).await?;
                listing.releases.retain(|r| !r.download_url.is_empty());
                // Checked here so that an empty list is not kept: the author may fix the release.
                if listing.releases.is_empty() {
                    return Err(PluginProviderError::ProviderNoAssets {
                        source_type: source_type.clone(),
                    }
                    .into());
                }
                Ok(listing)
            },
        )
        .await?;

    Ok((identifier, listing))
}

/// A release that is not listed is `ProviderNoAssets`.
async fn find_release(
    factory: &PluginProviderFactory,
    cache: &ReleaseArchiveCache,
    source_type: &PluginSourceType,
    source: ReleaseSource<'_>,
    tag: &str,
) -> Result<ListedRelease, PluginError> {
    let (asked, listing) = fetch_release_listing(factory, cache, source_type, source).await?;
    let release = pick_release(&listing.releases, Some(tag))
        .ok_or_else(|| PluginProviderError::ProviderNoAssets {
            source_type: source_type.clone(),
        })?
        .clone();
    let identifier = listing.identifier.clone();
    let is_as_asked = factory.is_same_source((source_type, &asked), (source_type, &identifier));

    Ok(ListedRelease {
        identifier,
        redirected_from: (!is_as_asked).then_some(asked),
        release,
    })
}

/// The archive URL comes from the provider's listing, never from the caller, so only this
/// repository's release is fetched.
///
/// Without the id of that repository there is no release: a name does not tell it from another
/// that has taken the name. It is asked for right after the download, in this order: should the
/// name pass to a newcomer in between, the archive of the former repository gets the id of the
/// newcomer, never the other way round. That is a warning where an id is remembered; where none
/// is, the newcomer gets remembered, as the provider ties no id to an archive. A failure drops
/// the archive as well, or its bytes would be given an id asked for much later.
async fn download_listed(
    factory: &PluginProviderFactory,
    cache: &Arc<ReleaseArchiveCache>,
    source_type: &PluginSourceType,
    listed: ListedRelease,
) -> Result<ReleaseArchive, PluginError> {
    let provider = provider_of(factory, source_type)?;
    let url = &listed.release.download_url;
    let archive = cache
        .get_or_download(url, || async {
            let file = download_to_temp_file(provider, url).await?;
            let repository_id = provider.fetch_repository_id(&listed.identifier).await?;
            Ok(RepositoryArchive {
                file,
                repository_id,
            })
        })
        .await?;

    Ok(ReleaseArchive { listed, archive })
}

/// For a preview: whatever the source has now.
pub(super) async fn download_release_archive(
    factory: &PluginProviderFactory,
    cache: &Arc<ReleaseArchiveCache>,
    source_type: &PluginSourceType,
    source: ReleaseSource<'_>,
    tag: &str,
) -> Result<ReleaseArchive, PluginError> {
    let listed = find_release(factory, cache, source_type, source, tag).await?;
    download_listed(factory, cache, source_type, listed).await
}

/// What a preview showed of a release, as the user agreed to it.
pub(super) struct ShownRelease<'a> {
    /// Where it comes from, letter for letter.
    pub identifier: &'a str,
    /// Of the repository that had that name.
    pub repository_id: &'a str,
    pub tag: &'a str,
    /// Hex, in any case.
    pub archive_sha256: &'a str,
}

/// For an install or an update: what the preview showed, from where it showed, or nothing. A
/// source that is by now called otherwise is refused before anything is downloaded from it, and
/// another one of the same name before anything of it is read.
pub(super) async fn download_shown_release(
    factory: &PluginProviderFactory,
    cache: &Arc<ReleaseArchiveCache>,
    source_type: &PluginSourceType,
    source: ReleaseSource<'_>,
    shown: ShownRelease<'_>,
) -> Result<ReleaseArchive, PluginError> {
    let listed = find_release(factory, cache, source_type, source, shown.tag).await?;
    if listed.identifier != shown.identifier {
        return Err(PluginProviderError::ArchiveChangedSincePreview.into());
    }

    let downloaded = download_listed(factory, cache, source_type, listed).await?;
    if downloaded.archive.repository_id != shown.repository_id {
        return Err(PluginProviderError::ArchiveChangedSincePreview.into());
    }
    ensure_previewed_archive(&downloaded.archive.file, shown.archive_sha256).await?;
    Ok(downloaded)
}

/// The provider and identifier an installed plugin's releases come from, as its source records
/// them. A plugin with no remote source has none to update from.
pub(super) async fn recorded_source(
    storage: &dyn PluginSourceStorage,
    plugin_id: &PluginId,
) -> Result<(PluginSourceType, String), PluginError> {
    match storage.get(plugin_id).await? {
        Some(PluginSource::Remote {
            source_type,
            identifier,
            ..
        }) => Ok((source_type, identifier)),
        Some(PluginSource::Local) | None => Err(PluginProviderError::NoRemoteSource {
            plugin_id: plugin_id.clone(),
        }
        .into()),
    }
}

/// Refuses an archive that is not the one a preview showed: `expected_sha256` is the hex the
/// preview gave (any case). The file is hashed again, not trusted to be what it was when it was
/// downloaded: it may have sat in the cache since. Called before the archive is read.
async fn ensure_previewed_archive(
    archive: &DownloadedArchive,
    expected_sha256: &str,
) -> Result<(), PluginError> {
    let sha256 = hash_file_hex_async(HashAlgorithm::Sha256, archive.path())
        .await
        .map_err(|e| PluginError::Storage(IoError::from(e)))?;
    ensure_previewed_sha256(&sha256, expected_sha256)
}

/// [`ensure_previewed_archive`] for a hash just taken from the bytes that will be read.
pub(super) fn ensure_previewed_sha256(
    sha256: &str,
    expected_sha256: &str,
) -> Result<(), PluginError> {
    if !sha256.eq_ignore_ascii_case(expected_sha256.trim()) {
        return Err(PluginProviderError::ArchiveChangedSincePreview.into());
    }
    Ok(())
}
