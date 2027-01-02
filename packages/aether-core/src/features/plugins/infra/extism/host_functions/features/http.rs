//! `http_get` — the host-controlled HTTP client exposed to plugins.
//!
//! Extism's built-in `http_request` checks `allowed_hosts` only for the initial URL and then
//! follows redirects unchecked, so a permitted host can bounce a plugin to any other host. The
//! requests here instead:
//!
//! * check the host against the plugin's `allowed_hosts` in the host;
//! * refuse any non-public resolved address (loopback, private, link-local such as
//!   `169.254.169.254`) — SSRF — unless the user granted the plugin that host and port as a
//!   local host ([`PluginHosts::grants_local`]), which a manifest never can;
//! * pin the connection to the addresses that were checked, so a second DNS answer cannot swap
//!   in a private one (DNS rebinding);
//! * follow at most `max_redirects` redirects, GET only, each hop vetted like the first request
//!   before anything is sent to it; `https` → `http` is refused, and the plugin's headers are
//!   dropped once the chain leaves its origin. Any other method treats a 3xx as an error;
//! * cap the response size and the total request time, redirects included.
//!
//! reqwest never follows a redirect itself: [`VettedHops`] runs the hop loop, and the client's
//! only DNS is [`PinnedResolver`], so a name that was not vetted cannot even be resolved.
//!
//! **Behind a proxy** (the system proxy settings, as the application's client uses them) the
//! proxy resolves and connects, so addresses can be neither checked nor pinned; everything else
//! still holds, including the address check of an IP-literal host. The accepted residual risk:
//! an allowlisted host whose DNS points at an internal address reaches the proxy's network,
//! which takes control of that host's DNS, far more than a single redirect.

use std::{
    collections::HashMap,
    net::{IpAddr, SocketAddr},
    sync::Arc,
    time::Duration,
};

use aether_core_plugin_api::v0::{HttpPostJsonRequestDto, HttpRequestDto, HttpResponseDto};
use futures::future::BoxFuture;
use hyper_util::client::proxy::matcher::Matcher as ProxyMatcher;
use reqwest::redirect;
use reqwest_middleware::{ClientWithMiddleware, Middleware};
use url::{Origin, Url};

use super::super::{super::mappers::to_extism_res, PluginContext, block_on};
use super::core::sanitize_log_message;
pub use batch::http_get_many;
use budget::{ByteBudget, ByteShare};
use policy::{PinnedResolver, Route, SharedOrigin, VettedHops};
pub(super) use policy::{find_policy_refusal, policy_error};
// The allowlist match and the address policy are the domain's: giving a host to a plugin
// (`GrantPluginHostAccessUseCase`) is decided by the same rules its requests are held to.
use crate::features::instance::PluginId;
#[cfg(test)]
pub(crate) use crate::features::plugins::is_host_allowed;
pub(crate) use crate::features::plugins::{PluginHosts, is_blocked_ip};
// The domain's, so that it reaches the plugin typed through `ErrorKind`.
use crate::features::plugins::PluginHttpError;
use crate::shared::limits::{
    PLUGIN_HTTP_CONNECT_TIMEOUT, PLUGIN_HTTP_READ_TIMEOUT, PLUGIN_HTTP_REQUEST_TIMEOUT,
    PluginSandboxLimits,
};

mod batch;
mod budget;
mod policy;

/// The only headers `http_post_json` honours. Everything else is dropped, and
/// `Content-Type` is always set by the host.
const POST_ALLOWED_HEADERS: &[&str] = &[
    "accept",
    "accept-language",
    "authorization",
    "user-agent",
    "x-api-key",
];

/// Headers `http_get` plugins may not set: they either control the connection itself or
/// decide which virtual host the request lands on.
const FORBIDDEN_HEADERS: &[&str] = &[
    "connection",
    "content-length",
    "host",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
];

// ── Address filtering ──

/// Decides whether a resolved address must be refused.
///
/// Always [`is_blocked_ip`] in production; tests substitute a permissive filter so that a
/// server on loopback can be exercised without weakening the real policy.
pub(crate) type AddressFilter = fn(IpAddr) -> bool;

/// Resolves a host name to the addresses the filter then judges.
///
/// Always [`system_lookup`] in production; tests substitute a fixed answer — a DNS that hands
/// out Clash fake-ip addresses, say — without a real resolver behind it.
pub(super) type HostLookup =
    fn(String, u16) -> BoxFuture<'static, std::io::Result<Vec<SocketAddr>>>;

