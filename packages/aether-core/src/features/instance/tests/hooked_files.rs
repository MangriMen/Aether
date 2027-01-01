//! The real file service with a hook around the move of a file into the instance.
use std::path::Path;

use async_trait::async_trait;

use crate::features::instance::{
    ContentPath, ContentType, InstanceError, InstanceId,
    app::{ContentFileService, LocatedContentFile},
    infra::FsContentFileService,
};

#[async_trait]
pub(super) trait MoveInHook: Send + Sync {
    /// An error fails the move, which is not made then.
    async fn before(&self, content_path: &str, temp_path: &Path) -> Result<(), InstanceError>;

    /// The file is in.
    async fn after(&self, _content_path: &str) {}

    /// The files are about to be listed.
    fn on_list(&self) {}

    /// A file is about to be looked for.
    async fn before_locate(&self) {}
}

pub(super) struct HookedFiles<H> {
    pub(super) real: FsContentFileService,
    pub(super) hook: H,
}

#[async_trait]
impl<H: MoveInHook> ContentFileService for HookedFiles<H> {
    async fn remove_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError> {
        self.real
            .remove_content_files(instance_id, content_paths)
            .await
    }

    async fn enable_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError> {
        self.real
            .enable_content_files(instance_id, content_paths)
            .await
    }

    async fn disable_content_files(
        &self,
        instance_id: &InstanceId,
        content_paths: &[ContentPath],
    ) -> Result<(), InstanceError> {
        self.real
            .disable_content_files(instance_id, content_paths)
            .await
    }

    async fn locate_content_file(
        &self,
        instance_id: &InstanceId,
        content_path: &ContentPath,
    ) -> Result<Option<LocatedContentFile>, InstanceError> {
        self.hook.before_locate().await;
        self.real
            .locate_content_file(instance_id, content_path)
            .await
    }

    async fn list_content_files(
        &self,
        instance_id: &InstanceId,
        content_type: ContentType,
    ) -> Result<Vec<ContentPath>, InstanceError> {
        self.hook.on_list();
        self.real
            .list_content_files(instance_id, content_type)
            .await
    }

    async fn move_content_file_out(
        &self,
        instance_id: &InstanceId,
        content_path: &str,
        destination: &Path,
    ) -> Result<bool, InstanceError> {
        self.real
            .move_content_file_out(instance_id, content_path, destination)
            .await
    }

    async fn install_content_file(
        &self,
        instance_id: &InstanceId,
        content_path: &str,
        temp_path: &Path,
    ) -> Result<(), InstanceError> {
        self.hook.before(content_path, temp_path).await?;
        self.real
            .install_content_file(instance_id, content_path, temp_path)
            .await?;
        self.hook.after(content_path).await;
        Ok(())
    }
}
