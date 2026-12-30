//! runs signing in and out, one command at a time, on a task that lives as long as the app

use std::sync::Arc;
use std::time::Duration;

use tokio::sync::{mpsc, watch};
use tokio::time::{sleep, Instant};

use super::client::{AccountApi, LinkAnswer, SessionAnswer, StartedLink};
use super::token_store::{StoredAccount, TokenStore};
use super::{AccountCommand, AccountHandle, AccountState, SignInProblem, Token};
use crate::api_failure::ApiFailure;
use crate::app_status::AppStatus;
use crate::session_runner::LinkOpener;

/// the api leaves an approval in the last second two more minutes for the token to be fetched
const APPROVAL_GRACE: Duration = Duration::from_secs(150);

const SESSION_RETRY_INTERVAL: Duration = Duration::from_secs(600);

pub struct AccountPorts<A, S> {
    pub api: Arc<A>,
    pub store: S,
    pub links: Arc<dyn LinkOpener>,
    /// nothing is sent while a match runs
    pub app_status: watch::Receiver<AppStatus>,
    pub device_name: String,
}

pub fn spawn<A: AccountApi, S: TokenStore>(ports: AccountPorts<A, S>) -> AccountHandle {
    let (command_sender, commands) = mpsc::unbounded_channel();
    let stored = ports.store.load().unwrap_or_else(|error| {
        log::warn!("{error}");
        None
    });
    let has_stored = stored.is_some();
    let (state_sender, state) = watch::channel(stored.map_or(signed_out(None), signed_in));

    let runner = Runner {
        ports,
        state: state_sender,
        should_check_session: has_stored,
    };
    tokio::spawn(runner.run(commands));

    AccountHandle {
        commands: command_sender,
        state,
    }
}

struct Runner<A, S> {
    ports: AccountPorts<A, S>,
    state: watch::Sender<AccountState>,
    /// until the api answered once about the token in use
    should_check_session: bool,
}

enum StartEnd {
    Started(StartedLink),
    Failed(ApiFailure),
    Cancelled,
}

/// how waiting for the player ended
enum WaitEnd {
    Answered(LinkAnswer),
    Cancelled,
    AppStopped,
}

impl<A: AccountApi, S: TokenStore> Runner<A, S> {
    async fn run(mut self, mut commands: mpsc::UnboundedReceiver<AccountCommand>) {
        loop {
            tokio::select! {
                command = commands.recv() => match command {
                    Some(AccountCommand::SignIn) => self.sign_in(&mut commands).await,
                    Some(AccountCommand::SignOut) => self.sign_out(),
                    // the sign-in it was for has ended
                    Some(AccountCommand::CancelSignIn) => {}
                    None => return,
                },
                session = self.check_session(), if self.should_check_session => {
                    self.follow_session(session);
                }
            }
        }
    }

    async fn sign_in(&mut self, commands: &mut mpsc::UnboundedReceiver<AccountCommand>) {
        if self.token().is_some() {
            return;
        }

        self.show(AccountState::Starting);

        let link = match self.start_link(commands).await {
            StartEnd::Started(link) => link,
            StartEnd::Failed(failure) => {
                return self.show(signed_out(Some((&failure).into())));
            }
            StartEnd::Cancelled => return self.show(signed_out(None)),
        };

        self.show(AccountState::WaitingForApproval {
            user_code: link.user_code.clone(),
        });

        match self.wait_for_player(&link, commands).await {
            WaitEnd::Answered(LinkAnswer::Approved { token, name }) => self.keep(token, name),
            WaitEnd::Answered(LinkAnswer::Denied) => {
                self.show(signed_out(Some(SignInProblem::Cancelled)));
            }
            WaitEnd::Answered(LinkAnswer::Expired | LinkAnswer::Waiting) => {
                self.show(signed_out(Some(SignInProblem::Expired)));
            }
            WaitEnd::Cancelled => self.show(signed_out(None)),
            WaitEnd::AppStopped => {}
        }
    }