/// The operating system's resolver.
pub(super) fn system_lookup(
    host: String,
    port: u16,
) -> BoxFuture<'static, std::io::Result<Vec<SocketAddr>>> {
    Box::pin(async move {
        // `Url::host_str` keeps the brackets of an IPv6 literal, which the resolver rejects.
        let bare = host
            .strip_prefix('[')
            .and_then(|rest| rest.strip_suffix(']'))
            .unwrap_or(&host);
        Ok(tokio::net::lookup_host((bare, port)).await?.collect())
    })
}

// ── Testable business logic ──

/// Validate the request and return the URL plus the host to check against the allowlist.
fn parse_url(raw_url: &str) -> Result<(Url, String), PluginHttpError> {
    let url = Url::parse(raw_url).map_err(|e| PluginHttpError::InvalidUrl {
        url: raw_url.to_owned(),
        reason: e.to_string(),
    })?;

    let scheme = url.scheme().to_owned();
    if scheme != "http" && scheme != "https" {
        return Err(PluginHttpError::UnsupportedScheme { scheme });
    }

    let host = url
        .host_str()
        .ok_or_else(|| PluginHttpError::MissingHost {
            url: raw_url.to_owned(),
        })?
        .to_owned();

    Ok((url, host))
}

fn build_headers(
    headers: &HashMap<String, String>,
) -> Result<reqwest::header::HeaderMap, PluginHttpError> {
    let mut header_map = reqwest::header::HeaderMap::with_capacity(headers.len());

    for (name, value) in headers {
        let lowercased = name.to_ascii_lowercase();
        if FORBIDDEN_HEADERS.contains(&lowercased.as_str()) {
            return Err(PluginHttpError::ForbiddenHeader { name: lowercased });
        }

        let header_name =
            reqwest::header::HeaderName::from_bytes(lowercased.as_bytes()).map_err(|e| {
                PluginHttpError::InvalidHeader {
                    name: lowercased.clone(),
                    reason: e.to_string(),
                }
            })?;
        let header_value = reqwest::header::HeaderValue::from_str(value).map_err(|e| {
            PluginHttpError::InvalidHeader {
                name: lowercased.clone(),
                reason: e.to_string(),
            }
        })?;

        header_map.insert(header_name, header_value);
    }

    Ok(header_map)
}

fn send_error(url: &Url, err: reqwest_middleware::Error) -> PluginHttpError {
    let reason = match err {
        reqwest_middleware::Error::Middleware(err) => match policy_error(err) {
            Ok(policy) => return policy,
            Err(err) => err.to_string(),
        },
        reqwest_middleware::Error::Reqwest(err) => err.to_string(),
    };

    PluginHttpError::RequestFailed {
        url: url.to_string(),
        reason,
    }
}

async fn read_limited_body(
    mut response: reqwest::Response,
    share: &mut ByteShare<'_>,
) -> Result<Vec<u8>, PluginHttpError> {
    let url = response.url().to_string();

    if let Some(length) = response.content_length() {
        share.expect(length)?;
    }

    let mut body = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| PluginHttpError::RequestFailed {
            url: url.clone(),
            reason: e.to_string(),
        })?
    {
        share.take(chunk.len())?;
        body.extend_from_slice(&chunk);
    }

    Ok(body)
}

/// Shared first step of every request: the URL must be http(s) and its host must be in
/// the plugin's `allowed_hosts`, or be a local host the user granted it on that port. Nothing
/// touches the network before this passes.
pub(super) fn check_target(
    raw_url: &str,
    hosts: &PluginHosts,
) -> Result<(Url, String), PluginHttpError> {
    let (url, host) = parse_url(raw_url)?;

    if !hosts.admits(&host, port_of(&url)) {
        return Err(PluginHttpError::HostNotAllowed { host });
    }

    Ok((url, host))
}

/// The port a request to `url` connects to. `url` is `http` or `https` ([`parse_url`]).
pub(super) fn port_of(url: &Url) -> u16 {
    url.port_or_known_default()
        .unwrap_or(if url.scheme() == "https" { 443 } else { 80 })
}

