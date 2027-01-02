use std::sync::Arc;

use crate::features::instance::app::ports::{
    ChangeContentStateUseCasePort, CheckContentCompatibilityUseCasePort,
    CheckPackUpdateUseCasePort, ChoosePackFilesUseCasePort, ContentFileService,
    CreateInstanceGroupUseCasePort, CreateInstanceUseCasePort,
    CreateInstanceWithContentUseCasePort, EditInstanceGroupUseCasePort,
    EditInstanceIconUseCasePort, EditInstanceUseCasePort, FindContentDependentsUseCasePort,
    GetContentUseCasePort, GetContentVersionUseCasePort, GetInstanceUseCasePort,
    GetPinnedInstanceUseCasePort, GetSearchCapabilitiesUseCasePort, ImportContentUseCasePort,
    ImportInstanceUseCasePort, InstallContentUseCasePort, InstallPlanExecutorPort,
    InstanceFileService, InstanceInstallService, InstanceLaunchService, InstanceWatcherService,
    LaunchInstanceWithActiveAccountUseCasePort, LinkContentSourcesUseCasePort,
    ListBrokenInstancesUseCasePort, ListContentUseCasePort, ListContentVersionsUseCasePort,
    ListImportersUseCasePort, ListInstanceGroupsUseCasePort, ListInstancesUseCasePort,
    ListOptionalPackFilesUseCasePort, ListPackFilesUseCasePort, ListProvidersUseCasePort,
    LocateContentFileUseCasePort, MoveInstanceGroupUseCasePort, PinInstanceUseCasePort,
    PreviewContentInstallUseCasePort, RemoveBrokenInstanceUseCasePort, RemoveContentUseCasePort,
    RemoveInstanceGroupUseCasePort, RemoveInstanceUseCasePort, SearchContentUseCasePort,
    StopInstanceUseCasePort, UnlinkContentSourceUseCasePort, UnpinInstanceUseCasePort,
    UpdateInstanceUseCasePort,
};
use crate::features::instance::app::{ContentInstalls, LaunchCancellations};

pub trait InstanceCrudPort {
    fn create_instance_use_case(&self) -> Arc<dyn CreateInstanceUseCasePort>;
    fn create_instance_with_content_use_case(
        &self,
    ) -> Arc<dyn CreateInstanceWithContentUseCasePort>;
    fn get_instance_use_case(&self) -> Arc<dyn GetInstanceUseCasePort>;
    fn list_instances_use_case(&self) -> Arc<dyn ListInstancesUseCasePort>;
    fn get_pinned_instance_use_case(&self) -> Arc<dyn GetPinnedInstanceUseCasePort>;
    fn pin_instance_use_case(&self) -> Arc<dyn PinInstanceUseCasePort>;
    fn unpin_instance_use_case(&self) -> Arc<dyn UnpinInstanceUseCasePort>;
    fn list_broken_instances_use_case(&self) -> Arc<dyn ListBrokenInstancesUseCasePort>;
    fn remove_broken_instance_use_case(&self) -> Arc<dyn RemoveBrokenInstanceUseCasePort>;
    fn edit_instance_use_case(&self) -> Arc<dyn EditInstanceUseCasePort>;
    fn edit_instance_icon_use_case(&self) -> Arc<dyn EditInstanceIconUseCasePort>;
    fn remove_instance_use_case(&self) -> Arc<dyn RemoveInstanceUseCasePort>;
    fn update_instance_use_case(&self) -> Arc<dyn UpdateInstanceUseCasePort>;
    fn check_pack_update_use_case(&self) -> Arc<dyn CheckPackUpdateUseCasePort>;
    fn list_pack_files_use_case(&self) -> Arc<dyn ListPackFilesUseCasePort>;
    fn choose_pack_files_use_case(&self) -> Arc<dyn ChoosePackFilesUseCasePort>;
}

/// The groups the user sorts instances into.
pub trait InstanceGroupsPort {
    fn list_instance_groups_use_case(&self) -> Arc<dyn ListInstanceGroupsUseCasePort>;
    fn create_instance_group_use_case(&self) -> Arc<dyn CreateInstanceGroupUseCasePort>;
    fn edit_instance_group_use_case(&self) -> Arc<dyn EditInstanceGroupUseCasePort>;
    fn move_instance_group_use_case(&self) -> Arc<dyn MoveInstanceGroupUseCasePort>;
    fn remove_instance_group_use_case(&self) -> Arc<dyn RemoveInstanceGroupUseCasePort>;
}

