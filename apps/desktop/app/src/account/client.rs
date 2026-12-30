//! the app's sign-in requests to `/desktop/v1`

use std::future::Future;
use std::time::Duration;

use brawltome_contracts::generated::types::{
    DesktopLinkInput, DesktopLinkPoll, DesktopLinkStart, DesktopLinkTokenInput,
};
use brawltome_contracts::generated::Client;

use super::Token;
use crate::api_failure::{describe, failure_from_error, ApiError, ApiFailure};

const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// 401
const SIGNED_OUT_STATUS: u16 = 401;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StartedLink {
    pub secret: String,
    pub user_code: String,
    pub approve_url: String,
    pub interval: Duration,
    pub expires_in: Duration,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LinkAnswer {
    Waiting,
    Approved { token: Token, name: String },
    Denied,
    Expired,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SessionAnswer {
    SignedIn {
        name: String,
        can_upload: bool,
    },
    /// the token no longer works, for example after signing out on the site
    SignedOut,
}

pub trait AccountApi: Send + Sync + 'static {
    fn start_link(
        &self,
        device_name: &str,
    ) -> impl Future<Output = Result<StartedLink, ApiFailure>> + Send;

    fn poll_link(
        &self,
        secret: &str,
    ) -> impl Future<Output = Result<LinkAnswer, ApiFailure>> + Send;

    fn read_session(
        &self,
        token: &Token,
    ) -> impl Future<Output = Result<SessionAnswer, ApiFailure>> + Send;

    fn sign_out(&self, token: &Token) -> impl Future<Output = Result<(), ApiFailure>> + Send;
}

pub struct AccountClient {
    client: Client,
    app_version: String,
}

impl AccountClient {
    pub fn new(base_url: &str, app_version: &str) -> Result<Self, String> {
        let http_client = reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .connect_timeout(REQUEST_TIMEOUT)
            .build()
            .map_err(|error| format!("build the account http client: {error}"))?;

        Ok(Self {
            client: Client::new_with_client(base_url, http_client),
            app_version: app_version.to_string(),
        })
    }

    /// every route has a type of its own for the same header
    fn version<T: std::str::FromStr>(&self) -> Result<T, ApiError> {
        self.app_version
            .parse()
            .map_err(|_| ApiFailure::Rejected.into())
    }

    async fn post_link(&self, device_name: &str) -> Result<StartedLink, ApiError> {
        let body = DesktopLinkInput {
            device_name: device_name.parse().map_err(|_| ApiFailure::Rejected)?,
        };

        let started = self
            .client
            .post_desktop_link(&self.version()?, &body)
            .await
            .map_err(failure_from_error)?;

        Ok(read_started_link(started.into_inner()))
    }

    async fn post_link_token(&self, secret: &str) -> Result<LinkAnswer, ApiError> {
        let body = DesktopLinkTokenInput {
            device_secret: secret.parse().map_err(|_| ApiFailure::Rejected)?,
        };

        let poll = self
            .client
            .post_desktop_link_token(&self.version()?, &body)
            .await
            .map_err(failure_from_error)?;

        Ok(read_link_answer(poll.into_inner())?)
    }

    async fn get_session(&self, token: &Token) -> Result<SessionAnswer, ApiError> {
        let session = self
            .client
            .get_desktop_session(&bearer(token), &self.version()?)
            .await
            .map_err(failure_from_error);

        match session {
            Ok(session) => {
                let session = session.into_inner();

                Ok(SessionAnswer::SignedIn {
                    name: session.account.name,
                    can_upload: session.can_upload,
                })
            }
            Err(error) if error.status == Some(SIGNED_OUT_STATUS) => Ok(SessionAnswer::SignedOut),
            Err(error) => Err(error),
        }
    }

    async fn post_sign_out(&self, token: &Token) -> Result<(), ApiError> {
        let signed_out = self
            .client
            .post_desktop_session_sign_out(&bearer(token), &self.version()?)
            .await
            .map_err(failure_from_error);

        match signed_out {
            Ok(_) => Ok(()),
            // it was signed out before
            Err(error) if error.status == Some(SIGNED_OUT_STATUS) => Ok(()),
            Err(error) => Err(error),
        }
    }
}

impl AccountApi for AccountClient {
    async fn start_link(&self, device_name: &str) -> Result<StartedLink, ApiFailure> {
        log_failure("start a sign-in", self.post_link(device_name).await)
    }

    async fn poll_link(&self, secret: &str) -> Result<LinkAnswer, ApiFailure> {
        log_failure("ask after a sign-in", self.post_link_token(secret).await)
    }

    async fn read_session(&self, token: &Token) -> Result<SessionAnswer, ApiFailure> {
        log_failure("read the session", self.get_session(token).await)
    }

    async fn sign_out(&self, token: &Token) -> Result<(), ApiFailure> {
        log_failure("sign out", self.post_sign_out(token).await)
    }
}

fn bearer(token: &Token) -> String {
    format!("Bearer {}", token.as_str())
}

fn log_failure<T>(action: &str, answer: Result<T, ApiError>) -> Result<T, ApiFailure> {
    answer.map_err(|error| {
        log::warn!("{action}: {}", describe(&error));

        error.failure
    })
}

fn read_started_link(started: DesktopLinkStart) -> StartedLink {
    StartedLink {
        secret: started.device_secret,
        user_code: started.user_code,
        approve_url: started.approve_url,
        interval: Duration::from_secs(u64::from(started.interval_seconds.get())),
        expires_in: Duration::from_secs(u64::from(started.expires_in_seconds.get())),
    }
}

/// a status this version doesn't know counts as waiting, until the api calls the link expired
fn read_link_answer(poll: DesktopLinkPoll) -> Result<LinkAnswer, ApiFailure> {
    match poll.status.as_str() {
        "approved" => {
            let token = poll.token.ok_or(ApiFailure::InvalidAnswer)?;
            let account = poll.account.ok_or(ApiFailure::InvalidAnswer)?;

            Ok(LinkAnswer::Approved {
                token: Token::new(token),
                name: account.name,
            })
        }
        "denied" => Ok(LinkAnswer::Denied),
        "expired" => Ok(LinkAnswer::Expired),
        _ => Ok(LinkAnswer::Waiting),
    }
}
