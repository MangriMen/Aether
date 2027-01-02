use std::{
    net::{IpAddr, Ipv4Addr, SocketAddr},
    sync::{
        Arc,
        atomic::{AtomicU16, AtomicUsize, Ordering},
    },
};

use aether_core_plugin_api::v0::HttpErrorDto;
use futures::future::BoxFuture;
use reqwest::dns::Resolve;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::Barrier,
};

use super::{
    super::{
        super::test_server::{TestServer, ok, redirect, status},
        AddressFilter, SharedOrigin, pinned_client, port_of, with_hops,
    },
    *,
};

/// Two loopback addresses: two different hosts for `allowed_hosts` and the address filter.
const FIRST: &str = "127.0.0.1";
const SECOND: &str = "127.0.0.2";

const LIMIT: usize = 1024 * 1024;

fn request(url: String) -> HttpRequestDto {
    HttpRequestDto {
        url,
        headers: HashMap::new(),
    }
}

fn any_address(_ip: IpAddr) -> bool {
    false
}

/// The production filter, but for the first test server.
fn only_first(ip: IpAddr) -> bool {
    ip != IpAddr::V4(Ipv4Addr::LOCALHOST) && is_blocked_ip(ip)
}

async fn get_many(
    requests: &[HttpRequestDto],
    allowed: &[&str],
    is_blocked: AddressFilter,
    max_bytes: usize,
    time_limit: Duration,
) -> Result<Vec<Result<HttpResponseDto, PluginHttpError>>, PluginHttpError> {
    let hosts: PluginHosts = allowed
        .iter()
        .map(|host| (*host).to_owned())
        .collect::<Vec<_>>()
        .into();
    let policy = RequestPolicy {
        hosts: &hosts,
        lookup: system_lookup,
        is_blocked,
        proxy: &ProxySource::Direct,
        max_redirects: PluginSandboxLimits::default().max_redirects,
        total_timeout: PLUGIN_HTTP_REQUEST_TIMEOUT,
    };

    perform_get_many(requests, &policy, max_bytes, time_limit).await
}

#[tokio::test]
async fn should_answer_each_request_in_order_when_some_fail() {
    let server = TestServer::start(FIRST, |path| match path {
        "/gone" => status(404),
        path => ok(path.as_bytes()),
    })
    .await;
    let forbidden_header = HttpRequestDto {
        url: server.url("/b"),
        headers: HashMap::from([("Host".to_owned(), "other.example".to_owned())]),
    };

    let answers = get_many(
        &[
            request(server.url("/a")),
            request("http://refused.example/".to_owned()),
            forbidden_header,
            request(server.url("/gone")),
            request(server.url("/c")),
        ],
        &[FIRST],
        any_address,
        LIMIT,
        PLUGIN_HTTP_BATCH_TIMEOUT,
    )
    .await
    .unwrap();

    assert!(
        matches!(
            &answers[..],
            [
                Ok(a),
                Err(PluginHttpError::HostNotAllowed { host }),
                Err(PluginHttpError::ForbiddenHeader { .. }),
                Ok(HttpResponseDto { status: 404, .. }),
                Ok(c),
            ] if a.body == b"/a" && host == "refused.example" && c.body == b"/c"
        ),
        "{answers:?}"
    );
}

#[tokio::test]
async fn should_vet_the_address_of_every_request_and_every_hop() {
    let target = TestServer::start(SECOND, |_| ok(b"private")).await;
    let location = target.url("/hop");
    let origin = TestServer::start(FIRST, move |path| match path {
        "/away" => redirect(302, &location),
        _ => ok(b"public"),
    })
    .await;

    let answers = get_many(
        &[
            request(origin.url("/")),
            request(target.url("/")),
            request(origin.url("/away")),
        ],
        &[FIRST, SECOND],
        only_first,
        LIMIT,
        PLUGIN_HTTP_BATCH_TIMEOUT,
    )
    .await
    .unwrap();

    assert!(
        matches!(
            &answers[..],
            [
                Ok(_),
                Err(PluginHttpError::BlockedAddress { .. }),
                Err(PluginHttpError::BlockedAddress { .. }),
            ]
        ),
        "{answers:?}"
    );
    assert_eq!(target.connections(), 0);
}

#[tokio::test]
async fn should_follow_a_redirect_without_the_headers_when_it_leaves_the_origin() {
    let target = TestServer::start(SECOND, |path| match path {
        "/hop" => redirect(302, "/end"),
        _ => ok(b"end"),
    })
    .await;
    let location = target.url("/hop");
    let origin = TestServer::start(FIRST, move |_| redirect(302, &location)).await;

    let answers = get_many(
        &[HttpRequestDto {
            url: origin.url("/"),
            headers: HashMap::from([("X-Api-Key".to_owned(), "secret".to_owned())]),
        }],
        &[FIRST, SECOND],
        any_address,
        LIMIT,
        PLUGIN_HTTP_BATCH_TIMEOUT,
    )
    .await
    .unwrap();

    assert!(
        matches!(&answers[..], [Ok(answer)] if answer.body == b"end"),
        "{answers:?}"
    );
    assert!(origin.requests()[0].contains("x-api-key: secret"));
    assert_eq!(target.requests().len(), 2);
    assert!(
        target
            .requests()
            .iter()
            .all(|request| !request.contains("secret")),
        "{:?}",
        target.requests()
    );
}

