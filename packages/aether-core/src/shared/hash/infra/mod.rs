use std::{
    io::Read,
    path::{Path, PathBuf},
};

use sha2::{Digest, Sha256, Sha512};
use tokio::task::{JoinError, spawn_blocking};

use crate::shared::hash::{FileHash, HashAlgorithm};

/// The hashing runs on the blocking pool, so the error is that task failing to finish: it
/// panicked, or the runtime shut down under it.
fn task_failed(err: JoinError) -> std::io::Error {
    std::io::Error::other(err)
}

/// Lowercase hex sha1 of `input`.
pub(crate) async fn sha1_async<T>(input: T) -> std::io::Result<String>
where
    T: AsRef<[u8]> + Send + 'static,
{
    spawn_blocking(move || sha1_smol::Sha1::from(input.as_ref()).hexdigest())
        .await
        .map_err(task_failed)
}

/// The sha1 of the file at `path` as a validated hash, read in chunks rather than all at once.
pub(crate) async fn sha1_file_hash_async(path: impl AsRef<Path>) -> std::io::Result<FileHash> {
    let hex = hash_file_hex_async(HashAlgorithm::Sha1, path).await?;
    FileHash::new(HashAlgorithm::Sha1, hex).map_err(std::io::Error::other)
}

/// Lowercase hex sha256 of `input`.
///
/// Extism compares `Wasm::with_hash` to its lowercase digest as a plain string, so the casing
/// matters.
pub(crate) async fn sha256_async<T>(input: T) -> std::io::Result<String>
where
    T: AsRef<[u8]> + Send + 'static,
{
    hash_hex_async(HashAlgorithm::Sha256, input).await
}

/// Lowercase hex sha256 of `input`, for a small input hashed in place.
pub(crate) fn sha256_hex(input: &[u8]) -> String {
    let mut hasher = FileHasher::new(HashAlgorithm::Sha256);
    hasher.update(input);
    hasher.finalize_hex()
}

/// Lowercase hex digest of `input` with `algorithm`.
pub(crate) async fn hash_hex_async<T>(algorithm: HashAlgorithm, input: T) -> std::io::Result<String>
where
    T: AsRef<[u8]> + Send + 'static,
{
    spawn_blocking(move || {
        let mut hasher = FileHasher::new(algorithm);
        hasher.update(input.as_ref());
        hasher.finalize_hex()
    })
    .await
    .map_err(task_failed)
}

/// Lowercase hex digest of the file at `path`, read in chunks rather than all at once.
pub(crate) async fn hash_file_hex_async(
    algorithm: HashAlgorithm,
    path: impl AsRef<Path>,
) -> std::io::Result<String> {
    let path = path.as_ref().to_path_buf();

    spawn_blocking(move || hash_file_hex(algorithm, &path))
        .await
        .map_err(task_failed)?
}

/// [`sha1_file_hash_async`] that `check` can stop halfway: it is called before the file is opened
/// and before every chunk, and its error is returned with the file closed. Dropping the future
/// does not stop the reading.
pub(crate) async fn sha1_file_hash_checked_async(
    path: PathBuf,
    check: impl Fn() -> std::io::Result<()> + Send + 'static,
) -> std::io::Result<FileHash> {
    let hex = spawn_blocking(move || {
        check()?;
        let reader = std::fs::File::open(&path)?;
        hash_reader_hex(HashAlgorithm::Sha1, Checked { reader, check })
    })
    .await
    .map_err(task_failed)??;
    FileHash::new(HashAlgorithm::Sha1, hex).map_err(std::io::Error::other)
}

/// [`hash_file_hex_async`] for code that is on the blocking pool already.
pub(crate) fn hash_file_hex(algorithm: HashAlgorithm, path: &Path) -> std::io::Result<String> {
    hash_reader_hex(algorithm, std::fs::File::open(path)?)
}

/// A reader that asks `check` before every read, and fails with its error.
struct Checked<R, C> {
    reader: R,
    check: C,
}

