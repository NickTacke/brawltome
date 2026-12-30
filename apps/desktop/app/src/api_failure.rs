//! how a request to `/desktop/v1` failed, the same for every client of it

use std::time::Duration;

use brawltome_contracts::generated::types::DesktopUpdateRequired;
use brawltome_contracts::generated::Error;

// callers wait this long at least and at most, so an odd header can't hot-loop or stall them
const MIN_RETRY_AFTER_SECONDS: u64 = 1;
const MAX_RETRY_AFTER_SECONDS: u64 = 300;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ApiFailure {
    /// 426
    UpdateRequired { minimum_version: String },
    /// 429
    RateLimited { retry_after_seconds: Option<u32> },
    /// any 5xx
    Unavailable { retry_after_seconds: Option<u32> },
    /// no connection, or no answer in time
    Offline,
    /// 400, any other 4xx, or an id the contract refuses
    Rejected,
    /// not the contract, or a requested player is missing
    InvalidAnswer,
}

impl ApiFailure {
    /// how long the server asked to wait
    pub fn retry_after(&self) -> Option<Duration> {
        match self {
            Self::RateLimited {
                retry_after_seconds,
            }
            | Self::Unavailable {
                retry_after_seconds,
            } => retry_after_seconds.map(|seconds| Duration::from_secs(u64::from(seconds))),
            _ => None,
        }
    }
}

/// a failure plus the http status it came with, for the log line only
pub struct ApiError {
    pub failure: ApiFailure,
    pub status: Option<u16>,
}

impl From<ApiFailure> for ApiError {
    fn from(failure: ApiFailure) -> Self {
        Self {
            failure,
            status: None,
        }
    }
}

pub fn failure_from_error(error: Error<DesktopUpdateRequired>) -> ApiError {
    let status = error.status().map(|status| status.as_u16());

    ApiError {
        failure: failure_from_kind(error),
        status,
    }
}

fn failure_from_kind(error: Error<DesktopUpdateRequired>) -> ApiFailure {
    match error {
        Error::ErrorResponse(update_required) => ApiFailure::UpdateRequired {
            minimum_version: update_required.into_inner().minimum_version.to_string(),
        },
        Error::UnexpectedResponse(response) => failure_from_status(&response),
        Error::CommunicationError(_) => ApiFailure::Offline,
        Error::ResponseBodyError(error) if error.is_timeout() => ApiFailure::Offline,
        _ => ApiFailure::InvalidAnswer,
    }
}

fn failure_from_status(response: &reqwest::Response) -> ApiFailure {
    let status = response.status();
    let retry_after_seconds = read_retry_after_seconds(response);

    if status.as_u16() == 429 {
        return ApiFailure::RateLimited {
            retry_after_seconds,
        };
    }
    if status.is_server_error() {
        return ApiFailure::Unavailable {
            retry_after_seconds,
        };
    }
    if status.is_client_error() {
        return ApiFailure::Rejected;
    }

    ApiFailure::InvalidAnswer
}

/// plain digits only (no sign, no http date), kept between the min and max wait
fn read_retry_after_seconds(response: &reqwest::Response) -> Option<u32> {
    let value = response.headers().get(reqwest::header::RETRY_AFTER)?;
    let text = value.to_str().ok()?.trim();

    let is_plain_digits = !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit());
    if !is_plain_digits {
        return None;
    }

    // digits too long for a u64 are far above the cap
    let seconds = text.parse::<u64>().unwrap_or(u64::MAX);
    let clamped = seconds.clamp(MIN_RETRY_AFTER_SECONDS, MAX_RETRY_AFTER_SECONDS);

    u32::try_from(clamped).ok()
}

/// the failure kind and the http status when there is one, never a body
pub fn describe(error: &ApiError) -> String {
    let kind = match error.failure {
        ApiFailure::UpdateRequired { .. } => "update required",
        ApiFailure::RateLimited { .. } => "rate limited",
        ApiFailure::Unavailable { .. } => "unavailable",
        ApiFailure::Offline => "no answer from the api",
        ApiFailure::Rejected => "request rejected",
        ApiFailure::InvalidAnswer => "answer is not the contract",
    };

    match error.status {
        Some(status) => format!("{kind} (status {status})"),
        None => format!("{kind} (no status)"),
    }
}
