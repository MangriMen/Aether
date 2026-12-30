use std::path::{Path, PathBuf};

use aether_core::shared::{
    cache::infra::AssetPreview,
    io::infra::{canonicalize, read_async},
};
use tauri::{
    AppHandle, Manager, Runtime,
    http::{
        Response, StatusCode,
        header::{ACCESS_CONTROL_ALLOW_ORIGIN, CACHE_CONTROL, CONTENT_TYPE},
    },
};

use crate::core::LocationInfoState;

pub const ASSET_PROTOCOL: &str = "aether-asset";

/// The address the webview loads the asset `path` from. The host is always there: without it the
/// first segment of `path` would be read as the host, and the handler looks only at the path.
pub fn format_asset_url(path: &str) -> String {
    #[cfg(target_os = "windows")]
    {
        format!("http://{ASSET_PROTOCOL}.localhost/{path}")
    }
    #[cfg(not(target_os = "windows"))]
    {
        format!("{ASSET_PROTOCOL}://localhost/{path}")
    }
}

pub async fn handle_asset_request<R: Runtime>(
    app_handle: AppHandle<R>,
    request: tauri::http::Request<Vec<u8>>,
    responder: tauri::UriSchemeResponder,
) {
    let assets_dir = app_handle.state::<LocationInfoState>().assets_cache_dir();
    let preview = app_handle.state::<AssetPreview>();

    responder.respond(serve_asset(&assets_dir, &preview, request.uri().path()).await);
}

/// A preview name is looked up in memory only and never falls through to the disk.
async fn serve_asset(
    assets_dir: &Path,
    preview: &AssetPreview,
    uri_path: &str,
) -> Response<Vec<u8>> {
    let asset_id = decode_asset_id(uri_path);

    if AssetPreview::is_preview_name(&asset_id) {
        return match preview.get(&asset_id) {
            // Kept by the webview, the image would outlive its name
            Some(content) => image_response(Path::new(&asset_id), content.to_vec(), "no-store"),
            None => empty_response(StatusCode::NOT_FOUND),
        };
    }

    let Some(file_path) = resolve_asset_path(assets_dir, &asset_id) else {
        return empty_response(StatusCode::NOT_FOUND);
    };

    match read_async(&file_path).await {
        Ok(content) => image_response(&file_path, content, "public, max-age=31536000, immutable"),
        Err(_) => empty_response(StatusCode::INTERNAL_SERVER_ERROR),
    }
}

/// Decoded once, before anything looks at the name: a check of the raw path would miss `%2f`.
fn decode_asset_id(uri_path: &str) -> String {
    percent_encoding::percent_decode_str(uri_path)
        .decode_utf8_lossy()
        .trim_start_matches('/')
        .to_owned()
}

/// The file of the asset store a decoded `asset_id` names, or `None` for anything else. The check
/// is made on the canonical paths: `../` or a symlink would otherwise walk out of the store.
fn resolve_asset_path(assets_dir: &Path, asset_id: &str) -> Option<PathBuf> {
    let canonical_dir = canonicalize(assets_dir).ok()?;
    let canonical_file = canonicalize(assets_dir.join(asset_id)).ok()?;

    (canonical_file.starts_with(&canonical_dir) && canonical_file.is_file())
        .then_some(canonical_file)
}

