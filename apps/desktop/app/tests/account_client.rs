mod fixture_server;

use std::time::Duration;

use brawltome_desktop::account::{
    AccountApi, AccountClient, LinkAnswer, SessionAnswer, StartedLink, Token,
};
use brawltome_desktop::api_failure::ApiFailure;
use fixture_server::{serve_once, Server};

const APP_VERSION: &str = "0.3.0";
const SECRET: &str = "0123456789abcdefghijABCDEFGHIJ0123456789abc";

fn client(server: &Server) -> AccountClient {
    AccountClient::new(&server.base_url, APP_VERSION).expect("account client")
}

fn token() -> Token {
    Token::new(SECRET.to_string())
}

async fn poll(status_line: &str, body: &str) -> Result<LinkAnswer, ApiFailure> {
    let server = serve_once(status_line, "", body);
    let answer = client(&server).poll_link(SECRET).await;
    server.request_text();

    answer
}

async fn session(status_line: &str, body: &str) -> Result<SessionAnswer, ApiFailure> {
    let server = serve_once(status_line, "", body);
    let answer = client(&server).read_session(&token()).await;
    server.request_text();

    answer
}

#[tokio::test]
async fn starts_a_sign_in_with_the_name_of_the_pc() {
    let server = serve_once(
        "200 OK",
        "",
        r#"{"deviceSecret":"s3cret","userCode":"ABCD-2345","approveUrl":"https://brawltome.app/desktop/link?code=ABCD-2345","intervalSeconds":3,"expiresInSeconds":600,"later":1}"#,
    );

    let started = client(&server).start_link("ADA-PC").await;

    let expected = StartedLink {
        secret: "s3cret".to_string(),
        user_code: "ABCD-2345".to_string(),
        approve_url: "https://brawltome.app/desktop/link?code=ABCD-2345".to_string(),
        interval: Duration::from_secs(3),
        expires_in: Duration::from_secs(600),
    };
    assert_eq!(started, Ok(expected));

    let request = server.request_text();
    let (head, body) = request.split_once("\r\n\r\n").expect("head and body");
    assert!(head.starts_with("POST /desktop/v1/link "));
    assert!(head
        .to_ascii_lowercase()
        .contains("x-desktop-version: 0.3.0"));
    assert_eq!(body, r#"{"deviceName":"ADA-PC"}"#);
}

#[tokio::test]
async fn reads_every_answer_to_a_poll() {
    let approved =
        format!(r#"{{"status":"approved","token":"{SECRET}","account":{{"name":"Ada"}}}}"#);

    assert_eq!(
        poll("200 OK", &approved).await,
        Ok(LinkAnswer::Approved {
            token: token(),
            name: "Ada".to_string()
        })
    );

    for (status, answer) in [
        ("waiting", LinkAnswer::Waiting),
        ("denied", LinkAnswer::Denied),
        ("expired", LinkAnswer::Expired),
        ("added later", LinkAnswer::Waiting),
    ] {
        let body = format!(r#"{{"status":"{status}","token":null,"account":null}}"#);

        assert_eq!(poll("200 OK", &body).await, Ok(answer));
    }
}

#[tokio::test]
async fn an_approval_without_a_token_is_invalid() {
    let body = r#"{"status":"approved","token":null,"account":{"name":"Ada"}}"#;

    assert_eq!(poll("200 OK", body).await, Err(ApiFailure::InvalidAnswer));
}

#[tokio::test]
async fn sends_the_secret_in_the_body_only() {
    let server = serve_once(
        "200 OK",
        "",
        r#"{"status":"waiting","token":null,"account":null}"#,
    );

    client(&server).poll_link(SECRET).await.expect("an answer");

    let request = server.request_text();
    let (head, body) = request.split_once("\r\n\r\n").expect("head and body");
    assert!(head.starts_with("POST /desktop/v1/link/token "));
    assert!(!head.contains(SECRET));
    assert_eq!(body, format!(r#"{{"deviceSecret":"{SECRET}"}}"#));
}

#[tokio::test]
async fn reads_the_session_with_the_token() {
    let server = serve_once(
        "200 OK",
        "",
        r#"{"account":{"name":"Ada"},"canUpload":false}"#,
    );

    let answer = client(&server).read_session(&token()).await;

    assert_eq!(
        answer,
        Ok(SessionAnswer::SignedIn {
            name: "Ada".to_string(),
            can_upload: false
        })
    );

    let request = server.request_text();
    assert!(request.starts_with("GET /desktop/v1/session "));
    assert!(request.contains(&format!("authorization: Bearer {SECRET}")));
}

#[tokio::test]
async fn only_a_401_ends_the_session() {
    assert_eq!(
        session("401 Unauthorized", "{}").await,
        Ok(SessionAnswer::SignedOut)
    );
    assert_eq!(
        session("403 Forbidden", "{}").await,
        Err(ApiFailure::Rejected)
    );
    assert!(matches!(
        session("503 Service Unavailable", "{}").await,
        Err(ApiFailure::Unavailable { .. })
    ));
}

#[tokio::test]
async fn signs_out_with_the_token() {
    let server = serve_once("204 No Content", "", "");

    assert_eq!(client(&server).sign_out(&token()).await, Ok(()));

    let request = server.request_text();
    assert!(request.contains(&format!("authorization: Bearer {SECRET}")));
}

#[tokio::test]
async fn signing_out_twice_is_fine() {
    let server = serve_once("401 Unauthorized", "", "{}");

    assert_eq!(client(&server).sign_out(&token()).await, Ok(()));

    let request = server.request_text();
    assert!(request.starts_with("POST /desktop/v1/session/sign-out "));
}
