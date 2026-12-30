//! the BrawlTome account the app is signed in to: signing in by approving in the browser, and signing out

mod client;
mod runner;
mod token_store;

use std::fmt;

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::{mpsc, watch};

use crate::api_failure::ApiFailure;

pub use client::{AccountApi, AccountClient, LinkAnswer, SessionAnswer, StartedLink};
pub use runner::{spawn, AccountPorts};
pub use token_store::{system_token_store, StoredAccount, TokenStore};

const ACCOUNT_EVENT: &str = "app://account";

/// lets the app act for the player, so it never reaches a log or the page
#[derive(Clone, PartialEq, Eq)]
pub struct Token(String);

impl Token {
    pub fn new(token: String) -> Self {
        Self(token)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// the authorization header it goes in
    pub fn bearer(&self) -> String {
        format!("Bearer {}", self.0)
    }
}

impl fmt::Debug for Token {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Token(..)")
    }
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum AccountState {
    /// windows wouldn't give the stored sign-in yet, so whether there is one isn't known
    Loading,
    SignedOut {
        problem: Option<SignInProblem>,
    },
    /// the browser opens as soon as the api answers
    Starting,
    WaitingForApproval {
        /// the approve page shows it too, so the player can compare them
        user_code: String,
    },
    SignedIn {
        name: String,
        /// true until the api says otherwise
        can_upload: bool,
        #[serde(skip)]
        token: Token,
    },
}

impl AccountState {
    /// not while it isn't known: a slow start must cost nobody the overlay
    pub fn is_signed_out(&self) -> bool {
        !matches!(self, Self::SignedIn { .. } | Self::Loading)
    }
}

/// why the last try to sign in ended without an account
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SignInProblem {
    Cancelled,
    Expired,
    Offline,
    Unavailable,
    UpdateRequired,
    /// the token stopped working: ended on the site, or unused for too long
    SignedOut,
    /// windows didn't give the stored sign-in, which may still be there
    Unreadable,
}

impl From<&ApiFailure> for SignInProblem {
    fn from(failure: &ApiFailure) -> Self {
        match failure {
            ApiFailure::Offline => Self::Offline,
            ApiFailure::UpdateRequired { .. } => Self::UpdateRequired,
            ApiFailure::RateLimited { .. }
            | ApiFailure::Unavailable { .. }
            | ApiFailure::Rejected
            | ApiFailure::InvalidAnswer => Self::Unavailable,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AccountCommand {
    /// while one waits for its approval, this opens the browser again
    SignIn,
    CancelSignIn,
    SignOut,
    /// the api refused the token, so ask whether it still works
    CheckSession,
}

/// what the rest of the app holds to read the account and to change it
#[derive(Clone)]
pub struct AccountHandle {
    commands: mpsc::UnboundedSender<AccountCommand>,
    state: watch::Receiver<AccountState>,
}

impl AccountHandle {
    #[cfg(test)]
    pub fn for_test(
        commands: mpsc::UnboundedSender<AccountCommand>,
        state: watch::Receiver<AccountState>,
    ) -> Self {
        Self { commands, state }
    }

    pub fn send(&self, command: AccountCommand) {
        if self.commands.send(command).is_err() {
            log::warn!("{command:?} dropped: the account task has stopped");
        }
    }

    pub fn state(&self) -> watch::Receiver<AccountState> {
        self.state.clone()
    }
}

/// says at once and after every change whether nobody is signed in
pub async fn follow_signed_out(mut state: watch::Receiver<AccountState>, report: impl Fn(bool)) {
    loop {
        let is_signed_out = state.borrow_and_update().is_signed_out();
        report(is_signed_out);

        if state.changed().await.is_err() {
            return;
        }
    }
}

/// sends the page every new state
pub fn forward_state(app: &AppHandle, mut state: watch::Receiver<AccountState>) {
    let app = app.clone();

    tauri::async_runtime::spawn(async move {
        while state.changed().await.is_ok() {
            let current = state.borrow_and_update().clone();

            if let Err(error) = app.emit_to(crate::main_window::MAIN_LABEL, ACCOUNT_EVENT, &current)
            {
                log::warn!("send the account to the main window: {error}");
            }
        }
    });
}

#[tauri::command]
pub fn get_account(account: State<'_, AccountHandle>) -> AccountState {
    let state = account.state();
    let current = state.borrow().clone();

    current
}

#[tauri::command]
pub fn sign_in(account: State<'_, AccountHandle>) {
    account.send(AccountCommand::SignIn);
}

#[tauri::command]
pub fn cancel_sign_in(account: State<'_, AccountHandle>) {
    account.send(AccountCommand::CancelSignIn);
}

#[tauri::command]
pub fn sign_out(account: State<'_, AccountHandle>) {
    account.send(AccountCommand::SignOut);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_page_and_the_log_never_get_the_token() {
        let state = AccountState::SignedIn {
            name: "Ada".to_string(),
            can_upload: true,
            token: Token::new("very-secret".to_string()),
        };

        let page = serde_json::to_value(&state).unwrap();

        assert!(!page.to_string().contains("very-secret"));
        assert!(!format!("{state:?}").contains("very-secret"));
    }

    #[tokio::test]
    async fn the_overlay_hears_who_is_signed_out_from_the_start_on() {
        let signed_in = AccountState::SignedIn {
            name: "Ada".to_string(),
            can_upload: true,
            token: Token::new("token".to_string()),
        };
        let (sender, state) = watch::channel(AccountState::Loading);
        let (reports, mut reported) = mpsc::unbounded_channel();
        let report = move |is_signed_out| reports.send(is_signed_out).unwrap();
        tokio::spawn(follow_signed_out(state, report));

        assert_eq!(reported.recv().await, Some(false));
        sender.send_replace(AccountState::SignedOut { problem: None });
        assert_eq!(reported.recv().await, Some(true));
        sender.send_replace(AccountState::Starting);
        assert_eq!(reported.recv().await, Some(true));
        sender.send_replace(signed_in);
        assert_eq!(reported.recv().await, Some(false));
    }

    // the page's tests read the same file
    #[test]
    fn the_page_gets_every_state_in_the_shape_it_reads() {
        let problems = [
            SignInProblem::Cancelled,
            SignInProblem::Expired,
            SignInProblem::Offline,
            SignInProblem::Unavailable,
            SignInProblem::UpdateRequired,
            SignInProblem::SignedOut,
        ];
        let mut states = vec![
            AccountState::Loading,
            AccountState::SignedOut { problem: None },
        ];
        states.extend(problems.map(|problem| AccountState::SignedOut {
            problem: Some(problem),
        }));
        states.extend([
            AccountState::Starting,
            AccountState::WaitingForApproval {
                user_code: "ABCD-2345".to_string(),
            },
            AccountState::SignedIn {
                name: "Ada".to_string(),
                can_upload: true,
                token: Token::new("very-secret".to_string()),
            },
        ]);
        let expected: serde_json::Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/account-states.json"))
                .unwrap();

        assert_eq!(serde_json::to_value(states).unwrap(), expected);
    }
}
