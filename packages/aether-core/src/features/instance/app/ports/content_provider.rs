use std::collections::HashMap;

use async_trait::async_trait;

use crate::features::instance::app::dtos::{
    ContentCompatibilityCheckParams, ContentCompatibilityResult,
};
use crate::features::instance::domain::{
    ContentAuthor, ContentId, ContentIdentity, ContentItem, ContentMetadata,
    ContentProviderCapabilityMetadata, ContentSearchCapabilities, ContentSearchParams,
    ContentSearchResult, ContentType, ContentVersion, ContentVersionId, ContentVersionMetadata,
    InstallPlan, Instance, InstanceError, InstanceId, PackMetadata, PackSource, ProviderId,
    ResolveInstallPlanParams, ResolvedFile, VersionRequirements,
};
use crate::features::minecraft::{GameVersion, ModLoader};
use crate::shared::hash::FileHash;

/// What a provider says of the download it makes while it resolves a plan (a pack's archive).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DownloadEvent {
    /// What the content is called, once the provider knows: before any download starts.
    Named(String),
    /// The size the download is expected to have, when it starts.
    Expected(u64),
    /// Bytes more received.
    Received(u64),
}

/// What a provider knows a file by its hash to be ([`ContentProvider::identify_files`]).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PublishedFile {
    pub identity: ContentIdentity,
    /// The loaders its version is for, without those not known here. The same bytes may also be
    /// in a version for another loader, which is not told.
    pub loaders: Vec<ModLoader>,
    /// Its digests, by each algorithm the provider has one of.
    pub hashes: Vec<FileHash>,
}

/// Told of the downloads made while a plan is resolved, for the bar of the run.
pub type DownloadReport<'a> = &'a (dyn Fn(DownloadEvent) + Send + Sync);

#[async_trait]
pub trait ContentProvider: Send + Sync {
    fn metadata(&self) -> &ContentProviderCapabilityMetadata;

    /// The id this provider is registered under (`aether#modrinth`, `<plugin>#<capability>`).
    /// [`ContentProviderCapabilityMetadata`] holds only the capability half of it.
    fn provider_id(&self) -> ProviderId;

    async fn search(
        &self,
        search_content: ContentSearchParams,
    ) -> Result<ContentSearchResult, InstanceError>;

    /// What [`Self::search`] can filter content of this type by.
    ///
    /// Not a [`Result`]: a provider that cannot find out answers with what it is sure of and sets
    /// [`ContentSearchCapabilities::categories_unavailable`], so there are always filters to show.
    async fn search_capabilities(&self, content_type: ContentType) -> ContentSearchCapabilities {
        ContentSearchCapabilities::basic(content_type)
    }

    async fn get_content(&self, content_id: ContentId) -> Result<ContentItem, InstanceError>;

    async fn list_versions(
        &self,
        content_id: ContentId,
    ) -> Result<Vec<ContentVersion>, InstanceError>;

    /// One version by its id, whole: its changelog too, which the list leaves out. Without it
    /// the provider has no page for a version.
    async fn get_version(
        &self,
        version_id: &ContentVersionId,
    ) -> Result<ContentVersion, InstanceError> {
        let _ = version_id;
        Err(self.unsupported("get_version"))
    }

    /// What each of `version_ids` requires, asked in one go for a whole instance. An id the
    /// provider does not know is left out, not an error. A provider without this method is asked
    /// for its versions one by one ([`Self::get_version`]).
    async fn get_version_requirements(
        &self,
        version_ids: &[ContentVersionId],
    ) -> Result<Vec<VersionRequirements>, InstanceError> {
        let _ = version_ids;
        Err(self.unsupported("get_version_requirements"))
    }

    /// [`Self::get_version`] for a screen, which a person waits on: a provider may give up
    /// sooner without the network, as no install fails for it.
    async fn browse_version(
        &self,
        version_id: &ContentVersionId,
    ) -> Result<ContentVersion, InstanceError> {
        self.get_version(version_id).await
    }

    /// Which file a [`ContentSource::ProviderRef`] of this provider's platform stands for.
    ///
    /// `version: None` asks for the newest file that runs on `game_version` with `loader`
    /// (`fabric`, `neoforge`; `None` — vanilla); with a `version`, the provider returns that file
    /// and need not check it against them. No platform parameter: the core picked this provider
    /// by its [`ContentProviderCapabilityMetadata::platform`].
    ///
    /// [`ContentSource::ProviderRef`]: crate::features::instance::ContentSource::ProviderRef
    async fn resolve_file(
        &self,
        content_id: &ContentId,
        version: Option<&ContentVersionId>,
        game_version: &GameVersion,
        loader: Option<&str>,
    ) -> Result<ResolvedFile, InstanceError> {
        let _ = (content_id, version, game_version, loader);
        Err(self.unsupported("resolve_file"))
    }