/// One name on two ports, with another address on each: the client of the first port must not learn
/// the address of the second, or requests made at once could go to it.
#[tokio::test]
async fn should_keep_the_addresses_of_another_origin_out_of_a_shared_client() {
    static SECOND_PORT: AtomicU16 = AtomicU16::new(0);

    fn by_port(_: String, port: u16) -> BoxFuture<'static, std::io::Result<Vec<SocketAddr>>> {
        let address = if port == SECOND_PORT.load(Ordering::SeqCst) {
            SECOND
        } else {
            FIRST
        };
        Box::pin(async move { Ok(vec![SocketAddr::new(address.parse().unwrap(), port)]) })
    }

    let second = TestServer::start(SECOND, |_| ok(b"second")).await;
    let second_port = port_of(&Url::parse(&second.url("/")).unwrap());
    SECOND_PORT.store(second_port, Ordering::SeqCst);
    let second_url = format!("http://name.example:{second_port}/");
    let location = second_url.clone();
    let first = TestServer::start(FIRST, move |path| match path {
        "/away" => redirect(302, &location),
        _ => ok(b"first"),
    })
    .await;
    let first_port = port_of(&Url::parse(&first.url("/")).unwrap());
    let first_url = Url::parse(&format!("http://name.example:{first_port}/")).unwrap();

    let hosts: PluginHosts = vec!["name.example".to_owned()].into();
    let policy = RequestPolicy {
        hosts: &hosts,
        lookup: by_port,
        is_blocked: any_address,
        proxy: &ProxySource::Direct,
        max_redirects: 5,
        total_timeout: PLUGIN_HTTP_REQUEST_TIMEOUT,
    };
    let (client, route) = pinned_client(policy.proxy, policy.total_timeout).unwrap();
    let resolver = route.resolver.clone();
    let shared = SharedOrigin {
        origin: first_url.origin(),
        proxy: ProxySource::Direct,
    };
    let client = with_hops(&policy, None, Some(shared), client, route);

    for (url, answer) in [
        (first_url.as_str(), "first"),
        (&format!("{first_url}away"), "second"),
        (&second_url, "second"),
    ] {
        let response = client.get(url).send().await.unwrap();
        assert_eq!(response.text().await.unwrap(), answer, "{url}");

        let known: Vec<_> = resolver
            .resolve("name.example".parse().unwrap())
            .await
            .unwrap()
            .map(|addr| addr.ip().to_string())
            .collect();
        assert_eq!(known, [FIRST], "after {url}");
    }
}

/// What a [`serve_keeping_alive`] server saw.
struct Load {
    connections: AtomicUsize,
    now: AtomicUsize,
    most_at_once: AtomicUsize,
    /// Lets the requests go once this many have come.
    together: Barrier,
}

/// A server that answers eight requests at a time, not before all of them have come, and keeps
/// the connections open.
async fn serve_keeping_alive() -> (SocketAddr, Arc<Load>) {
    async fn serve(mut stream: TcpStream, load: Arc<Load>) {
        let mut received = Vec::new();
        let mut buf = [0_u8; 1024];
        while let Ok(read @ 1..) = stream.read(&mut buf).await {
            received.extend_from_slice(&buf[..read]);
            if !received.ends_with(b"\r\n\r\n") {
                continue;
            }
            received.clear();

            let now = load.now.fetch_add(1, Ordering::SeqCst) + 1;
            load.most_at_once.fetch_max(now, Ordering::SeqCst);
            load.together.wait().await;
            load.now.fetch_sub(1, Ordering::SeqCst);

            let answer = b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";
            if stream.write_all(answer).await.is_err() {
                return;
            }
        }
    }

    let listener = TcpListener::bind((FIRST, 0)).await.unwrap();
    let addr = listener.local_addr().unwrap();
    let load = Arc::new(Load {
        connections: AtomicUsize::new(0),
        now: AtomicUsize::new(0),
        most_at_once: AtomicUsize::new(0),
        together: Barrier::new(8),
    });
    tokio::spawn({
        let load = load.clone();
        async move {
            while let Ok((stream, _)) = listener.accept().await {
                load.connections.fetch_add(1, Ordering::SeqCst);
                tokio::spawn(serve(stream, load.clone()));
            }
        }
    });

    (addr, load)
}