/// Where the proxy settings of a plugin's requests come from.
#[derive(Clone)]
pub(crate) enum ProxySource {
    /// What the application's shared client uses: the proxy environment variables, else the
    /// OS settings. reqwest's default and [`ProxyMatcher::from_system`] read the same source.
    System,
    /// No proxy at all.
    #[cfg(test)]
    Direct,
    /// Every request through this proxy.
    #[cfg(test)]
    Fixed(String),
}

impl ProxySource {
    fn matcher(&self) -> ProxyMatcher {
        match self {
            Self::System => ProxyMatcher::from_system(),
            #[cfg(test)]
            Self::Direct => ProxyMatcher::builder()
                .build_strict()
                .expect("a matcher without proxies should build"),
            // Strict, as reqwest is with the explicit proxy of `configure`.
            #[cfg(test)]
            Self::Fixed(proxy) => ProxyMatcher::builder()
                .all(proxy.as_str())
                .build_strict()
                .expect("test proxy URL should parse"),
        }
    }

    fn configure(&self, builder: reqwest::ClientBuilder) -> reqwest::ClientBuilder {
        match self {
            // reqwest's default reads exactly what `ProxyMatcher::from_system` reads.
            Self::System => builder,
            #[cfg(test)]
            Self::Direct => builder.no_proxy(),
            #[cfg(test)]
            Self::Fixed(proxy) => builder
                .no_proxy()
                .proxy(reqwest::Proxy::all(proxy).expect("test proxy URL should parse")),
        }
    }
}

/// What a request made for a plugin is held to.
#[derive(Clone, Copy)]
pub(super) struct RequestPolicy<'a> {
    pub hosts: &'a PluginHosts,
    /// [`system_lookup`] in production.
    pub lookup: HostLookup,
    /// [`is_blocked_ip`] in production.
    pub is_blocked: AddressFilter,
    /// A hop sent through a proxy is vetted the relaxed way described in the module docs.
    pub proxy: &'a ProxySource,
    /// Most redirects a GET follows.
    pub max_redirects: usize,
    /// Bounds one whole chain of hops, body included.
    pub total_timeout: Duration,
}

/// Shared second step: the client every host-side request a plugin causes goes out through,
/// so the address policy and the redirect policy cannot drift between host functions.
///
/// `outer` (a retry policy, say) wraps the hop loop, so a retry starts over from the first URL
/// and vets it all again.
pub(super) fn vetted_client(
    policy: &RequestPolicy<'_>,
    outer: Option<Arc<dyn Middleware>>,
) -> Result<ClientWithMiddleware, PluginHttpError> {
    client_with_hops(policy, outer, None)
}

/// A [`vetted_client`] for requests to `origin` made at once, so that they share its connections.
///
/// The addresses that passed the check are pinned to a name without its port, and a local host is
/// granted on one port: were the same name asked for on two ports at once, a request could take the
/// address checked for the other. So whatever is for another origin, a redirect or a request, goes
/// through a client of its own.
fn shared_client(
    policy: &RequestPolicy<'_>,
    origin: Origin,
) -> Result<ClientWithMiddleware, PluginHttpError> {
    let shared = SharedOrigin {
        origin,
        proxy: policy.proxy.clone(),
    };
    client_with_hops(policy, None, Some(shared))
}

fn client_with_hops(
    policy: &RequestPolicy<'_>,
    outer: Option<Arc<dyn Middleware>>,
    shared: Option<SharedOrigin>,
) -> Result<ClientWithMiddleware, PluginHttpError> {
    let (client, route) = pinned_client(policy.proxy, policy.total_timeout)?;

    Ok(with_hops(policy, outer, shared, client, route))
}

/// `client` with the hop loop over it. `route` is the one it was built with.
fn with_hops(
    policy: &RequestPolicy<'_>,
    outer: Option<Arc<dyn Middleware>>,
    shared: Option<SharedOrigin>,
    client: reqwest::Client,
    route: Route,
) -> ClientWithMiddleware {
    let hops = VettedHops {
        hosts: policy.hosts.clone(),
        lookup: policy.lookup,
        is_blocked: policy.is_blocked,
        route,
        shared,
        total_timeout: policy.total_timeout,
        max_redirects: policy.max_redirects,
    };

    let mut builder = reqwest_middleware::ClientBuilder::new(client);
    if let Some(outer) = outer {
        builder = builder.with_arc(outer);
    }

    builder.with(hops).build()
}

