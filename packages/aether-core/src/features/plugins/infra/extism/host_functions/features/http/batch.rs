//! `http_get_many`: GETs made side by side, each under the whole policy of `http_get`. They share
//! the connections to their origin, the room for the responses and the time of the call.

use std::{
    collections::{HashMap, HashSet},
    time::Duration,
};

use aether_core_plugin_api::v0::{
    HostError, HostResult, HttpGetManyRequestDto, HttpGetManyResponseDto, HttpRequestDto,
    HttpResponseDto,
};
use futures::{StreamExt, stream};
use reqwest_middleware::RequestBuilder;
use tokio::time::Instant;
use url::{Origin, Url};

use super::{
    super::{
        super::{super::mappers::to_extism_res, PluginContext, block_on},
        core::sanitize_log_message,
    },
    ByteBudget, PluginHosts, PluginHttpError, ProxySource, RequestPolicy, check_get, is_blocked_ip,
    send_checked, shared_client, system_lookup,
};
use crate::{
    features::instance::PluginId,
    shared::limits::{
        MAX_PLUGIN_HTTP_BATCH, MAX_PLUGIN_HTTP_BATCH_ORIGINS, PLUGIN_HTTP_BATCH_CONCURRENCY,
        PLUGIN_HTTP_BATCH_TIMEOUT, PLUGIN_HTTP_REQUEST_TIMEOUT, PluginSandboxLimits,
    },
};

/// The whole `http_get_many` pipeline: what each request ended with, in their order.
///
/// `max_bytes` is for all the responses together. What has not finished after `time_limit` fails,
/// what has is answered.
async fn perform_get_many(
    requests: &[HttpRequestDto],
    policy: &RequestPolicy<'_>,
    max_bytes: usize,
    time_limit: Duration,
) -> Result<Vec<Result<HttpResponseDto, PluginHttpError>>, PluginHttpError> {
    if requests.len() > MAX_PLUGIN_HTTP_BATCH {
        return Err(PluginHttpError::TooManyRequests {
            count: requests.len(),
            limit: MAX_PLUGIN_HTTP_BATCH,
        });
    }

    let deadline = Instant::now() + time_limit;
    let budget = ByteBudget::new(max_bytes);

    let checked: Vec<_> = requests
        .iter()
        .map(|request| check_get(request, policy.hosts))
        .collect();
    let origins: HashSet<Origin> = checked
        .iter()
        .flatten()
        .map(|(url, _)| url.origin())
        .collect();
    if origins.len() > MAX_PLUGIN_HTTP_BATCH_ORIGINS {
        return Err(PluginHttpError::TooManyOrigins {
            count: origins.len(),
            limit: MAX_PLUGIN_HTTP_BATCH_ORIGINS,
        });
    }
    for origin in &origins {
        tracing::debug!(
            target: "plugin",
            "http_get_many asks {}",
            sanitize_log_message(&origin.ascii_serialization())
        );
    }

    let clients: HashMap<Origin, _> = origins
        .into_iter()
        .map(|origin| (origin.clone(), shared_client(policy, origin)))
        .collect();
    let prepared: Vec<_> = checked
        .into_iter()
        .map(|checked| {
            let (url, headers) = checked?;
            let client = clients[&url.origin()].as_ref().map_err(Clone::clone)?;

            Ok((client.get(url.clone()).headers(headers), url))
        })
        .collect();
    // Each client is now held by its requests alone: its connections close after the last of them.
    drop(clients);

    let mut answers: Vec<_> = stream::iter(prepared.into_iter().enumerate())
        .map(async |(index, prepared)| {
            let answer = match prepared {
                Ok((request, url)) => send_within(request, &url, &budget, deadline).await,
                Err(err) => Err(err),
            };
            (index, answer)
        })
        .buffer_unordered(PLUGIN_HTTP_BATCH_CONCURRENCY)
        .collect()
        .await;
    answers.sort_unstable_by_key(|(index, _)| *index);

    Ok(answers.into_iter().map(|(_, answer)| answer).collect())
}

/// [`send_checked`], not sending at all once the time or the room of the call is used up.
async fn send_within(
    request: RequestBuilder,
    url: &Url,
    budget: &ByteBudget,
    deadline: Instant,
) -> Result<HttpResponseDto, PluginHttpError> {
    let out_of_time = || PluginHttpError::RequestFailed {
        url: url.to_string(),
        reason: "the time for all the requests of the call is over".to_owned(),
    };
    if Instant::now() >= deadline {
        return Err(out_of_time());
    }
    budget.share().expect(1)?;

    tokio::time::timeout_at(deadline, send_checked(request, url, budget))
        .await
        .unwrap_or_else(|_| Err(out_of_time()))
}

/// Handle `http_get_many` — perform allowlisted GETs on behalf of a plugin, eight at a time.
async fn handle_http_get_many(
    plugin_id: &PluginId,
    request: HttpGetManyRequestDto,
    hosts: &PluginHosts,
    limits: PluginSandboxLimits,
) -> crate::Result<HttpGetManyResponseDto> {
    let count = request.requests.len();
    tracing::debug!(target: "plugin", "[{plugin_id}]: http_get_many, {count} requests");

    let policy = RequestPolicy {
        hosts,
        lookup: system_lookup,
        is_blocked: is_blocked_ip,
        proxy: &ProxySource::System,
        max_redirects: limits.max_redirects,
        total_timeout: PLUGIN_HTTP_REQUEST_TIMEOUT,
    };
    let answers = perform_get_many(
        &request.requests,
        &policy,
        limits.max_response_bytes,
        PLUGIN_HTTP_BATCH_TIMEOUT,
    )
    .await
    .map_err(|err| {
        tracing::warn!(target: "plugin", "[{plugin_id}]: http_get_many refused: {err}");
        crate::ErrorKind::from(err).as_error()
    })?;

    // One line for the call: without the network every request of a pack fails the same way.
    let mut failures = answers.iter().filter_map(|answer| answer.as_ref().err());
    if let Some(first) = failures.next() {
        tracing::warn!(
            target: "plugin",
            "[{plugin_id}]: http_get_many: {} of {count} requests failed, the first: {}",
            failures.count() + 1,
            sanitize_log_message(&first.to_string())
        );
    }

    Ok(HttpGetManyResponseDto {
        responses: answers
            .into_iter()
            .map(|answer| match answer {
                Ok(response) => HostResult::Ok(response),
                Err(err) => HostResult::Err(HostError::from(&crate::ErrorKind::from(err))),
            })
            .collect(),
    })
}

plugin_host_fn!(
pub http_get_many(user_data: PluginContext; request: Wire<HttpGetManyRequestDto>) -> HostReply<HttpGetManyResponseDto> {
    let PluginContext { id, hosts, limits, .. } = PluginContext::snapshot(&user_data)?;

    Ok(to_extism_res::<HttpGetManyResponseDto>(block_on(async {
        let hosts = hosts.current(&id).await?;
        handle_http_get_many(&id, request.0, &hosts, limits).await
    })))
});

#[cfg(test)]
mod tests;
