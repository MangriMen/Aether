//! What the files are whose records do not tell: imported, shipped by a pack as they are, put
//! there by hand.
//!
//! The provider tells by their hashes, for all of them in one request. Nothing here fails an
//! install: a file that cannot be read, or a provider that does not answer, leaves the files
//! unknown, as they are without a provider that can tell.

use std::{
    collections::HashMap,
    slice,
    sync::atomic::{AtomicBool, Ordering},
};

use futures::{StreamExt, stream};
use tokio::sync::OnceCell;

use crate::{
    features::instance::{
        ContentFileService, ContentPath, ContentProvider, InstanceId,
        app::{
            PublishedFile, use_cases::content_provider::install_plan_executor::CONCURRENT_HASHES,
        },
    },
    shared::{
        hash::{FileHash, infra::sha1_file_hash_async},
        limits::IDENTIFY_FILES_TIMEOUT,
    },
};

pub(super) struct FileIdentifier<'a> {
    instance_id: &'a InstanceId,
    provider: &'a dyn ContentProvider,
    content_file_service: &'a dyn ContentFileService,
    /// The provider did not answer once: it is not waited for again.
    is_unavailable: AtomicBool,
}

/// A file the provider knows the hash of.
pub(super) struct IdentifiedFile {
    pub(super) content_path: ContentPath,
    sha1: FileHash,
    /// What `sha1` is of.
    pub(super) published: PublishedFile,
    /// What the file on disk turned out to be ([`FileIdentifier::on_disk`]).
    on_disk: OnceCell<Option<PublishedFile>>,
}

/// What reading a file came to.
enum Hashed {
    Sha1(FileHash),
    /// It is there, and held by another program or a link out of the instance.
    Unreadable,
    Absent,
}

impl<'a> FileIdentifier<'a> {
    pub(super) fn new(
        instance_id: &'a InstanceId,
        provider: &'a dyn ContentProvider,
        content_file_service: &'a dyn ContentFileService,
    ) -> Self {
        Self {
            instance_id,
            provider,
            content_file_service,
            is_unavailable: AtomicBool::new(false),
        }
    }

    /// Whether the provider can tell at all: otherwise there is no use in looking at the files.
    pub(super) fn is_supported(&self) -> bool {
        self.provider.identifies_files()
    }

    /// Those of `files` the provider knows. A file comes with the sha1 its record has, which
    /// spares reading it: hundreds of mods weigh gigabytes. The rest are hashed here.
    pub(super) async fn identify(
        &self,
        files: Vec<(ContentPath, Option<FileHash>)>,
    ) -> Vec<IdentifiedFile> {
        if self.is_unavailable.load(Ordering::Relaxed) {
            return Vec::new();
        }
        // Collected first: a stream over the borrowing iterator is not `Send`.
        let hashing: Vec<_> = files
            .into_iter()
            .map(|(content_path, recorded)| async move {
                let sha1 = match recorded {
                    Some(sha1) => sha1,
                    None => match self.hash(&content_path).await {
                        Hashed::Sha1(sha1) => sha1,
                        Hashed::Unreadable | Hashed::Absent => return None,
                    },
                };
                Some((content_path, sha1))
            })
            .collect();
        let hashed: Vec<_> = stream::iter(hashing)
            .buffered(CONCURRENT_HASHES)
            .filter_map(std::future::ready)
            .collect()
            .await;

        let sha1s: Vec<_> = hashed.iter().map(|(_, sha1)| sha1.clone()).collect();
        let published = self.ask(&sha1s).await;
        hashed
            .into_iter()
            .filter_map(|(content_path, sha1)| {
                Some(IdentifiedFile {
                    published: published.get(&sha1)?.clone(),
                    content_path,
                    sha1,
                    on_disk: OnceCell::new(),
                })
            })
            .collect()
    }

    /// What `file` is by its bytes on disk: a record tells what they were when it was made, and
    /// the user may have replaced the file since.
    pub(super) async fn on_disk<'f>(&self, file: &'f IdentifiedFile) -> Option<&'f PublishedFile> {
        let read = || async {
            match self.hash(&file.content_path).await {
                Hashed::Sha1(sha1) if sha1 != file.sha1 => {
                    self.ask(slice::from_ref(&sha1)).await.remove(&sha1)
                }
                // Nothing speaks against what is known of it, and a second copy is worse.
                Hashed::Sha1(_) | Hashed::Unreadable => Some(file.published.clone()),
                Hashed::Absent => None,
            }
        };
        file.on_disk.get_or_init(read).await.as_ref()
    }

    async fn hash(&self, content_path: &ContentPath) -> Hashed {
        let located = self
            .content_file_service
            .locate_content_file(self.instance_id, content_path)
            .await;
        let located = match located {
            Ok(Some(located)) => located,
            Ok(None) => return Hashed::Absent,
            Err(err) => {
                tracing::warn!("\"{content_path}\" is not read: {err}");
                return Hashed::Unreadable;
            }
        };
        match sha1_file_hash_async(&located.path).await {
            Ok(sha1) => Hashed::Sha1(sha1),
            Err(err) => {
                tracing::warn!("Could not read \"{content_path}\": {err}");
                Hashed::Unreadable
            }
        }
    }

    async fn ask(&self, sha1s: &[FileHash]) -> HashMap<FileHash, PublishedFile> {
        if sha1s.is_empty() || self.is_unavailable.load(Ordering::Relaxed) {
            return HashMap::new();
        }
        let answer = self.provider.identify_files(sha1s);
        match tokio::time::timeout(IDENTIFY_FILES_TIMEOUT, answer).await {
            Ok(Ok(published)) => return published,
            Ok(Err(err)) => tracing::warn!("Could not identify the installed files: {err}"),
            Err(_) => tracing::warn!("Identifying the installed files took too long"),
        }
        self.is_unavailable.store(true, Ordering::Relaxed);
        HashMap::new()
    }
}
