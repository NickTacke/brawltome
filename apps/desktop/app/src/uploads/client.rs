//! sends a replay to `/desktop/v1` and asks how it went

use std::future::Future;
use std::time::Duration;

use brawltome_contracts::generated::types::DesktopReplay;
use brawltome_contracts::generated::Client;

use crate::account::Token;
use crate::api_failure::{describe, failure_from_error, ApiError, ApiFailure};

const REQUEST_TIMEOUT: Duration = Duration::from_secs(60);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

pub struct ReplayToSend {
    pub file_name: String,
    /// says when the match was played
    pub modified_ms: u64,
    pub bytes: Vec<u8>,
}

/// how far the server is with a replay
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReplayAnswer {
    BeingRead {
        upload_id: String,
    },
    Done {
        match_id: String,
    },
    /// for good
    Refused {
        reason: String,
    },
    /// the same file may get through later
    RefusedForNow,
    /// the account has sent too many, so nothing else gets through for now either
    AccountIsFull,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UploadFailure {
    /// 401
    SignedOut,
    /// 403
    Closed,
    /// 400 or 413: about this one replay
    Refused,
    /// 404 after an upload: the server doesn't know it, or a proxy answered while the api was away
    NotFound,
    /// no connection, a busy server or an app that is too old: later, for every replay
    Later { retry_after: Option<Duration> },
}

pub trait UploadApi: Send + Sync + 'static {
    fn send(
        &self,
        token: &Token,
        replay: ReplayToSend,
    ) -> impl Future<Output = Result<ReplayAnswer, UploadFailure>> + Send;

    fn read(
        &self,
        token: &Token,
        upload_id: &str,
    ) -> impl Future<Output = Result<ReplayAnswer, UploadFailure>> + Send;
}

pub struct UploadClient {
    client: Client,
    app_version: String,
}

impl UploadClient {
    pub fn new(base_url: &str, app_version: &str) -> Result<Self, String> {
        let http_client = reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .connect_timeout(CONNECT_TIMEOUT)
            .build()
            .map_err(|error| format!("build the upload http client: {error}"))?;

        Ok(Self {
            client: Client::new_with_client(base_url, http_client),
            app_version: app_version.to_string(),
        })
    }

    async fn post_replay(
        &self,
        token: &Token,
        replay: ReplayToSend,
    ) -> Result<DesktopReplay, ApiError> {
        let file_name = replay.file_name.parse().map_err(|_| ApiFailure::Rejected)?;

        let answer = self
            .client
            .post_desktop_replay(
                &file_name,
                Some(replay.modified_ms as f64),
                &token.bearer(),
                &self.app_version.parse().map_err(|_| ApiFailure::Rejected)?,
                replay.bytes,
            )
            .await
            .map_err(failure_from_error)?;

        Ok(answer.into_inner())
    }

    async fn get_replay(&self, token: &Token, upload_id: &str) -> Result<DesktopReplay, ApiError> {
        let answer = self
            .client
            .get_desktop_replay(
                upload_id,
                &token.bearer(),
                &self.app_version.parse().map_err(|_| ApiFailure::Rejected)?,
            )
            .await
            .map_err(failure_from_error)?;

        Ok(answer.into_inner())
    }
}

impl UploadApi for UploadClient {
    async fn send(
        &self,
        token: &Token,
        replay: ReplayToSend,
    ) -> Result<ReplayAnswer, UploadFailure> {
        let answer = read_answer(self.post_replay(token, replay).await, "send a replay");

        // sending always has a route, so only a proxy says otherwise
        answer.map_err(|failure| match failure {
            UploadFailure::NotFound => UploadFailure::Later { retry_after: None },
            failure => failure,
        })
    }

    async fn read(&self, token: &Token, upload_id: &str) -> Result<ReplayAnswer, UploadFailure> {
        read_answer(
            self.get_replay(token, upload_id).await,
            "ask after a replay",
        )
    }
}

fn read_answer(
    answer: Result<DesktopReplay, ApiError>,
    action: &str,
) -> Result<ReplayAnswer, UploadFailure> {
    answer
        .and_then(|replay| Ok(standing_of(replay)?))
        .map_err(|error| {
            log::warn!("{action}: {}", describe(&error));

            upload_failure(&error)
        })
}

/// a status this version doesn't know counts as being read
fn standing_of(replay: DesktopReplay) -> Result<ReplayAnswer, ApiFailure> {
    match replay.status.as_str() {
        "done" => Ok(match replay.match_id {
            Some(match_id) => ReplayAnswer::Done { match_id },
            None => ReplayAnswer::Refused {
                reason: "match-removed".to_string(),
            },
        }),
        "rejected" if !replay.can_send_again => Ok(ReplayAnswer::Refused {
            reason: replay.rejection.unwrap_or_default(),
        }),
        // only a limit refuses a replay for now without keeping an upload of it
        "rejected" if replay.upload_id.is_none() => Ok(ReplayAnswer::AccountIsFull),
        "rejected" => Ok(ReplayAnswer::RefusedForNow),
        _ => Ok(ReplayAnswer::BeingRead {
            upload_id: replay.upload_id.ok_or(ApiFailure::InvalidAnswer)?,
        }),
    }
}

fn upload_failure(error: &ApiError) -> UploadFailure {
    match error.status {
        Some(401) => return UploadFailure::SignedOut,
        Some(403) => return UploadFailure::Closed,
        Some(404) => return UploadFailure::NotFound,
        Some(400 | 413) => return UploadFailure::Refused,
        _ => {}
    }

    UploadFailure::Later {
        retry_after: error.failure.retry_after(),
    }
}
