use tauri::{Manager, Runtime, Url, WebviewWindowBuilder, webview::NewWindowResponse};

/// Keeps the window on the app's own pages. The webview renders third-party markdown, so a link,
/// a form or a download in it must not replace the launcher, open a window of its own or write
/// a file.
pub fn guard_navigation<R: Runtime, M: Manager<R>>(
    builder: WebviewWindowBuilder<'_, R, M>,
    dev_url: Option<Url>,
) -> WebviewWindowBuilder<'_, R, M> {
    let new_window_dev_url = dev_url.clone();

    builder
        .on_navigation(move |url| {
            let allowed = is_app_url(url, dev_url.as_ref());
            if !allowed {
                // The path and the query may hold anything, so they stay out of the log
                tracing::warn!(
                    scheme = url.scheme(),
                    host = url.host_str(),
                    "Blocked a navigation away from the app"
                );
            }
            allowed
        })
        .on_new_window(move |url, _| {
            if is_external_url(&url, new_window_dev_url.as_ref()) {
                // Off the UI thread: this handler runs on it
                tauri::async_runtime::spawn_blocking(move || {
                    if let Err(err) = tauri_plugin_opener::open_url(url.as_str(), None::<&str>) {
                        tracing::warn!("Could not open a link in the browser: {err}");
                    }
                });
            }
            NewWindowResponse::Deny
        })
        .on_download(|_, _| false)
}

/// `dev_url` is the dev server's address, `None` outside development.
fn is_app_url(url: &Url, dev_url: Option<&Url>) -> bool {
    // Compared part by part: `Url::origin` of a custom scheme is not equal even to itself
    let is_at = |scheme: &str, host: Option<&str>, port: Option<u16>| {
        url.scheme() == scheme && url.host_str() == host && url.port_or_known_default() == port
    };

    is_at("tauri", Some("localhost"), None)
        || is_at("http", Some("tauri.localhost"), Some(80))
        || dev_url
            .is_some_and(|dev| is_at(dev.scheme(), dev.host_str(), dev.port_or_known_default()))
}

/// What may be handed to the system. The opener's permissions do not apply to calls from Rust.
/// The app's own pages are `http` too on Windows, and no browser can open them.
fn is_external_url(url: &Url, dev_url: Option<&Url>) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto") && !is_app_url(url, dev_url)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(value: &str) -> Url {
        Url::parse(value).unwrap()
    }

    #[test]
    fn should_allow_the_app_pages_when_built_for_release() {
        for allowed in [
            "tauri://localhost",
            "tauri://localhost/index.html",
            "http://tauri.localhost/",
            "http://tauri.localhost/instances/a?tab=logs#top",
        ] {
            assert!(is_app_url(&url(allowed), None), "{allowed}");
        }
    }

    #[test]
    fn should_block_other_addresses_when_built_for_release() {
        for blocked in [
            "https://example.com/",
            "http://tauri.localhost.evil.test/",
            "http://tauri.localhost@evil.test/",
            "http://tauri.localhost:9555/",
            "https://tauri.localhost/",
            "http://aether-asset.localhost/icon.svg",
            "aether-asset://localhost/icon.svg",
            "http://localhost:1420/",
            "file:///C:/Windows/win.ini",
        ] {
            assert!(!is_app_url(&url(blocked), None), "{blocked}");
        }
    }

    #[test]
    fn should_allow_only_the_dev_server_when_in_development() {
        let dev = url("http://localhost:1420");

        assert!(is_app_url(&url("http://localhost:1420/a"), Some(&dev)));
        assert!(!is_app_url(&url("http://localhost:1421/"), Some(&dev)));
        assert!(!is_app_url(&url("https://localhost:1420/"), Some(&dev)));
    }

    #[test]
    fn should_hand_only_web_and_mail_links_to_the_system() {
        for external in ["http://a.test/", "https://a.test/", "mailto:a@a.test"] {
            assert!(is_external_url(&url(external), None), "{external}");
        }
        for other in [
            "http://tauri.localhost/instances/a",
            "file:///etc/passwd",
            "tel:123",
            "ms-settings:",
            "steam://run/1",
        ] {
            assert!(!is_external_url(&url(other), None), "{other}");
        }
        let dev = url("http://localhost:1420");
        assert!(!is_external_url(
            &url("http://localhost:1420/a"),
            Some(&dev)
        ));
    }
}