    async fn start_link(&self, commands: &mut mpsc::UnboundedReceiver<AccountCommand>) -> StartEnd {
        let link = self.ports.api.start_link(&self.ports.device_name);
        tokio::pin!(link);

        loop {
            tokio::select! {
                link = &mut link => return link.map_or_else(StartEnd::Failed, StartEnd::Started),
                command = commands.recv() => match command {
                    // a second click, and the browser opens anyway
                    Some(AccountCommand::SignIn) => {}
                    Some(AccountCommand::CancelSignIn | AccountCommand::SignOut) | None => {
                        return StartEnd::Cancelled;
                    }
                },
            }
        }
    }

    async fn wait_for_player(
        &self,
        link: &StartedLink,
        commands: &mut mpsc::UnboundedReceiver<AccountCommand>,
    ) -> WaitEnd {
        self.ports.links.open(&link.approve_url);

        let answer = self.poll_until_answered(link);
        tokio::pin!(answer);

        loop {
            tokio::select! {
                answer = &mut answer => return WaitEnd::Answered(answer),
                command = commands.recv() => match command {
                    Some(AccountCommand::SignIn) => self.ports.links.open(&link.approve_url),
                    Some(AccountCommand::CancelSignIn | AccountCommand::SignOut) => {
                        return WaitEnd::Cancelled;
                    }
                    None => return WaitEnd::AppStopped,
                },
            }
        }
    }

    /// a failed question is asked again: the player may approve while the api or the connection is down
    async fn poll_until_answered(&self, link: &StartedLink) -> LinkAnswer {
        let ends_at = Instant::now() + link.expires_in + APPROVAL_GRACE;
        let mut wait = link.interval;

        while Instant::now() < ends_at {
            sleep(wait).await;
            self.wait_out_match().await;

            wait = match self.ports.api.poll_link(&link.secret).await {
                Ok(LinkAnswer::Waiting) => link.interval,
                Ok(answer) => return answer,
                Err(failure) => retry_after(&failure).max(link.interval),
            };
        }

        LinkAnswer::Expired
    }

    fn keep(&mut self, token: Token, name: String) {
        let account = StoredAccount { name, token };

        // it still works until the app is closed
        if let Err(error) = self.ports.store.save(&account) {
            log::warn!("{error}");
        }

        self.should_check_session = true;
        self.show(signed_in(account));
    }

    /// forgotten here first, so it also works offline
    fn sign_out(&mut self) {
        let Some(token) = self.token() else {
            return;
        };

        self.forget();

        let api = Arc::clone(&self.ports.api);

        // on its own, so signing in again doesn't wait for it
        tokio::spawn(async move {
            if api.sign_out(&token).await.is_err() {
                log::info!("signed out on this pc only; the account page can end it");
            }
        });
    }

    fn forget(&mut self) {
        if let Err(error) = self.ports.store.clear() {
            log::warn!("{error}");
        }

        self.should_check_session = false;
        self.show(signed_out(None));
    }

    /// asks until the api answers, so a start without a connection keeps the player signed in
    async fn check_session(&self) -> SessionAnswer {
        let Some(token) = self.token() else {
            return SessionAnswer::SignedOut;
        };

        loop {
            self.wait_out_match().await;

            match self.ports.api.read_session(&token).await {
                Ok(session) => return session,
                Err(_) => sleep(SESSION_RETRY_INTERVAL).await,
            }
        }
    }

    fn follow_session(&mut self, session: SessionAnswer) {
        self.should_check_session = false;

        let SessionAnswer::SignedIn { name, can_upload } = session else {
            log::info!("the sign-in was ended on the site");
            return self.forget();
        };
        let Some(token) = self.token() else {
            return;
        };

        self.show(AccountState::SignedIn {
            name,
            can_upload,
            token,
        });
    }

    async fn wait_out_match(&self) {
        let mut status = self.ports.app_status.clone();

        // an error means the session stopped, and no match is followed then
        let _ = status.wait_for(|status| !status.is_match_running).await;
    }

    fn token(&self) -> Option<Token> {
        match &*self.state.borrow() {
            AccountState::SignedIn { token, .. } => Some(token.clone()),
            _ => None,
        }
    }

    fn show(&self, state: AccountState) {
        self.state.send_replace(state);
    }
}

fn signed_out(problem: Option<SignInProblem>) -> AccountState {
    AccountState::SignedOut { problem }
}