    /// The full plan for installing or updating content, one mod and a whole modpack alike.
    /// See [`ResolveTarget::Existing`](crate::features::instance::ResolveTarget::Existing) for
    /// when the plan may name a new game for an existing instance.
    ///
    /// `report` is told of what the provider downloads meanwhile (a pack's archive), so that
    /// the run's bar shows its bytes and speed. A provider that downloads nothing, or cannot
    /// say how far it got (a plugin), leaves it be.
    async fn resolve_install_plan(
        &self,
        params: ResolveInstallPlanParams,
        report: DownloadReport<'_>,
    ) -> Result<InstallPlan, InstanceError> {
        let _ = (params, report);
        Err(self.unsupported("resolve_install_plan"))
    }

    /// Whether [`Self::resolve_install_plan`] is implemented, to be asked without resolving
    /// anything: a pack of a provider without plans is updated by its plugin's updater.
    fn plans_installs(&self) -> bool {
        false
    }

    /// A pack's description without resolving its files: the preview before installing, and
    /// the check for updates (asked with [`PackSource::Content`], no version and the installed
    /// one, its [`PackMetadata::version_id`] compared with the installed one).
    ///
    /// A provider of single content has no packs to describe and keeps the default
    /// [`InstanceError::UnsupportedOperation`], which the UI reads as "no preview".
    async fn resolve_pack_metadata(
        &self,
        source: PackSource,
    ) -> Result<PackMetadata, InstanceError> {
        let _ = source;
        Err(self.unsupported("resolve_pack_metadata"))
    }

    /// What the provider says about each of `content_ids` — name, icon, author — to show
    /// installed content by, asked in one go for a whole instance.
    ///
    /// Each item is keyed by the provider's own id of the project, which may differ from the
    /// one asked by (a slug, for one). An id the provider does not know is left out, not an
    /// error. A provider that cannot describe its content keeps the default
    /// [`InstanceError::UnsupportedOperation`], and its content is shown by file alone.
    ///
    /// A provider that names authors only by another request may leave
    /// [`ContentMetadata::author`] out and give [`ContentMetadata::author_ref`] instead: the
    /// core asks [`Self::get_authors`] for it apart, so that request failing does not fail
    /// this one.
    async fn get_contents_metadata(
        &self,
        content_ids: &[ContentId],
    ) -> Result<Vec<ContentMetadata>, InstanceError> {
        let _ = content_ids;
        Err(self.unsupported("get_contents_metadata"))
    }

    /// Who authors projects, by the [`ContentMetadata::author_ref`]s this provider gave them,
    /// asked in one go for a whole instance.
    ///
    /// A ref the provider does not know is left out, not an error. A provider that gives no
    /// refs keeps the default [`InstanceError::UnsupportedOperation`].
    async fn get_authors(
        &self,
        author_refs: &[String],
    ) -> Result<Vec<ContentAuthor>, InstanceError> {
        let _ = author_refs;
        Err(self.unsupported("get_authors"))
    }

    /// What the provider says about each of `version_ids` — the version number its authors
    /// gave it, its title — to show installed files by, asked in one go for a whole instance.
    ///
    /// The ids are the provider's own ids of versions, as
    /// [`ContentFileUpdateInfo::version`](crate::features::instance::ContentFileUpdateInfo)
    /// records them. An id the provider does not know is left out, not an error. A provider
    /// that cannot describe its versions keeps the default
    /// [`InstanceError::UnsupportedOperation`], and its files are shown without a version.
    async fn get_versions_metadata(
        &self,
        version_ids: &[ContentVersionId],
    ) -> Result<Vec<ContentVersionMetadata>, InstanceError> {
        let _ = version_ids;
        Err(self.unsupported("get_versions_metadata"))
    }

    /// Whether [`Self::identify_files`] is implemented, to be asked before the files are read to
    /// hash them.
    fn identifies_files(&self) -> bool {
        false
    }

    /// Which contents the files with these sha1 digests are, asked in one go for a whole instance:
    /// for files whose source nobody recorded (imported, shipped by a pack as they are, put there
    /// by hand).
    ///
    /// Any version of a content is told, not only the current one. A digest the provider does not
    /// know is left out, not an error, and so is one of a file that is not the content itself but
    /// comes along with it (its sources, a resource pack).
    async fn identify_files(
        &self,
        sha1s: &[FileHash],
    ) -> Result<HashMap<FileHash, PublishedFile>, InstanceError> {
        let _ = sha1s;
        Err(self.unsupported("identify_files"))
    }

    async fn check_compatibility(
        &self,
        instance_ids: &[Instance],
        content_item: &ContentCompatibilityCheckParams,
    ) -> Result<HashMap<InstanceId, ContentCompatibilityResult>, InstanceError>;

