use aether_core_plugin_api::v0::ManualDownloadDto;

use crate::{
    features::{
        instance::{ContentPath, ManualDownload},
        plugins::infra::extism::host_functions::sanitize_log_message,
    },
    shared::{
        limits::{MAX_MANUAL_DOWNLOAD_NAME_CHARS, MAX_MANUAL_DOWNLOADS},
        web_url::HttpUrl,
    },
};

/// The files a plugin asks the user to download. The launcher opens the address in a browser and
/// the folder in the instance, so one that is no web address, or leads out of the instance, is
/// left out: the plugin's message still tells of it.
pub(crate) fn manual_downloads(downloads: &[ManualDownloadDto]) -> Vec<ManualDownload> {
    let named = downloads.len();
    let downloads: Vec<_> = downloads
        .iter()
        .filter_map(manual_download)
        .take(MAX_MANUAL_DOWNLOADS)
        .collect();
    if downloads.len() < named {
        tracing::warn!(
            "Left out {} of {named} files to download by hand: an invalid address or path, or too many",
            named - downloads.len()
        );
    }
    downloads
}

fn manual_download(download: &ManualDownloadDto) -> Option<ManualDownload> {
    let url = HttpUrl::parse(&download.url).ok()?;
    // Shown to the user, so text that would read as another path is refused, not escaped: an
    // escaped path is not where the file goes.
    let path = ContentPath::parse(&download.path)
        .ok()
        .filter(|path| sanitize_log_message(path.as_str()) == path.as_str())?;
    let name = match download.name.trim() {
        "" => path.file_name(),
        name => name,
    };

    Some(ManualDownload {
        name: sanitize_log_message(name)
            .chars()
            .take(MAX_MANUAL_DOWNLOAD_NAME_CHARS)
            .collect(),
        url,
        path,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn download(name: &str, url: &str, path: &str) -> ManualDownloadDto {
        ManualDownloadDto {
            name: name.to_owned(),
            url: url.to_owned(),
            path: path.to_owned(),
        }
    }

    #[test]
    fn should_leave_out_a_file_when_the_user_cannot_be_sent_for_it() {
        const PAGE: &str = "https://example.com/map";

        let downloads = manual_downloads(&[
            download("Script", "javascript:alert(1)", "mods/a.jar"),
            download("File", "file:///C:/Windows/calc.exe", "mods/b.jar"),
            download("Outside", PAGE, "../other/mods/c.jar"),
            download("Absolute", PAGE, "C:/mods/d.jar"),
            download("Launcher's", PAGE, ".metadata/e.jar"),
            download("Reordered", PAGE, "mods/f\u{202e}raj.exe"),
            download(" ", PAGE, "mods/map.jar"),
        ]);

        assert_eq!(
            downloads,
            [ManualDownload {
                name: "map.jar".to_owned(),
                url: HttpUrl::parse(PAGE).unwrap(),
                path: ContentPath::parse("mods/map.jar").unwrap(),
            }]
        );
    }

    #[test]
    fn should_escape_the_name_when_it_would_not_read_as_written() {
        let named = download("map\u{202e}\nraj", "https://example.com/", "mods/a.jar");

        assert_eq!(manual_downloads(&[named])[0].name, r"map\u{202e}\nraj");
    }

    #[test]
    fn should_cut_the_list_and_the_names_when_they_are_too_long() {
        let long = "n".repeat(MAX_MANUAL_DOWNLOAD_NAME_CHARS + 1);
        let listed =
            vec![download(&long, "https://example.com/", "mods/a.jar"); MAX_MANUAL_DOWNLOADS + 1];

        let downloads = manual_downloads(&listed);

        assert_eq!(downloads.len(), MAX_MANUAL_DOWNLOADS);
        assert_eq!(downloads[0].name.len(), MAX_MANUAL_DOWNLOAD_NAME_CHARS);
    }
}