fn signed_in(StoredAccount { name, token }: StoredAccount) -> AccountState {
    AccountState::SignedIn {
        name,
        can_upload: true,
        token,
    }
}

fn retry_after(failure: &ApiFailure) -> Duration {
    let seconds = match failure {
        ApiFailure::RateLimited {
            retry_after_seconds,
        }
        | ApiFailure::Unavailable {
            retry_after_seconds,
        } => retry_after_seconds.unwrap_or_default(),
        _ => 0,
    };

    Duration::from_secs(u64::from(seconds))
}

#[cfg(test)]
mod tests {
    use std::collections::VecDeque;
    use std::sync::Mutex;

    use super::*;

    const NAME: &str = "Ada";

    /// answers from a list each, and the last answer of a list for good
    #[derive(Default)]
    struct FakeApi {
        polls: Mutex<VecDeque<Result<LinkAnswer, ApiFailure>>>,
        sessions: Mutex<VecDeque<Result<SessionAnswer, ApiFailure>>>,
        is_offline: bool,
        start_takes: Duration,
        calls: Mutex<Vec<&'static str>>,
    }

    impl FakeApi {
        fn note(&self, call: &'static str) {
            self.calls.lock().unwrap().push(call);
        }

        fn count(&self, call: &str) -> usize {
            let calls = self.calls.lock().unwrap();

            calls.iter().filter(|noted| **noted == call).count()
        }
    }

    fn next<T: Clone>(answers: &Mutex<VecDeque<T>>) -> Option<T> {
        let mut answers = answers.lock().unwrap();

        if answers.len() > 1 {
            return answers.pop_front();
        }

        answers.front().cloned()
    }

    impl AccountApi for FakeApi {
        async fn start_link(&self, device_name: &str) -> Result<StartedLink, ApiFailure> {
            assert_eq!(device_name, "ADA-PC");
            self.note("start");
            sleep(self.start_takes).await;

            if self.is_offline {
                return Err(ApiFailure::Offline);
            }

            Ok(StartedLink {
                secret: "secret".to_string(),
                user_code: "ABCD-2345".to_string(),
                approve_url: "https://brawltome.app/desktop/link?code=ABCD-2345".to_string(),
                interval: Duration::from_secs(3),
                expires_in: Duration::from_secs(600),
            })
        }

        async fn poll_link(&self, secret: &str) -> Result<LinkAnswer, ApiFailure> {
            assert_eq!(secret, "secret");
            self.note("poll");

            next(&self.polls).unwrap_or(Ok(LinkAnswer::Waiting))
        }

        async fn read_session(&self, _token: &Token) -> Result<SessionAnswer, ApiFailure> {
            self.note("session");

            next(&self.sessions).unwrap_or(Ok(SessionAnswer::SignedIn {
                name: NAME.to_string(),
                can_upload: true,
            }))
        }

        async fn sign_out(&self, _token: &Token) -> Result<(), ApiFailure> {
            self.note("sign out");

            Ok(())
        }
    }

    #[derive(Default, Clone)]
    struct FakeStore(Arc<Mutex<Option<StoredAccount>>>);

    impl TokenStore for FakeStore {
        fn load(&self) -> Result<Option<StoredAccount>, String> {
            Ok(self.0.lock().unwrap().clone())
        }

        fn save(&self, account: &StoredAccount) -> Result<(), String> {
            *self.0.lock().unwrap() = Some(account.clone());
            Ok(())
        }

        fn clear(&self) -> Result<(), String> {
            *self.0.lock().unwrap() = None;
            Ok(())
        }
    }

    #[derive(Default)]
    struct OpenedLinks(Mutex<Vec<String>>);

    impl LinkOpener for OpenedLinks {
        fn open(&self, url: &str) {
            self.0.lock().unwrap().push(url.to_string());
        }
    }

    struct Harness {
        api: Arc<FakeApi>,
        store: FakeStore,
        links: Arc<OpenedLinks>,
        app_status: watch::Sender<AppStatus>,
        account: AccountHandle,
        state: watch::Receiver<AccountState>,
    }