    /// The error of a method this provider does not implement; `operation` is the method's name.
    fn unsupported(&self, operation: &'static str) -> InstanceError {
        InstanceError::UnsupportedOperation {
            provider_id: self.provider_id(),
            operation,
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use crate::features::instance::{CapabilityId, CapabilityMetadata, ResolveTarget};

    use super::*;
    use crate::shared::web_url::HttpsUrl;

    /// A provider that implements none of the resolve methods.
    struct BareProvider {
        metadata: ContentProviderCapabilityMetadata,
    }

    impl BareProvider {
        fn new() -> Self {
            Self {
                metadata: ContentProviderCapabilityMetadata {
                    base: CapabilityMetadata {
                        id: CapabilityId::from_static("bare"),
                        name: "Bare".into(),
                        description: None,
                        icon: None,
                    },
                    platform: None,
                },
            }
        }
    }

    #[async_trait]
    impl ContentProvider for BareProvider {
        fn metadata(&self) -> &ContentProviderCapabilityMetadata {
            &self.metadata
        }

        fn provider_id(&self) -> ProviderId {
            ProviderId::from_parts("plugin", &self.metadata.base.id).unwrap()
        }

        async fn search(
            &self,
            _: ContentSearchParams,
        ) -> Result<ContentSearchResult, InstanceError> {
            unimplemented!()
        }

        async fn get_content(&self, _: ContentId) -> Result<ContentItem, InstanceError> {
            unimplemented!()
        }

        async fn list_versions(&self, _: ContentId) -> Result<Vec<ContentVersion>, InstanceError> {
            unimplemented!()
        }

        async fn check_compatibility(
            &self,
            _: &[Instance],
            _: &ContentCompatibilityCheckParams,
        ) -> Result<HashMap<InstanceId, ContentCompatibilityResult>, InstanceError> {
            unimplemented!()
        }
    }

    fn assert_unsupported(err: InstanceError, expected_operation: &str) {
        let InstanceError::UnsupportedOperation {
            provider_id,
            operation,
        } = err
        else {
            panic!("expected UnsupportedOperation, got {err:?}")
        };
        assert_eq!(provider_id.to_string(), "plugin#bare");
        assert_eq!(operation, expected_operation);
    }

    /// The default resolve methods answer with the provider's full id, and their futures can be
    /// spawned from behind `dyn ContentProvider` (they are `Send`).
    #[tokio::test]
    async fn should_report_resolve_methods_as_unsupported_when_the_provider_lacks_them() {
        let provider: Arc<dyn ContentProvider> = Arc::new(BareProvider::new());

        let file = tokio::spawn({
            let provider = provider.clone();
            async move {
                provider
                    .resolve_file(
                        &ContentId::try_from("AANobbMI").unwrap(),
                        None,
                        &GameVersion::from_static("1.21.1"),
                        Some("fabric"),
                    )
                    .await
            }
        });
        let plan = tokio::spawn({
            let provider = provider.clone();
            async move {
                provider
                    .resolve_install_plan(
                        ResolveInstallPlanParams {
                            content_id: ContentId::try_from("AANobbMI").unwrap(),
                            version: None,
                            installed_version: None,
                            content_type: None,
                            target: ResolveTarget::New,
                        },
                        &|_| {},
                    )
                    .await
            }
        });
        let pack = tokio::spawn({
            let provider = provider.clone();
            async move {
                provider
                    .resolve_pack_metadata(PackSource::Url(
                        HttpsUrl::parse("https://example.com/pack.toml").unwrap(),
                    ))
                    .await
            }
        });

        assert_unsupported(file.await.unwrap().unwrap_err(), "resolve_file");
        assert_unsupported(plan.await.unwrap().unwrap_err(), "resolve_install_plan");
        assert_unsupported(pack.await.unwrap().unwrap_err(), "resolve_pack_metadata");
    }

    #[tokio::test]
    async fn should_report_contents_metadata_as_unsupported_when_the_provider_lacks_it() {
        let provider: Arc<dyn ContentProvider> = Arc::new(BareProvider::new());

        let metadata = tokio::spawn({
            let provider = provider.clone();
            async move {
                provider
                    .get_contents_metadata(&[ContentId::try_from("AANobbMI").unwrap()])
                    .await
            }
        });

        assert_unsupported(
            metadata.await.unwrap().unwrap_err(),
            "get_contents_metadata",
        );
    }

    #[tokio::test]
    async fn should_report_versions_metadata_as_unsupported_when_the_provider_lacks_it() {
        let provider: Arc<dyn ContentProvider> = Arc::new(BareProvider::new());

        let metadata = tokio::spawn({
            let provider = provider.clone();
            async move {
                provider
                    .get_versions_metadata(&[ContentVersionId::try_from("IZskON6d").unwrap()])
                    .await
            }
        });

        assert_unsupported(
            metadata.await.unwrap().unwrap_err(),
            "get_versions_metadata",
        );
    }

    #[tokio::test]
    async fn should_report_a_version_as_unsupported_when_the_provider_lacks_it() {
        let provider: Arc<dyn ContentProvider> = Arc::new(BareProvider::new());

        let version = tokio::spawn({
            let provider = provider.clone();
            async move {
                provider
                    .get_version(&ContentVersionId::try_from("v1").unwrap())
                    .await
            }
        });

        assert_unsupported(version.await.unwrap().unwrap_err(), "get_version");
    }

    #[tokio::test]
    async fn should_report_authors_as_unsupported_when_the_provider_lacks_them() {
        let provider: Arc<dyn ContentProvider> = Arc::new(BareProvider::new());

        let authors = tokio::spawn({
            let provider = provider.clone();
            async move { provider.get_authors(&["team:abc".to_owned()]).await }
        });

        assert_unsupported(authors.await.unwrap().unwrap_err(), "get_authors");
    }
}
