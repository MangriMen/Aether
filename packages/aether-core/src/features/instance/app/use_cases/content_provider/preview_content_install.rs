use std::sync::Arc;

use async_trait::async_trait;

use super::{
    content_dependencies::{ContentDependencies, SearchPurpose},
    install_request::{InstallRequest, origin_of, own_identity},
};
use crate::{
    features::instance::{
        ContentInstallParams, ContentInstallPreview, ContentProvider, InstanceError, PackStorage,
        app::ports::PreviewContentInstallUseCasePort,
    },
    shared::capability::CapabilityRegistry,
};

/// Tells what [`InstallContentUseCase`](super::InstallContentUseCase) would do with the same
/// params. It takes no lock and changes nothing, so the instance may be another one by the time
/// of the install, which finds its dependencies anew.
pub struct PreviewContentInstallUseCase {
    pack_storage: Arc<dyn PackStorage>,
    provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
    dependencies: Arc<ContentDependencies>,
}

impl PreviewContentInstallUseCase {
    pub fn new(
        pack_storage: Arc<dyn PackStorage>,
        provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>>,
        dependencies: Arc<ContentDependencies>,
    ) -> Self {
        Self {
            pack_storage,
            provider_registry,
            dependencies,
        }
    }

    pub async fn execute(
        &self,
        install_params: ContentInstallParams,
    ) -> Result<ContentInstallPreview, InstanceError> {
        // A modpack lists all it needs, and to ask for its plan is to download it.
        let ContentInstallParams::Atomic(atomic) = &install_params else {
            return Ok(ContentInstallPreview::default());
        };
        let skip_dependencies = atomic.skip_dependencies;

        let InstallRequest {
            provider,
            params,
            content_id,
        } = InstallRequest::of(
            &install_params,
            self.provider_registry.as_ref(),
            self.pack_storage.as_ref(),
        )
        .await?;
        let provider = provider.as_ref();
        let requested = params.target.clone();
        let named_version = params.version.clone();

        let plan = provider.resolve_install_plan(params, &|_| {}).await?;
        let origin = origin_of(provider, &plan, &requested, &content_id)?;
        let dependencies = if skip_dependencies {
            Vec::new()
        } else {
            self.dependencies
                .of_plan(
                    provider,
                    &plan,
                    &origin,
                    &content_id,
                    SearchPurpose::Preview,
                )
                .await?
                .dependencies
        };

        Ok(ContentInstallPreview {
            version_id: own_identity(provider, &plan)
                .map(|identity| identity.version.clone())
                .or(named_version),
            dependencies,
        })
    }
}

#[async_trait]
impl PreviewContentInstallUseCasePort for PreviewContentInstallUseCase {
    async fn execute(
        &self,
        install_params: ContentInstallParams,
    ) -> Result<ContentInstallPreview, InstanceError> {
        self.execute(install_params).await
    }
}