    impl Harness {
        fn start(api: FakeApi, stored: Option<StoredAccount>) -> Self {
            let api = Arc::new(api);
            let store = FakeStore(Arc::new(Mutex::new(stored)));
            let links = Arc::new(OpenedLinks::default());
            let (app_status, app_status_receiver) = watch::channel(AppStatus::default());

            let account = spawn(AccountPorts {
                api: Arc::clone(&api),
                store: store.clone(),
                links: Arc::clone(&links) as Arc<dyn LinkOpener>,
                app_status: app_status_receiver,
                device_name: "ADA-PC".to_string(),
            });
            let state = account.state();

            Self {
                api,
                store,
                links,
                app_status,
                account,
                state,
            }
        }

        async fn until(&mut self, is_reached: impl FnMut(&AccountState) -> bool) -> AccountState {
            self.state.wait_for(is_reached).await.unwrap().clone()
        }

        async fn until_waiting(&mut self) {
            self.account.send(AccountCommand::SignIn);
            self.until(|state| matches!(state, AccountState::WaitingForApproval { .. }))
                .await;
        }

        /// the page's next state after waiting for the player
        async fn until_signed_out(&mut self) -> AccountState {
            self.until(|state| matches!(state, AccountState::SignedOut { .. }))
                .await
        }

        fn set_match_running(&self, is_match_running: bool) {
            self.app_status
                .send_modify(|status| status.is_match_running = is_match_running);
        }
    }

    fn stored() -> StoredAccount {
        StoredAccount {
            name: NAME.to_string(),
            token: Token::new("token".to_string()),
        }
    }

    fn approved() -> LinkAnswer {
        let StoredAccount { name, token } = stored();

        LinkAnswer::Approved { token, name }
    }

    fn api_that_polls(polls: impl IntoIterator<Item = Result<LinkAnswer, ApiFailure>>) -> FakeApi {
        FakeApi {
            polls: Mutex::new(polls.into_iter().collect()),
            ..FakeApi::default()
        }
    }

    fn api_with_sessions(
        sessions: impl IntoIterator<Item = Result<SessionAnswer, ApiFailure>>,
    ) -> FakeApi {
        FakeApi {
            sessions: Mutex::new(sessions.into_iter().collect()),
            ..FakeApi::default()
        }
    }

    #[tokio::test(start_paused = true)]
    async fn an_approval_in_the_browser_signs_the_app_in_and_is_kept() {
        let mut app = Harness::start(
            api_that_polls([Ok(LinkAnswer::Waiting), Ok(approved())]),
            None,
        );
        assert_eq!(*app.state.borrow(), signed_out(None));

        app.until_waiting().await;
        assert_eq!(
            *app.links.0.lock().unwrap(),
            ["https://brawltome.app/desktop/link?code=ABCD-2345"]
        );

        let state = app
            .until(|state| matches!(state, AccountState::SignedIn { .. }))
            .await;
        assert_eq!(state, signed_in(stored()));
        assert_eq!(app.store.load(), Ok(Some(stored())));
        assert_eq!(app.api.count("poll"), 2);
    }

    #[tokio::test(start_paused = true)]
    async fn a_connection_that_drops_while_waiting_does_not_end_the_sign_in() {
        let busy = ApiFailure::RateLimited {
            retry_after_seconds: Some(60),
        };
        let polls = [Err(ApiFailure::Offline), Err(busy), Ok(approved())];
        let mut app = Harness::start(api_that_polls(polls), None);
        let started_at = Instant::now();

        app.account.send(AccountCommand::SignIn);
        app.until(|state| matches!(state, AccountState::SignedIn { .. }))
            .await;

        // 3 s, 3 s, and the minute the api asked for
        assert_eq!(started_at.elapsed().as_secs(), 66);
    }

    #[tokio::test(start_paused = true)]
    async fn a_sign_in_that_ends_without_an_account_says_why() {
        for (answer, problem) in [
            (LinkAnswer::Denied, SignInProblem::Cancelled),
            (LinkAnswer::Expired, SignInProblem::Expired),
            // the api never answers anything else, and the app stops by itself
            (LinkAnswer::Waiting, SignInProblem::Expired),
        ] {
            let mut app = Harness::start(api_that_polls([Ok(answer)]), None);

            app.until_waiting().await;

            assert_eq!(app.until_signed_out().await, signed_out(Some(problem)));
            assert_eq!(app.store.load(), Ok(None));
        }
    }