/// A client that connects only to what is pinned in the [`Route`] next to it. It vets nothing by
/// itself: that is [`VettedHops`]'s.
fn pinned_client(
    proxy: &ProxySource,
    total_timeout: Duration,
) -> Result<(reqwest::Client, Route), PluginHttpError> {
    let resolver = Arc::new(PinnedResolver::default());
    let builder = reqwest::Client::builder()
        // Redirects are followed only by `VettedHops`, one checked hop at a time.
        .redirect(redirect::Policy::none())
        .referer(false)
        .dns_resolver(resolver.clone())
        .connect_timeout(PLUGIN_HTTP_CONNECT_TIMEOUT)
        .read_timeout(PLUGIN_HTTP_READ_TIMEOUT)
        .timeout(total_timeout);
    let client = proxy
        .configure(builder)
        .build()
        .map_err(|e| PluginHttpError::RequestFailed {
            url: String::new(),
            reason: e.to_string(),
        })?;

    Ok((
        client,
        Route {
            proxies: proxy.matcher(),
            resolver,
        },
    ))
}

/// The whole `http_get` pipeline, parameterised by the address filter and the proxy source so
/// that tests can point it at a loopback server without relaxing the production policy.
async fn perform_get(
    request: &HttpRequestDto,
    hosts: &PluginHosts,
    is_blocked: AddressFilter,
    proxy: &ProxySource,
    limits: PluginSandboxLimits,
) -> Result<HttpResponseDto, PluginHttpError> {
    let (url, headers) = check_get(request, hosts)?;
    let client = single_client(hosts, is_blocked, proxy, limits)?;

    send_checked(
        client.get(url.clone()).headers(headers),
        &url,
        &ByteBudget::new(limits.max_response_bytes),
    )
    .await
}

/// What a GET asks for, checked without touching the network.
fn check_get(
    request: &HttpRequestDto,
    hosts: &PluginHosts,
) -> Result<(Url, reqwest::header::HeaderMap), PluginHttpError> {
    let (url, _) = check_target(&request.url, hosts)?;
    let headers = build_headers(&request.headers)?;

    Ok((url, headers))
}

/// The client of one `http_get` or `http_post_json`.
fn single_client(
    hosts: &PluginHosts,
    is_blocked: AddressFilter,
    proxy: &ProxySource,
    limits: PluginSandboxLimits,
) -> Result<ClientWithMiddleware, PluginHttpError> {
    let policy = RequestPolicy {
        hosts,
        lookup: system_lookup,
        is_blocked,
        proxy,
        max_redirects: limits.max_redirects,
        total_timeout: PLUGIN_HTTP_REQUEST_TIMEOUT,
    };

    vetted_client(&policy, None)
}

/// Keep only [`POST_ALLOWED_HEADERS`]; everything else is dropped.
fn filter_post_headers(
    headers: &HashMap<String, String>,
) -> Result<reqwest::header::HeaderMap, PluginHttpError> {
    let permitted: HashMap<String, String> = headers
        .iter()
        .filter(|(name, _)| POST_ALLOWED_HEADERS.contains(&name.to_ascii_lowercase().as_str()))
        .map(|(name, value)| (name.clone(), value.clone()))
        .collect();

    build_headers(&permitted)
}

fn validate_json_body(body: &str, max_bytes: usize) -> Result<(), PluginHttpError> {
    if body.len() > max_bytes {
        return Err(PluginHttpError::RequestBodyTooLarge { limit: max_bytes });
    }

    serde_json::from_str::<serde::de::IgnoredAny>(body)
        .map(|_| ())
        .map_err(|e| PluginHttpError::InvalidJsonBody {
            reason: e.to_string(),
        })
}

/// The whole `http_post_json` pipeline; same test seams as [`perform_get`].
async fn perform_post_json(
    request: &HttpPostJsonRequestDto,
    hosts: &PluginHosts,
    is_blocked: AddressFilter,
    proxy: &ProxySource,
    limits: PluginSandboxLimits,
) -> Result<HttpResponseDto, PluginHttpError> {
    let (url, _) = check_target(&request.url, hosts)?;
    let mut headers = filter_post_headers(&request.headers)?;
    validate_json_body(&request.body, limits.max_request_body_bytes)?;

    headers.insert(
        reqwest::header::CONTENT_TYPE,
        reqwest::header::HeaderValue::from_static("application/json"),
    );

    let client = single_client(hosts, is_blocked, proxy, limits)?;

    send_checked(
        client
            .post(url.clone())
            .headers(headers)
            .body(request.body.clone()),
        &url,
        &ByteBudget::new(limits.max_response_bytes),
    )
    .await
}

