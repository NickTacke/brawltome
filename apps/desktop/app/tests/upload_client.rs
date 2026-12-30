mod fixture_server;

use std::time::Duration;

use brawltome_desktop::account::Token;
use brawltome_desktop::uploads::{
    ReplayAnswer, ReplayToSend, UploadApi, UploadClient, UploadFailure,
};
use fixture_server::{serve_once, Server};

const UPLOAD_ID: &str = "0193f7a0-0000-7000-8000-000000000001";

fn client(server: &Server) -> UploadClient {
    UploadClient::new(&server.base_url, "0.3.0").expect("upload client")
}

fn token() -> Token {
    Token::new("secret".to_string())
}

fn replay() -> ReplayToSend {
    ReplayToSend {
        file_name: "[11.02] Eternity'sEnd (12).replay".to_string(),
        modified_ms: 1_767_110_400_123,
        bytes: b"replay bytes".to_vec(),
    }
}

async fn send(
    status_line: &str,
    extra_headers: &str,
    body: &str,
) -> Result<ReplayAnswer, UploadFailure> {
    let server = serve_once(status_line, extra_headers, body);
    let answer = client(&server).send(&token(), replay()).await;
    server.request_text();

    answer
}

fn body(
    upload_id: Option<&str>,
    status: &str,
    rejection: Option<&str>,
    can_send_again: bool,
) -> String {
    let quoted = |value: Option<&str>| value.map_or("null".to_string(), |text| format!("{text:?}"));
    let match_id = (status == "done").then_some("match-1");

    format!(
        r#"{{"uploadId":{},"status":"{status}","matchId":{},"rejection":{},"canSendAgain":{can_send_again},"later":1}}"#,
        quoted(upload_id),
        quoted(match_id),
        quoted(rejection)
    )
}

#[tokio::test]
async fn sends_the_file_as_the_body_with_its_name_and_time() {
    let answer = body(Some(UPLOAD_ID), "waiting", None, false);
    let server = serve_once("200 OK", "", &answer);

    let sent = client(&server).send(&token(), replay()).await;

    assert_eq!(
        sent,
        Ok(ReplayAnswer::BeingRead {
            upload_id: UPLOAD_ID.to_string()
        })
    );
    let request = server.request_text();
    let (head, sent_body) = request.split_once("\r\n\r\n").expect("head and body");
    let first_line = head.lines().next().expect("a request line");
    assert!(first_line.starts_with("POST /desktop/v1/replays?"));
    assert!(first_line.contains("fileName=%5B11.02%5D+Eternity%27sEnd+%2812%29.replay"));
    assert!(first_line.contains("lastModifiedMs=1767110400123"));
    assert!(head.contains("authorization: Bearer secret"));
    assert!(head.contains("content-length: 12"));
    assert_eq!(sent_body, "replay bytes");
}

#[tokio::test]
async fn asks_after_an_upload() {
    let server = serve_once("200 OK", "", &body(Some(UPLOAD_ID), "done", None, false));

    let answer = client(&server).read(&token(), UPLOAD_ID).await;

    assert_eq!(
        answer,
        Ok(ReplayAnswer::Done {
            match_id: "match-1".to_string()
        })
    );
    let request = server.request_text();
    assert!(request.starts_with(&format!("GET /desktop/v1/replays/{UPLOAD_ID} ")));
}

#[tokio::test]
async fn reads_every_kind_of_refusal() {
    let for_good = body(Some(UPLOAD_ID), "rejected", Some("never-ended"), false);
    let for_now = body(
        Some(UPLOAD_ID),
        "rejected",
        Some("patch-not-supported"),
        true,
    );
    let full = body(None, "rejected", Some("daily-limit"), true);

    assert_eq!(
        send("200 OK", "", &for_good).await,
        Ok(ReplayAnswer::Refused {
            reason: "never-ended".to_string()
        })
    );
    assert_eq!(
        send("200 OK", "", &for_now).await,
        Ok(ReplayAnswer::RefusedForNow)
    );
    assert_eq!(
        send("200 OK", "", &full).await,
        Ok(ReplayAnswer::AccountIsFull)
    );
}

#[tokio::test]
async fn a_match_that_was_removed_is_no_reason_to_ask_again() {
    let without_match = r#"{"uploadId":"0193f7a0-0000-7000-8000-000000000001","status":"done","matchId":null,"rejection":null,"canSendAgain":false}"#;

    let answer = send("200 OK", "", without_match).await;

    assert!(matches!(answer, Ok(ReplayAnswer::Refused { .. })));
}

#[tokio::test]
async fn an_upload_the_server_does_not_know_is_no_verdict_on_the_replay() {
    let server = serve_once("404 Not Found", "", "404 page not found");

    let answer = client(&server).read(&token(), UPLOAD_ID).await;

    assert_eq!(answer, Err(UploadFailure::NotFound));
    server.request_text();
}

#[tokio::test]
async fn a_status_added_later_counts_as_being_read() {
    let answer = send("200 OK", "", &body(Some(UPLOAD_ID), "drawing", None, false)).await;

    assert!(matches!(answer, Ok(ReplayAnswer::BeingRead { .. })));
}

#[tokio::test]
async fn failures_say_whether_the_replay_or_the_moment_is_wrong() {
    let later = |seconds: Option<u64>| {
        Err(UploadFailure::Later {
            retry_after: seconds.map(Duration::from_secs),
        })
    };

    for (status_line, extra_headers, failure) in [
        ("401 Unauthorized", "", Err(UploadFailure::SignedOut)),
        ("403 Forbidden", "", Err(UploadFailure::Closed)),
        ("400 Bad Request", "", Err(UploadFailure::Refused)),
        // a proxy answers this while the api is away for a moment
        ("404 Not Found", "", later(None)),
        ("426 Upgrade Required", "", later(None)),
        ("413 Payload Too Large", "", Err(UploadFailure::Refused)),
        (
            "429 Too Many Requests",
            "retry-after: 60\r\n",
            later(Some(60)),
        ),
        ("503 Service Unavailable", "", later(None)),
    ] {
        let answer = send(status_line, extra_headers, "{}").await;

        assert_eq!(answer, failure, "{status_line}");
    }
}
