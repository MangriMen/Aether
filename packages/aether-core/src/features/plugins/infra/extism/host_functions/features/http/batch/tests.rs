use std::{
    net::{IpAddr, Ipv4Addr, SocketAddr},
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
};

use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
};

use super::{
    super::{
        super::test_server::{TestServer, ok, redirect, status},
        AddressFilter,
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

/// What a [`serve_keeping_alive`] server saw.
#[derive(Default)]
struct Load {
    connections: AtomicUsize,
    now: AtomicUsize,
    most_at_once: AtomicUsize,
}

/// A server that holds each request for a while and keeps the connection open after it.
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
            tokio::time::sleep(Duration::from_millis(100)).await;
            load.now.fetch_sub(1, Ordering::SeqCst);

            let answer = b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";
            if stream.write_all(answer).await.is_err() {
                return;
            }
        }
    }

    let listener = TcpListener::bind((FIRST, 0)).await.unwrap();
    let addr = listener.local_addr().unwrap();
    let load = Arc::new(Load::default());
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