#[tokio::test]
async fn should_run_eight_at_once_over_shared_connections_when_there_are_more() {
    let (addr, load) = serve_keeping_alive().await;
    let requests: Vec<_> = (0..24)
        .map(|n| request(format!("http://{addr}/{n}")))
        .collect();

    let answers = get_many(
        &requests,
        &[FIRST],
        any_address,
        LIMIT,
        PLUGIN_HTTP_BATCH_TIMEOUT,
    )
    .await
    .unwrap();

    assert!(answers.iter().all(Result::is_ok), "{answers:?}");
    assert_eq!(load.most_at_once.load(Ordering::SeqCst), 8);
    let connections = load.connections.load(Ordering::SeqCst);
    assert!(connections < requests.len(), "{connections} connections");
}

#[tokio::test]
async fn should_fail_only_what_does_not_fit_when_the_answers_are_too_large_together() {
    let server = TestServer::start(FIRST, |_| ok(&[b'x'; 600])).await;
    let requests: Vec<_> = (0..3)
        .map(|n| request(server.url(&format!("/{n}"))))
        .collect();

    let answers = get_many(
        &requests,
        &[FIRST],
        any_address,
        1500,
        PLUGIN_HTTP_BATCH_TIMEOUT,
    )
    .await
    .unwrap();

    let failures: Vec<_> = answers.iter().filter_map(|a| a.as_ref().err()).collect();
    assert!(
        matches!(
            failures[..],
            [PluginHttpError::ResponseTooLarge { limit: 1500 }]
        ),
        "{answers:?}"
    );
}

#[tokio::test]
async fn should_answer_what_has_finished_when_the_time_of_the_call_is_over() {
    let server = TestServer::start(FIRST, |_| ok(b"in time")).await;
    // Takes connections and never answers.
    let silent = TcpListener::bind((FIRST, 0)).await.unwrap();
    let silent_url = format!("http://{}/", silent.local_addr().unwrap());
    let mut requests = vec![request(server.url("/"))];
    // More than run at once: the last of them never start.
    requests.extend((0..10).map(|_| request(silent_url.clone())));

    let answers = get_many(
        &requests,
        &[FIRST],
        any_address,
        LIMIT,
        Duration::from_secs(2),
    )
    .await
    .unwrap();

    assert!(
        matches!(&answers[0], Ok(answer) if answer.body == b"in time"),
        "{answers:?}"
    );
    assert!(
        answers[1..].iter().all(
            |answer| matches!(answer, Err(PluginHttpError::RequestFailed { reason, .. })
                if reason.contains("the time for all the requests"))
        ),
        "{answers:?}"
    );
}

#[tokio::test]
async fn should_refuse_the_call_when_it_has_too_many_requests() {
    let server = TestServer::start(FIRST, |_| ok(b"")).await;
    let requests = vec![request(server.url("/")); MAX_PLUGIN_HTTP_BATCH + 1];

    let answer = get_many(
        &requests,
        &[FIRST],
        any_address,
        LIMIT,
        PLUGIN_HTTP_BATCH_TIMEOUT,
    )
    .await;

    assert!(
        matches!(answer, Err(PluginHttpError::TooManyRequests { .. })),
        "{answer:?}"
    );
    assert_eq!(server.connections(), 0);
}

#[tokio::test]
async fn should_refuse_the_call_when_it_asks_too_many_servers() {
    let server = TestServer::start(FIRST, |_| ok(b"")).await;
    let mut requests = vec![request(server.url("/"))];
    requests.extend((1..=MAX_PLUGIN_HTTP_BATCH_ORIGINS).map(|port| {
        // Another port is another server, though `allowed_hosts` has one host.
        request(format!("http://{FIRST}:{port}/"))
    }));

    let answer = get_many(
        &requests,
        &[FIRST],
        any_address,
        LIMIT,
        PLUGIN_HTTP_BATCH_TIMEOUT,
    )
    .await;

    assert!(
        matches!(
            answer,
            Err(PluginHttpError::TooManyOrigins { count, .. })
                if count == MAX_PLUGIN_HTTP_BATCH_ORIGINS + 1
        ),
        "{answer:?}"
    );
    assert_eq!(server.connections(), 0);
}

#[tokio::test]
async fn should_tell_the_plugin_why_each_request_was_refused() {
    let server = TestServer::start(FIRST, |_| ok(b"private")).await;

    let answer = handle_http_get_many(
        &PluginId::from_static("plugin"),
        HttpGetManyRequestDto {
            requests: vec![
                request("http://refused.example/".to_owned()),
                request(server.url("/")),
            ],
        },
        &vec![FIRST.to_owned()].into(),
        PluginSandboxLimits::default(),
    )
    .await
    .unwrap();

    let errors: Vec<_> = answer
        .responses
        .iter()
        .map(|response| match response {
            HostResult::Err(HostError::Http { error, .. }) => error,
            other => panic!("{other:?}"),
        })
        .collect();
    assert!(
        matches!(
            errors[..],
            [
                HttpErrorDto::HostNotAllowed { .. },
                HttpErrorDto::AddressBlocked { .. }
            ]
        ),
        "{errors:?}"
    );
    assert_eq!(server.connections(), 0);
}
