pub const APPLICATION_PLUGIN_NAME: &str = "application";

pub const AUTH_PLUGIN_NAME: &str = "auth";
pub const EVENTS_PLUGIN_NAME: &str = "events";
pub const GAME_LOG_PLUGIN_NAME: &str = "game-log";
pub const INSTANCE_PLUGIN_NAME: &str = "instance";
pub const JAVA_PLUGIN_NAME: &str = "java";
pub const MINECRAFT_PLUGIN_NAME: &str = "minecraft";
pub const PLUGIN_PLUGIN_NAME: &str = "plugin";
pub const PROCESS_PLUGIN_NAME: &str = "process";
pub const SETTINGS_PLUGIN_NAME: &str = "settings";
pub const UPDATE_PLUGIN_NAME: &str = "update";

macro_rules! application_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            recreate_window,
            quit_app,
            set_close_confirmation_ready,
            reveal_in_explorer,
        ]
    };
}

macro_rules! auth_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            list_accounts,
            create_offline_account,
            change_account,
            logout,
        ]
    };
}

macro_rules! events_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            list_progress_bars,
            cancel_progress,
        ]
    };
}

macro_rules! game_log_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            list_logs,
            read_log,
        ]
    };
}

macro_rules! instance_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            create,
            create_with_content,
            import,
            list_importers,
            list_optional_files_of_source,
            list_optional_files_of_instance,
            list,
            list_broken,
            get_pinned,
            pin,
            unpin,
            list_groups,
            create_group,
            edit_group,
            move_group,
            remove_group,
            get,
            get_dir,
            remove_broken,
            install,
            update,
            check_pack_update,
            list_pack_files,
            choose_pack_files,
            remove_pack_file,
            edit,
            remove,
            launch,
            list_launching,
            stop,
            import_contents,
            list_content,
            list_contents,
            get_content_file_path,
            install_content,
            preview_content_install,
            enable_contents,
            disable_contents,
            find_content_dependents,
            link_content_sources,
            unlink_content_source,
            remove_contents,
            list_content_providers,
            search_content,
            get_search_capabilities,
            check_compatibility,
            get_content,
            list_content_version,
            get_content_version,
            edit_icon,
            preview_icon,
            clear_icon_preview,
            list_content_installs
        ]
    };
}

macro_rules! java_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            list,
            edit,
            remove,
            install,
            test_jre,
            discover,
            get_active_installations
        ]
    };
}

macro_rules! minecraft_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            get_minecraft_version_manifest,
            get_loader_version_manifest,
        ]
    };
}

macro_rules! plugin_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            import,
            preview_plugin_import,
            sync,
            list,
            list_skipped_dirs,
            get,
            remove,
            enable,
            force_enable,
            preview_plugin_permissions,
            confirm_plugin_permissions,
            decline_new_plugin_access,
            disable,
            reload,
            get_settings,
            get_readme,
            edit_settings,
            grant_folder_access,
            grant_host_access,
            grant_local_host_access,
            is_wide_allowed_host,
            open_plugins_folder,
            get_api_version,
            get_plugin_source,
            check_for_updates,
            preview_plugin_update,
            update_plugin,
            get_available_providers,
            list_plugin_releases,
            preview_plugin_release,
            install_plugin_from_provider,
            list_pending_command_approvals,
            answer_command_approval,
        ]
    };
}

macro_rules! process_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            list,
            take_skipped_hook_notices,
        ]
    };
}

macro_rules! settings_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            get,
            edit,
            get_max_ram,
            clear_cache,
            get_cache_usage,
            is_cache_busy,
            get_storage_usage,
            get_default_instance_settings,
            edit_default_instance_settings,
            get_app_settings,
            edit_app_settings,
            list_system_fonts,
        ]
    };
}

macro_rules! update_commands {
    ($($tokens:tt)*) => {
        $($tokens)* [
            check_for_updates,
            install_update,
            games_carry_on_update,
        ]
    };
}

pub(crate) use application_commands;

pub(crate) use auth_commands;
pub(crate) use events_commands;
pub(crate) use game_log_commands;
pub(crate) use instance_commands;
pub(crate) use java_commands;
pub(crate) use minecraft_commands;
pub(crate) use plugin_commands;
pub(crate) use process_commands;
pub(crate) use settings_commands;
pub(crate) use update_commands;