    #[tokio::test(start_paused = true)]
    async fn a_sign_in_that_cannot_start_opens_no_browser() {
        let api = FakeApi {
            is_offline: true,
            ..FakeApi::default()
        };
        let mut app = Harness::start(api, None);

        app.account.send(AccountCommand::SignIn);
        let state = app
            .until(|state| *state == signed_out(Some(SignInProblem::Offline)))
            .await;

        assert_eq!(state, signed_out(Some(SignInProblem::Offline)));
        assert!(app.links.0.lock().unwrap().is_empty());
    }

    #[tokio::test(start_paused = true)]
    async fn while_waiting_the_browser_opens_again_and_the_player_can_cancel() {
        let mut app = Harness::start(FakeApi::default(), None);

        app.until_waiting().await;
        app.account.send(AccountCommand::SignIn);
        app.account.send(AccountCommand::CancelSignIn);

        assert_eq!(app.until_signed_out().await, signed_out(None));
        assert_eq!(app.links.0.lock().unwrap().len(), 2);
        assert_eq!(app.api.count("start"), 1);
    }

    #[tokio::test(start_paused = true)]
    async fn before_the_browser_opens_a_second_click_does_nothing_and_cancel_works() {
        let api = FakeApi {
            start_takes: Duration::from_secs(5),
            ..FakeApi::default()
        };
        let mut app = Harness::start(api, None);

        app.account.send(AccountCommand::SignIn);
        app.account.send(AccountCommand::SignIn);
        app.until(|state| *state == AccountState::Starting).await;
        app.account.send(AccountCommand::CancelSignIn);

        assert_eq!(app.until_signed_out().await, signed_out(None));

        sleep(Duration::from_secs(60)).await;
        assert!(app.links.0.lock().unwrap().is_empty());
        assert_eq!(app.api.count("start"), 1);
    }

    #[tokio::test(start_paused = true)]
    async fn nothing_is_asked_while_a_match_runs() {
        let mut app = Harness::start(FakeApi::default(), None);
        app.until_waiting().await;
        app.set_match_running(true);

        sleep(Duration::from_secs(120)).await;
        assert_eq!(app.api.count("poll"), 0);

        app.set_match_running(false);
        sleep(Duration::from_secs(1)).await;
        assert_eq!(app.api.count("poll"), 1);
    }

    #[tokio::test(start_paused = true)]
    async fn a_start_keeps_the_player_signed_in_and_asks_the_api_once() {
        let session = SessionAnswer::SignedIn {
            name: "Ada Renamed".to_string(),
            can_upload: false,
        };
        let api = api_with_sessions([Err(ApiFailure::Offline), Ok(session)]);
        let mut app = Harness::start(api, Some(stored()));

        assert_eq!(*app.state.borrow(), signed_in(stored()));

        let state = app
            .until(|state| {
                matches!(
                    state,
                    AccountState::SignedIn {
                        can_upload: false,
                        ..
                    }
                )
            })
            .await;
        assert!(matches!(state, AccountState::SignedIn { name, .. } if name == "Ada Renamed"));

        sleep(Duration::from_secs(3_600)).await;
        assert_eq!(app.api.count("session"), 2);
    }

    #[tokio::test(start_paused = true)]
    async fn a_token_ended_on_the_site_is_forgotten() {
        let api = api_with_sessions([Ok(SessionAnswer::SignedOut)]);
        let mut app = Harness::start(api, Some(stored()));

        assert_eq!(app.until_signed_out().await, signed_out(None));
        assert_eq!(app.store.load(), Ok(None));
    }

    #[tokio::test(start_paused = true)]
    async fn signing_out_forgets_the_token_and_tells_the_api() {
        let mut app = Harness::start(FakeApi::default(), Some(stored()));

        app.account.send(AccountCommand::SignOut);
        assert_eq!(app.until_signed_out().await, signed_out(None));
        assert_eq!(app.store.load(), Ok(None));

        sleep(Duration::from_secs(1)).await;
        assert_eq!(app.api.count("sign out"), 1);
    }
}