pub trait InstanceLifecyclePort {
    fn import_instance_use_case(&self) -> Arc<dyn ImportInstanceUseCasePort>;
    fn list_importers_use_case(&self) -> Arc<dyn ListImportersUseCasePort>;
    fn list_optional_pack_files_use_case(&self) -> Arc<dyn ListOptionalPackFilesUseCasePort>;
    /// The launches in progress.
    fn launch_cancellations(&self) -> Arc<LaunchCancellations>;
    fn stop_instance_use_case(&self) -> Arc<dyn StopInstanceUseCasePort>;
    fn launch_instance_with_active_account_use_case(
        &self,
    ) -> Arc<dyn LaunchInstanceWithActiveAccountUseCasePort>;
}

pub trait ContentManagementPort {
    fn change_content_state_use_case(&self) -> Arc<dyn ChangeContentStateUseCasePort>;
    fn import_content_use_case(&self) -> Arc<dyn ImportContentUseCasePort>;
    fn list_content_use_case(&self) -> Arc<dyn ListContentUseCasePort>;
    fn locate_content_file_use_case(&self) -> Arc<dyn LocateContentFileUseCasePort>;
    fn remove_content_use_case(&self) -> Arc<dyn RemoveContentUseCasePort>;
}

pub trait ContentProviderPort {
    fn search_content_use_case(&self) -> Arc<dyn SearchContentUseCasePort>;
    fn get_search_capabilities_use_case(&self) -> Arc<dyn GetSearchCapabilitiesUseCasePort>;
    fn get_content_use_case(&self) -> Arc<dyn GetContentUseCasePort>;
    /// The content installs in progress.
    fn content_installs(&self) -> Arc<ContentInstalls>;
    fn install_content_use_case(&self) -> Arc<dyn InstallContentUseCasePort>;
    fn preview_content_install_use_case(&self) -> Arc<dyn PreviewContentInstallUseCasePort>;
    fn find_content_dependents_use_case(&self) -> Arc<dyn FindContentDependentsUseCasePort>;
    fn link_content_sources_use_case(&self) -> Arc<dyn LinkContentSourcesUseCasePort>;
    fn unlink_content_source_use_case(&self) -> Arc<dyn UnlinkContentSourceUseCasePort>;
    fn install_plan_executor(&self) -> Arc<dyn InstallPlanExecutorPort>;
    fn check_content_compatibility_use_case(&self)
    -> Arc<dyn CheckContentCompatibilityUseCasePort>;
    fn get_content_version_use_case(&self) -> Arc<dyn GetContentVersionUseCasePort>;
    fn list_content_versions_use_case(&self) -> Arc<dyn ListContentVersionsUseCasePort>;
    fn list_providers_use_case(&self) -> Arc<dyn ListProvidersUseCasePort>;
}

pub trait InstanceServicesPort {
    fn instance_install_service(&self) -> Arc<dyn InstanceInstallService>;
    fn instance_launch_service(&self) -> Arc<dyn InstanceLaunchService>;
    fn instance_watcher_service(&self) -> Arc<dyn InstanceWatcherService>;
    fn instance_file_service(&self) -> Arc<dyn InstanceFileService>;
    fn content_file_service(&self) -> Arc<dyn ContentFileService>;
}

/// Super-trait combining all instance sub-traits for convenience.
///
/// Consumers that need only a subset should depend on the
/// specific sub-trait instead.
pub trait InstanceFeature:
    InstanceCrudPort
    + InstanceGroupsPort
    + InstanceLifecyclePort
    + ContentManagementPort
    + ContentProviderPort
    + InstanceServicesPort
{
}

impl<T> InstanceFeature for T where
    T: InstanceCrudPort
        + InstanceGroupsPort
        + InstanceLifecyclePort
        + ContentManagementPort
        + ContentProviderPort
        + InstanceServicesPort
{
}
