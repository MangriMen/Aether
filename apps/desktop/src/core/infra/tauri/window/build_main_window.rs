use tauri::{AppHandle, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

use super::{close_guard::guard_close_with_running_games, navigation_guard::guard_navigation};

const WINDOW_TITLE: &str = "Aether";

const DEFAULT_SIZE: (f64, f64) = (1024.0, 640.0);
const MIN_SIZE: (f64, f64) = (768.0, 480.0);

pub fn get_main_window_state_flags() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED
}

/// Builds and configures the main application window
pub fn build_main_window<R: tauri::Runtime>(
    app_handle: &AppHandle<R>,
    label: &str,
    transparent: bool,
    visible: bool,
) -> tauri::Result<WebviewWindow<R>> {
    const ENTRY_POINT: &str = "index.html";

    let mut builder =
        WebviewWindowBuilder::new(app_handle, label, WebviewUrl::App(ENTRY_POINT.into()))
            .title(WINDOW_TITLE)
            .inner_size(DEFAULT_SIZE.0, DEFAULT_SIZE.1)
            .min_inner_size(MIN_SIZE.0, MIN_SIZE.1)
            .decorations(false)
            .focused(true)
            .visible(visible);

    // Apply platform-specific transparency settings
    #[cfg(target_os = "windows")]
    {
        // The window's own GDI surface starts opaque, white or with a copy of the screen, and nothing
        // erases it: seen through the webview, it would cover the desktop, Mica and Acrylic.
        builder = builder
            .transparent(transparent)
            .no_redirection_bitmap(transparent)
            .shadow(true);
    }

    #[cfg(target_os = "macos")]
    {
        #[cfg(feature = "macos-private-api")]
        {
            builder = builder.transparent(transparent).shadow(true);
        }
    }

    #[cfg(target_os = "linux")]
    {
        builder = builder.transparent(transparent);
    }

    // The address stays in the config of a release build, where it must not be allowed
    let dev_url = app_handle
        .config()
        .build
        .dev_url
        .clone()
        .filter(|_| tauri::is_dev());
    let window = guard_navigation(builder, dev_url).build()?;
    guard_close_with_running_games(&window);

    Ok(window)
}
