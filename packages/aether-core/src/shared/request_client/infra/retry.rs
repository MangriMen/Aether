use async_trait::async_trait;
use reqwest_middleware::{Middleware, Next};
use reqwest_retry::{Jitter, RetryTransientMiddleware, policies::ExponentialBackoff};

use crate::shared::{
    limits::{HTTP_CLIENT_BRIEF_RETRIES, HTTP_CLIENT_BRIEF_RETRY_PAUSE, HTTP_CLIENT_MAX_RETRIES},
    request_client::Retries,
};

/// Retries a transient failure for as long as the request asks ([`Retries`]).
pub struct RetryByRequest {
    full: RetryTransientMiddleware<ExponentialBackoff>,
    brief: RetryTransientMiddleware<ExponentialBackoff>,
}

/// The retries of the application's HTTP client.
pub fn retry_middleware() -> RetryByRequest {
    // Not jittered: a random pause could be near zero, and the retries would be spent before
    // the network is back.
    let policy = ExponentialBackoff::builder().jitter(Jitter::None);

    RetryByRequest {
        full: RetryTransientMiddleware::new_with_policy(
            policy.build_with_max_retries(HTTP_CLIENT_MAX_RETRIES),
        ),
        brief: RetryTransientMiddleware::new_with_policy(
            ExponentialBackoff::builder()
                .jitter(Jitter::None)
                .retry_bounds(
                    HTTP_CLIENT_BRIEF_RETRY_PAUSE,
                    HTTP_CLIENT_BRIEF_RETRY_PAUSE * HTTP_CLIENT_BRIEF_RETRIES,
                )
                .build_with_max_retries(HTTP_CLIENT_BRIEF_RETRIES),
        ),
    }
}

#[async_trait]
impl Middleware for RetryByRequest {
    async fn handle(
        &self,
        request: reqwest::Request,
        extensions: &mut http::Extensions,
        next: Next<'_>,
    ) -> reqwest_middleware::Result<reqwest::Response> {
        let middleware = match extensions.get::<Retries>() {
            Some(Retries::Brief) => &self.brief,
            Some(Retries::Full) | None => &self.full,
        };
        middleware.handle(request, extensions, next).await
    }
}

/// A client as the application builds it, with no server to reach: every attempt is answered
/// `503` and counted.
#[cfg(test)]
pub(crate) fn offline_client() -> (
    std::sync::Arc<reqwest_middleware::ClientWithMiddleware>,
    std::sync::Arc<std::sync::atomic::AtomicU32>,
) {
    use std::sync::{
        Arc,
        atomic::{AtomicU32, Ordering},
    };

    struct Offline(Arc<AtomicU32>);

    #[async_trait]
    impl Middleware for Offline {
        async fn handle(
            &self,
            _request: reqwest::Request,
            _extensions: &mut http::Extensions,
            _next: Next<'_>,
        ) -> reqwest_middleware::Result<reqwest::Response> {
            self.0.fetch_add(1, Ordering::Relaxed);
            let mut response = http::Response::new(Vec::<u8>::new());
            *response.status_mut() = http::StatusCode::SERVICE_UNAVAILABLE;
            Ok(response.into())
        }
    }

    let attempts = Arc::new(AtomicU32::new(0));
    let client = reqwest_middleware::ClientBuilder::new(reqwest::Client::new())
        .with(retry_middleware())
        .with(Offline(attempts.clone()))
        .build();

    (Arc::new(client), attempts)
}
