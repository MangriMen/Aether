use std::{io::Read, path::Path, sync::Arc};

use bytes::Bytes;

use crate::shared::{
    cache::domain::AssetError,
    image::{looks_like_svg, sniff_image_extension},
    limits::MAX_ASSET_BYTES,
};

/// An image the UI may be given: of a known format, within the limit, an SVG already sanitized.
pub(super) struct ImageFile {
    pub bytes: Bytes,
    /// By the content, not by the name of the source.
    pub ext: &'static str,
}

/// The only way a file the user or a plugin named becomes something the UI shows.
pub(super) async fn read_image(source: &Path) -> Result<ImageFile, AssetError> {
    let data = read_limited(source, MAX_ASSET_BYTES).await?;
    let (data, ext) = if let Some(ext) = sniff_image_extension(&data) {
        (data, ext)
    } else if looks_like_svg(&data) {
        (sanitize_svg(data).await?, "svg")
    } else {
        return Err(AssetError::NotAnImage);
    };
    Ok(ImageFile {
        bytes: Bytes::from_owner(data),
        ext,
    })
}

async fn read_limited(source: &Path, limit: u64) -> Result<Vec<u8>, AssetError> {
    let source = source.to_owned();
    tokio::task::spawn_blocking(move || {
        // Looked at before it is opened: opening a pipe with no writer would block for good.
        if !std::fs::metadata(&source)?.is_file() {
            return Ok(Err(AssetError::NotAnImage));
        }
        let file = std::fs::File::open(&source)?;
        if file.metadata()?.len() > limit {
            return Ok(Err(AssetError::TooLarge { limit }));
        }
        // The length can grow after the check, so the read is bounded too.
        let mut data = Vec::new();
        file.take(limit + 1).read_to_end(&mut data)?;
        Ok(if data.len() as u64 > limit {
            Err(AssetError::TooLarge { limit })
        } else {
            Ok(data)
        })
    })
    .await
    .map_err(|err| AssetError::ReadSource(Arc::new(std::io::Error::other(err))))?
    .map_err(|err| AssetError::ReadSource(Arc::new(err)))?
}

/// An SVG is a document that can carry scripts and references to other files, and the asset is
/// served to the UI as it is stored, so what can run or fetch is stripped first. A file that
/// does not parse is no image.
async fn sanitize_svg(data: Vec<u8>) -> Result<Vec<u8>, AssetError> {
    tokio::task::spawn_blocking(move || {
        let mut clean = Vec::with_capacity(data.len());
        svg_hush::Filter::new()
            .filter(data.as_slice(), &mut clean)
            .map(|()| clean)
            .map_err(|_| AssetError::NotAnImage)
    })
    .await
    .map_err(|err| AssetError::ReadSource(Arc::new(std::io::Error::other(err))))?
}