/// Send a request of a [`vetted_client`] or a [`shared_client`] and read a size-limited response.
/// Shared by every host function that answers one, so that they cannot drift apart. `url` is the
/// one of the request and must come from [`check_target`].
async fn send_checked(
    request: reqwest_middleware::RequestBuilder,
    url: &Url,
    budget: &ByteBudget,
) -> Result<HttpResponseDto, PluginHttpError> {
    let response = request.send().await.map_err(|err| send_error(url, err))?;

    // A 3xx that reaches this point was not followed: any 3xx to a POST, or one a GET does not
    // follow (`304`, …). It is not a response the plugin can use.
    let status = response.status();
    if status.is_redirection() {
        return Err(PluginHttpError::RedirectNotAllowed {
            status: status.as_u16(),
            url: response.url().to_string(),
        });
    }

    let mut share = budget.share();
    // Many small answers may be mostly headers.
    share.take(
        response
            .headers()
            .iter()
            .map(|(name, value)| name.as_str().len() + value.len())
            .sum(),
    )?;
    let response_headers = response
        .headers()
        .iter()
        .filter_map(|(name, value)| {
            value
                .to_str()
                .ok()
                .map(|value| (name.as_str().to_owned(), value.to_owned()))
        })
        .collect();

    let body = read_limited_body(response, &mut share).await?;
    share.keep();

    Ok(HttpResponseDto {
        status: status.as_u16(),
        headers: response_headers,
        body,
    })
}

/// Handle `http_get` — perform an allowlisted GET, every redirect hop vetted, on behalf of a plugin.
pub(crate) async fn handle_http_get(
    plugin_id: &PluginId,
    request: HttpRequestDto,
    hosts: &PluginHosts,
    limits: PluginSandboxLimits,
) -> crate::Result<HttpResponseDto> {
    tracing::debug!(target: "plugin", "[{plugin_id}]: http_get {}", sanitize_log_message(&request.url));

    perform_get(&request, hosts, is_blocked_ip, &ProxySource::System, limits)
        .await
        .map_err(|err| {
            tracing::warn!(target: "plugin", "[{plugin_id}]: http_get failed: {}", sanitize_log_message(&err.to_string()));
            crate::ErrorKind::from(err).as_error()
        })
}

/// Handle `http_post_json` — perform an allowlisted, redirect-free JSON POST on behalf of a plugin.
pub(crate) async fn handle_http_post_json(
    plugin_id: &PluginId,
    request: HttpPostJsonRequestDto,
    hosts: &PluginHosts,
    limits: PluginSandboxLimits,
) -> crate::Result<HttpResponseDto> {
    tracing::debug!(target: "plugin", "[{plugin_id}]: http_post_json {}", sanitize_log_message(&request.url));

    perform_post_json(&request, hosts, is_blocked_ip, &ProxySource::System, limits)
        .await
        .map_err(|err| {
            tracing::warn!(target: "plugin", "[{plugin_id}]: http_post_json failed: {}", sanitize_log_message(&err.to_string()));
            crate::ErrorKind::from(err).as_error()
        })
}

// ── Extism host function wrappers ──

plugin_host_fn!(
pub http_post_json(user_data: PluginContext; request: Wire<HttpPostJsonRequestDto>) -> HostReply<HttpResponseDto> {
    let PluginContext { id, hosts, limits, .. } = PluginContext::snapshot(&user_data)?;

    Ok(to_extism_res::<HttpResponseDto>(block_on(async {
        let hosts = hosts.current(&id).await?;
        handle_http_post_json(&id, request.0, &hosts, limits).await
    })))
});

plugin_host_fn!(
pub http_get(user_data: PluginContext; request: Wire<HttpRequestDto>) -> HostReply<HttpResponseDto> {
    let PluginContext { id, hosts, limits, .. } = PluginContext::snapshot(&user_data)?;

    Ok(to_extism_res::<HttpResponseDto>(block_on(async {
        let hosts = hosts.current(&id).await?;
        handle_http_get(&id, request.0, &hosts, limits).await
    })))
});

#[cfg(test)]
mod tests;
