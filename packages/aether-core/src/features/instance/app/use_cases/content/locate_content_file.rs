use std::{path::PathBuf, sync::Arc};

use async_trait::async_trait;

use crate::features::{
    instance::{
        ContentPath, InstanceError, InstanceId,
        app::{ContentFileService, install_path, ports::LocateContentFileUseCasePort},
    },
    settings::LocationInfo,
};

/// Where a content file is on disk, for a frontend that shows it to the user.
pub struct LocateContentFileUseCase {
    content_file_service: Arc<dyn ContentFileService>,
    location_info: Arc<LocationInfo>,
}

impl LocateContentFileUseCase {
    pub fn new(
        content_file_service: Arc<dyn ContentFileService>,
        location_info: Arc<LocationInfo>,
    ) -> Self {
        Self {
            content_file_service,
            location_info,
        }
    }
}

#[async_trait]
impl LocateContentFileUseCasePort for LocateContentFileUseCase {
    async fn execute(
        &self,
        instance_id: InstanceId,
        content_path: ContentPath,
    ) -> Result<Option<PathBuf>, InstanceError> {
        let file = self
            .content_file_service
            .locate_content_file(&instance_id, &content_path)
            .await?;

        // Under the instance folder as it is configured, not as the file service resolved it:
        // the file manager does not open every resolved form (a network share).
        Ok(file.map(|file| {
            self.location_info
                .instance_dir(&instance_id)
                .join(install_path(&content_path, file.disabled))
        }))
    }
}
