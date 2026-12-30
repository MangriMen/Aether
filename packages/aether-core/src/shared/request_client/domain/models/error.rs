use std::{path::PathBuf, str::Utf8Error, sync::Arc};

use crate::shared::error::AnyhowSource;

/// Clones share the library errors they hold, which are not `Clone` themselves.
#[derive(Clone, thiserror::Error, Debug)]
pub enum RequestError {
    #[error("Failed to acquire semaphore")]
    Acquire(#[source] Arc<tokio::sync::AcquireError>),

    #[error("Failed to send request: {0}")]
    RequestSend(#[source] Arc<reqwest::Error>),

    #[error("Failed to process request with middleware: {0}")]
    Middleware(#[source] AnyhowSource),

    #[error("No answer from `{url}` in time")]
    Unanswered { url: String },

    #[error("Failed to verify hash: {actual} != {expected}")]
    Hash { actual: String, expected: String },

    #[error("Failed to parse JSON: {0}")]
    Json(#[source] Arc<serde_json::Error>),

    #[error("Failed to parse Toml: {0}")]
    Toml(#[from] toml::de::Error),

    #[error("Content is not UTF-8")]
    Parse(#[from] Utf8Error),

    #[error("Unexpected HTTP status {status} from `{url}`")]
    Status { status: u16, url: String },

    #[error("Response body exceeds the {limit} byte limit")]
    TooLarge { limit: u64 },

    #[error("Failed to write download to `{}`: {source}", path.display())]
    Io {
        path: PathBuf,
        #[source]
        source: Arc<std::io::Error>,
    },
}

impl RequestError {
    /// Whether the server could not be reached, its answer did not arrive whole, or it would
    /// not answer now: nothing wrong with what was asked for or with the disk.
    pub fn is_server_unavailable(&self) -> bool {
        let error = match self {
            Self::RequestSend(error) => Some(error.as_ref()),
            Self::Middleware(error) => find_reqwest_error(error.inner()),
            Self::Status { status, .. } => return matches!(status, 408 | 429 | 500..=599),
            Self::Unanswered { .. } => return true,
            _ => None,
        };
        error.is_some_and(|error| {
            error.is_connect()
                || error.is_timeout()
                || error.is_request()
                || error.is_body()
                || error.is_decode()
        })
    }
}

/// The `reqwest` error a middleware error wraps. Looked for under `reqwest_middleware::Error`
/// too: that one is transparent, so its source chain skips the `reqwest` error itself.
pub fn find_reqwest_error(error: &anyhow::Error) -> Option<&reqwest::Error> {
    error.chain().find_map(|source| {
        source.downcast_ref::<reqwest::Error>().or_else(|| {
            match source.downcast_ref::<reqwest_middleware::Error>() {
                Some(reqwest_middleware::Error::Reqwest(error)) => Some(error),
                _ => None,
            }
        })
    })
}

impl From<tokio::sync::AcquireError> for RequestError {
    fn from(err: tokio::sync::AcquireError) -> Self {
        Self::Acquire(Arc::new(err))
    }
}

impl From<reqwest::Error> for RequestError {
    fn from(err: reqwest::Error) -> Self {
        Self::RequestSend(Arc::new(err))
    }
}

impl From<anyhow::Error> for RequestError {
    fn from(err: anyhow::Error) -> Self {
        Self::Middleware(err.into())
    }
}

impl From<serde_json::Error> for RequestError {
    fn from(err: serde_json::Error) -> Self {
        Self::Json(Arc::new(err))
    }
}