impl<R: Read, C: Fn() -> std::io::Result<()>> Read for Checked<R, C> {
    fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
        (self.check)()?;
        self.reader.read(buffer)
    }
}

/// Lowercase hex digest of all `reader` gives, read in chunks.
pub(crate) fn hash_reader_hex(
    algorithm: HashAlgorithm,
    mut reader: impl Read,
) -> std::io::Result<String> {
    let mut hasher = FileHasher::new(algorithm);
    let mut buffer = vec![0_u8; 64 * 1024];

    loop {
        let read = reader.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }

    Ok(hasher.finalize_hex())
}

/// An incremental digest, so a download can be hashed while it streams to disk instead of
/// being held in memory first.
pub(crate) enum FileHasher {
    Sha1(sha1_smol::Sha1),
    Sha256(Sha256),
    Sha512(Sha512),
}

impl FileHasher {
    pub(crate) fn new(algorithm: HashAlgorithm) -> Self {
        match algorithm {
            HashAlgorithm::Sha1 => Self::Sha1(sha1_smol::Sha1::new()),
            HashAlgorithm::Sha256 => Self::Sha256(Sha256::new()),
            HashAlgorithm::Sha512 => Self::Sha512(Sha512::new()),
        }
    }

    pub(crate) fn update(&mut self, data: &[u8]) {
        match self {
            Self::Sha1(hasher) => hasher.update(data),
            Self::Sha256(hasher) => hasher.update(data),
            Self::Sha512(hasher) => hasher.update(data),
        }
    }

    /// Lowercase hex digest of everything passed to [`Self::update`].
    pub(crate) fn finalize_hex(self) -> String {
        match self {
            Self::Sha1(hasher) => hasher.hexdigest(),
            Self::Sha256(hasher) => to_lower_hex(&hasher.finalize()),
            Self::Sha512(hasher) => to_lower_hex(&hasher.finalize()),
        }
    }
}

fn to_lower_hex(bytes: &[u8]) -> String {
    bytes.iter().fold(String::new(), |mut acc, byte| {
        use std::fmt::Write as _;
        let _ = write!(acc, "{byte:02x}");
        acc
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[rstest]
    #[case::abc(
        b"abc",
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    )]
    #[case::empty(
        b"",
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    )]
    #[tokio::test]
    async fn should_produce_lowercase_hex_when_hashing_with_sha256(
        #[case] input: &[u8],
        #[case] expected: &str,
    ) {
        assert_eq!(sha256_async(input.to_vec()).await.unwrap(), expected);
    }

    #[rstest]
    #[case::sha1(HashAlgorithm::Sha1, "a9993e364706816aba3e25717850c26c9cd0d89d")]
    #[case::sha512(
        HashAlgorithm::Sha512,
        "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f"
    )]
    #[tokio::test]
    async fn should_produce_known_digests_when_hashing_with_every_algorithm(
        #[case] algorithm: HashAlgorithm,
        #[case] expected: &str,
    ) {
        assert_eq!(
            hash_hex_async(algorithm, b"abc".to_vec()).await.unwrap(),
            expected
        );
    }

    #[test]
    fn should_give_the_same_digest_when_fed_in_chunks() {
        let mut chunked = FileHasher::new(HashAlgorithm::Sha512);
        chunked.update(b"a");
        chunked.update(b"bc");

        let mut whole = FileHasher::new(HashAlgorithm::Sha512);
        whole.update(b"abc");

        assert_eq!(chunked.finalize_hex(), whole.finalize_hex());
    }

    #[tokio::test]
    async fn should_hash_a_file_when_it_is_read_from_disk() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("abc.txt");
        std::fs::write(&path, b"abc").unwrap();

        assert_eq!(
            hash_file_hex_async(HashAlgorithm::Sha1, &path)
                .await
                .unwrap(),
            "a9993e364706816aba3e25717850c26c9cd0d89d"
        );
    }
}