fn image_response(name: &Path, content: Vec<u8>, cache_control: &str) -> Response<Vec<u8>> {
    let mime = mime_guess::from_path(name)
        .first_or_octet_stream()
        .to_string();

    Response::builder()
        .header(CONTENT_TYPE, mime)
        .header(ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(CACHE_CONTROL, cache_control)
        .body(content)
        .unwrap()
}

fn empty_response(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder().status(status).body(Vec::new()).unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            let dir =
                std::env::temp_dir().join(format!("aether-protocols-{}", uuid::Uuid::new_v4()));
            std::fs::create_dir_all(dir.join("assets")).unwrap();
            Self(dir)
        }

        fn assets(&self) -> PathBuf {
            self.0.join("assets")
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn should_resolve_the_asset_when_it_is_in_the_store() {
        let temp = TempDir::new();
        std::fs::write(temp.assets().join("icon.png"), b"png").unwrap();

        let resolved = resolve_asset_path(&temp.assets(), "icon.png").unwrap();

        assert!(resolved.ends_with("icon.png"));
    }

    #[tokio::test]
    async fn should_serve_the_asset_when_asked_by_the_address_it_was_given() {
        let temp = TempDir::new();
        std::fs::create_dir(temp.assets().join("content-icons")).unwrap();

        for asset in ["icon.png", "content-icons/icon.png"] {
            std::fs::write(temp.assets().join(asset), b"png").unwrap();
            let url = format_asset_url(asset);
            let uri: tauri::http::Uri = url.parse().unwrap();

            let served = serve_asset(&temp.assets(), &AssetPreview::default(), uri.path()).await;

            assert_eq!(uri.path(), format!("/{asset}"), "{url}");
            assert_eq!(served.status(), StatusCode::OK, "{url}");
            assert_eq!(served.body(), b"png");
            assert_eq!(header(&served, CONTENT_TYPE), "image/png");
            assert_eq!(
                header(&served, CACHE_CONTROL),
                "public, max-age=31536000, immutable"
            );
        }
    }

    #[test]
    fn should_refuse_the_asset_when_it_does_not_exist() {
        let temp = TempDir::new();

        assert_eq!(resolve_asset_path(&temp.assets(), "missing.png"), None);
    }

    #[test]
    fn should_refuse_the_asset_when_the_path_leaves_the_store() {
        let temp = TempDir::new();
        std::fs::write(temp.0.join("secret.txt"), b"secret").unwrap();

        for uri in [
            "/../secret.txt",
            "/..%2fsecret.txt",
            "/%2e%2e/secret.txt",
            "/..%5csecret.txt",
        ] {
            assert_eq!(
                resolve_asset_path(&temp.assets(), &decode_asset_id(uri)),
                None,
                "{uri} must not leave the store"
            );
        }
    }

    fn header(response: &Response<Vec<u8>>, name: tauri::http::HeaderName) -> &str {
        response.headers()[name].to_str().unwrap()
    }

    #[tokio::test]
    async fn should_serve_the_preview_until_it_is_cleared() {
        let temp = TempDir::new();
        let png = b"\x89PNG\r\n\x1a\nicon";
        let source = temp.0.join("picked.png");
        std::fs::write(&source, png).unwrap();
        let preview = AssetPreview::default();

        let name = preview.show(&source).await.unwrap().unwrap();
        let uri: tauri::http::Uri = format_asset_url(&name).parse().unwrap();
        let shown = serve_asset(&temp.assets(), &preview, uri.path()).await;
        preview.clear();
        let cleared = serve_asset(&temp.assets(), &preview, uri.path()).await;

        assert_eq!(shown.status(), StatusCode::OK);
        assert_eq!(shown.body(), png);
        assert_eq!(header(&shown, CONTENT_TYPE), "image/png");
        assert_eq!(header(&shown, CACHE_CONTROL), "no-store");
        assert_eq!(cleared.status(), StatusCode::NOT_FOUND);
    }

    #[tokio::test]
    async fn should_not_look_for_a_preview_on_disk_when_no_image_has_the_name() {
        let temp = TempDir::new();
        std::fs::create_dir(temp.assets().join("pending-icon")).unwrap();
        std::fs::write(temp.assets().join("pending-icon/icon.png"), b"png").unwrap();
        std::fs::write(temp.assets().join("icon.png"), b"png").unwrap();
        let picked = temp.0.join("picked.png");
        std::fs::write(&picked, b"\x89PNG\r\n\x1a\n").unwrap();
        let preview = AssetPreview::default();
        preview.show(&picked).await.unwrap().unwrap();

        for uri in [
            "/pending-icon/icon.png".to_owned(),
            "/pending-icon%2ficon.png".to_owned(),
            "//pending-icon/icon.png".to_owned(),
            "/pending-icon/../icon.png".to_owned(),
            "/pending-icon/".to_owned(),
            format!("/pending-icon/{}", picked.display()),
        ] {
            let response = serve_asset(&temp.assets(), &preview, &uri).await;

            assert_eq!(response.status(), StatusCode::NOT_FOUND, "{uri}");
        }
    }
}
