use std::{path::Path, sync::Mutex};

use bytes::Bytes;
use uuid::Uuid;

use super::image_file::{ImageFile, read_image};
use crate::shared::cache::domain::AssetError;

/// The folder part of every preview name. The asset store has no such folder, so a preview and a
/// stored asset never share a name.
const PREVIEW_PREFIX: &str = "pending-icon/";

/// One image the user has picked but nothing stores yet, kept in memory for the UI to show.
///
/// Nothing is written to disk, as nothing would clean it up. The image stays until the next
/// successful [`Self::show`] or [`Self::clear`]; a page that reloads without clearing leaves it
/// until then.
#[derive(Default)]
pub struct AssetPreview {
    slot: Mutex<Slot>,
}

#[derive(Default)]
struct Slot {
    last_ticket: u64,
    /// The ticket of the last change made. Reads finish in any order, and an older one must
    /// neither replace a newer image nor come back after a clear.
    applied: u64,
    image: Option<(String, Bytes)>,
}

impl Slot {
    fn next_ticket(&mut self) -> u64 {
        self.last_ticket += 1;
        self.last_ticket
    }
}

impl AssetPreview {
    /// Whether `name` can only be a preview: such a name must not be looked up on disk.
    pub fn is_preview_name(name: &str) -> bool {
        name.starts_with(PREVIEW_PREFIX)
    }

    /// Shows `source` in place of the previous image and returns the name to [`Self::get`] it by,
    /// or `None` when a later `show` or `clear` was there first. A file that is refused changes
    /// nothing: the previous image stays.
    pub async fn show(&self, source: &Path) -> Result<Option<String>, AssetError> {
        let ticket = self.slot.lock().unwrap().next_ticket();
        let image = read_image(source).await?;
        Ok(self.put(ticket, image))
    }

    fn put(&self, ticket: u64, image: ImageFile) -> Option<String> {
        let mut slot = self.slot.lock().unwrap();
        if ticket < slot.applied {
            return None;
        }
        // Random, so that the name of one image says nothing about another
        let name = format!("{PREVIEW_PREFIX}{}.{}", Uuid::new_v4(), image.ext);
        slot.applied = ticket;
        slot.image = Some((name.clone(), image.bytes));
        Some(name)
    }

    pub fn get(&self, name: &str) -> Option<Bytes> {
        let slot = self.slot.lock().unwrap();
        slot.image
            .as_ref()
            .filter(|(shown, _)| shown == name)
            .map(|(_, bytes)| bytes.clone())
    }

    /// Drops the image, and the one still being read, if any.
    pub fn clear(&self) {
        let mut slot = self.slot.lock().unwrap();
        slot.applied = slot.next_ticket();
        slot.image = None;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shared::limits::MAX_ASSET_BYTES;

    const PNG: &[u8] = b"\x89PNG\r\n\x1a\nfirst";
    const OTHER_PNG: &[u8] = b"\x89PNG\r\n\x1a\nsecond";

    async fn show(preview: &AssetPreview, bytes: &[u8]) -> Result<Option<String>, AssetError> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("icon");
        std::fs::write(&path, bytes).unwrap();
        preview.show(&path).await
    }

    fn png(bytes: &'static [u8]) -> ImageFile {
        ImageFile {
            bytes: Bytes::from_static(bytes),
            ext: "png",
        }
    }

    #[tokio::test]
    async fn should_give_the_image_by_the_name_it_was_shown_under() {
        let preview = AssetPreview::default();

        let name = show(&preview, PNG).await.unwrap().unwrap();

        assert!(AssetPreview::is_preview_name(&name), "{name}");
        assert_eq!(Path::new(&name).extension().unwrap(), "png");
        assert_eq!(preview.get(&name).unwrap(), PNG);
    }

    #[tokio::test]
    async fn should_give_an_svg_without_what_runs_in_it() {
        let preview = AssetPreview::default();
        let svg = br#"<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><rect width="1" height="1"/></svg>"#;

        let name = show(&preview, svg).await.unwrap().unwrap();

        let shown = String::from_utf8(preview.get(&name).unwrap().to_vec()).unwrap();
        assert!(shown.contains("<rect"), "{shown}");
        assert!(
            !shown.contains("script") && !shown.contains("onload"),
            "{shown}"
        );
    }

    #[tokio::test]
    async fn should_keep_the_previous_image_when_the_new_file_is_refused() {
        let preview = AssetPreview::default();
        let name = show(&preview, PNG).await.unwrap().unwrap();
        let mut too_large = PNG.to_vec();
        too_large.resize(usize::try_from(MAX_ASSET_BYTES).unwrap() + 1, 0);

        let not_an_image = show(&preview, b"<html><script>").await;
        let too_large = show(&preview, &too_large).await;

        assert!(matches!(not_an_image, Err(AssetError::NotAnImage)));
        assert!(matches!(too_large, Err(AssetError::TooLarge { .. })));
        assert_eq!(preview.get(&name).unwrap(), PNG);
    }

    #[tokio::test]
    async fn should_forget_the_old_name_when_another_image_is_shown() {
        let preview = AssetPreview::default();
        let old = show(&preview, PNG).await.unwrap().unwrap();

        let new = show(&preview, OTHER_PNG).await.unwrap().unwrap();

        assert_eq!(preview.get(&old), None);
        assert_eq!(preview.get(&new).unwrap(), OTHER_PNG);
    }

    #[tokio::test]
    async fn should_forget_the_name_when_cleared() {
        let preview = AssetPreview::default();
        let name = show(&preview, PNG).await.unwrap().unwrap();

        preview.clear();

        assert_eq!(preview.get(&name), None);
    }

    #[test]
    fn should_not_show_an_image_when_it_was_cleared_while_being_read() {
        let runtime = tokio::runtime::Builder::new_current_thread()
            .max_blocking_threads(1)
            .build()
            .unwrap();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("icon");
        std::fs::write(&path, PNG).unwrap();
        let preview = AssetPreview::default();

        let shown = runtime.block_on(async {
            // The only thread that reads files is taken, so the read cannot end before the clear
            let (release, released) = std::sync::mpsc::channel::<()>();
            tokio::task::spawn_blocking(move || released.recv());
            let mut show = std::pin::pin!(preview.show(&path));
            assert!(futures::poll!(&mut show).is_pending());

            preview.clear();
            release.send(()).unwrap();
            show.await.unwrap()
        });

        assert_eq!(shown, None);
    }

    #[test]
    fn should_keep_the_newer_image_when_an_older_one_is_read_later() {
        let preview = AssetPreview::default();
        let ticket = || preview.slot.lock().unwrap().next_ticket();
        let (slow, fast) = (ticket(), ticket());

        let shown = preview.put(fast, png(OTHER_PNG)).unwrap();
        assert_eq!(preview.put(slow, png(PNG)), None);
        assert_eq!(preview.get(&shown).unwrap(), OTHER_PNG);
    }
}
