//! runs signing in and out, one command at a time, on a task that lives as long as the app

use std::sync::Arc;
use std::time::Duration;

use tokio::sync::{mpsc, oneshot, watch};
use tokio::time::{sleep, sleep_until, Instant};

use super::client::{AccountApi, LinkAnswer, SessionAnswer, StartedLink};
use super::token_store::{StoredAccount, TokenStore};
use super::{AccountCommand, AccountHandle, AccountState, SignInProblem, Token};
use crate::api_failure::ApiFailure;
use crate::app_status::AppStatus;
use crate::session_runner::LinkOpener;

/// the api leaves an approval in the last second two more minutes for the token to be fetched
const APPROVAL_GRACE: Duration = Duration::from_secs(150);

/// at login, windows may still be starting what keeps the sign-in
const LOAD_RETRIES: [Duration; 5] = [
    Duration::from_secs(1),
    Duration::from_secs(4),
    Duration::from_secs(10),
    Duration::from_secs(15),
    Duration::from_secs(30),
];

const SESSION_RETRY_INTERVAL: Duration = Duration::from_secs(600);

/// the app runs for weeks, and the account page can end its sign-in at any time
const SESSION_CHECK_INTERVAL: Duration = Duration::from_secs(24 * 60 * 60);

/// detection needs a moment after the start to say that a match runs already
const FIRST_SESSION_CHECK_HOLD_OFF: Duration = Duration::from_secs(10);

pub struct AccountPorts<A, S> {
    pub api: Arc<A>,
    pub store: S,
    pub links: Arc<dyn LinkOpener>,
    /// nothing is asked by itself while a match runs; the player's own clicks go out at once
    pub app_status: watch::Receiver<AppStatus>,
    pub device_name: String,
}

pub fn spawn<A: AccountApi, S: TokenStore>(ports: AccountPorts<A, S>) -> AccountHandle {
    let (command_sender, commands) = mpsc::unbounded_channel();
    let (state_sender, state) = watch::channel(load(&ports.store));

    let runner = Runner {
        ports,
        state: state_sender,
        session_check_at: Instant::now() + FIRST_SESSION_CHECK_HOLD_OFF,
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
    session_check_at: Instant,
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
        self.finish_loading().await;

        loop {
            tokio::select! {
                command = commands.recv() => match command {
                    Some(AccountCommand::SignIn) => self.sign_in(&mut commands).await,
                    Some(AccountCommand::SignOut) => self.sign_out(),
                    Some(AccountCommand::CheckSession) => self.session_check_at = Instant::now(),
                    // the sign-in it was for has ended
                    Some(AccountCommand::CancelSignIn) => {}
                    None => return,
                },
                session = self.check_session(), if self.token().is_some() => {
                    self.follow_session(session);
                }
            }
        }
    }

    /// a sign-in that can't be read for this long is taken for none, so the player can sign in again
    async fn finish_loading(&self) {
        for wait in LOAD_RETRIES {
            if *self.state.borrow() != AccountState::Loading {
                return;
            }

            sleep(wait).await;
            self.show(load(&self.ports.store));
        }

        if *self.state.borrow() == AccountState::Loading {
            self.show(signed_out(Some(SignInProblem::Unreadable)));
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
                    Some(AccountCommand::SignIn | AccountCommand::CheckSession) => {}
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
                // an approval that is already in wins, as nothing would end its token otherwise
                biased;
                answer = &mut answer => return WaitEnd::Answered(answer),
                command = commands.recv() => match command {
                    Some(AccountCommand::SignIn) => self.ports.links.open(&link.approve_url),
                    Some(AccountCommand::CancelSignIn | AccountCommand::SignOut) => {
                        return WaitEnd::Cancelled;
                    }
                    Some(AccountCommand::CheckSession) => {}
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

            wait = match self.poll_link(&link.secret).await {
                Ok(LinkAnswer::Waiting) => link.interval,
                Ok(answer) => return answer,
                Err(failure) => failure.retry_after().unwrap_or_default().max(link.interval),
            };
        }

        LinkAnswer::Expired
    }

    /// the token is handed out once, so a poll the player cancels still runs to its end and returns what it got
    async fn poll_link(&self, secret: &str) -> Result<LinkAnswer, ApiFailure> {
        let (answer_sender, answer) = oneshot::channel();
        let api = Arc::clone(&self.ports.api);
        let secret = secret.to_string();

        tokio::spawn(async move {
            let unread = answer_sender.send(api.poll_link(&secret).await);

            if let Err(Ok(LinkAnswer::Approved { token, .. })) = unread {
                end_on_server(api, token).await;
            }
        });

        answer.await.unwrap_or(Err(ApiFailure::Offline))
    }

    fn keep(&mut self, token: Token, name: String) {
        let account = StoredAccount { name, token };

        self.save(&account);
        self.session_check_at = Instant::now();
        self.show(signed_in(account));
    }

    /// without it the sign-in still works until the app is closed
    fn save(&self, account: &StoredAccount) {
        if let Err(error) = self.ports.store.save(account) {
            log::warn!("{error}");
        }
    }

    /// forgotten here first, so it also works offline
    fn sign_out(&mut self) {
        let Some(token) = self.token() else {
            return;
        };

        self.forget(None);

        // on its own, so signing in again doesn't wait for it
        tokio::spawn(end_on_server(Arc::clone(&self.ports.api), token));
    }

    fn forget(&self, problem: Option<SignInProblem>) {
        if let Err(error) = self.ports.store.clear() {
            log::warn!("{error}");
        }

        self.show(signed_out(problem));
    }

    /// waits until it is due and asks until the api answers, so no connection never signs the player out
    async fn check_session(&self) -> SessionAnswer {
        let Some(token) = self.token() else {
            return SessionAnswer::SignedOut;
        };

        sleep_until(self.session_check_at).await;

        loop {
            self.wait_until_free().await;

            match self.ports.api.read_session(&token).await {
                Ok(session) => return session,
                Err(_) => sleep(SESSION_RETRY_INTERVAL).await,
            }
        }
    }

    fn follow_session(&mut self, session: SessionAnswer) {
        self.session_check_at = Instant::now() + SESSION_CHECK_INTERVAL;

        let SessionAnswer::SignedIn { name, can_upload } = session else {
            log::info!("the api no longer takes the sign-in");
            return self.forget(Some(SignInProblem::SignedOut));
        };
        let Some(token) = self.token() else {
            return;
        };

        // the player may have a new name since
        self.save(&StoredAccount {
            name: name.clone(),
            token: token.clone(),
        });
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

    /// for what the player isn't waiting for: also not while the app can't tell whether a match runs
    async fn wait_until_free(&self) {
        let mut status = self.ports.app_status.clone();

        let _ = status.wait_for(AppStatus::is_free_for_work).await;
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

async fn end_on_server<A: AccountApi>(api: Arc<A>, token: Token) {
    if api.sign_out(&token).await.is_err() {
        log::info!("signed out on this pc only; the account page can end it");
    }
}

fn load(store: &impl TokenStore) -> AccountState {
    match store.load() {
        Ok(stored) => stored.map_or(signed_out(None), signed_in),
        Err(error) => {
            log::warn!("{error}");
            AccountState::Loading
        }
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

#[cfg(test)]
mod tests {
    use std::collections::VecDeque;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Mutex;

    use super::*;
    use crate::app_status::{DetectionStatus, GameStatus};

    const NAME: &str = "Ada";

    /// answers from a list each, and the last answer of a list for good
    #[derive(Default)]
    struct FakeApi {
        polls: Mutex<VecDeque<Result<LinkAnswer, ApiFailure>>>,
        sessions: Mutex<VecDeque<Result<SessionAnswer, ApiFailure>>>,
        is_offline: bool,
        start_takes: Duration,
        poll_takes: Duration,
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
            sleep(self.poll_takes).await;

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
    struct FakeStore {
        account: Arc<Mutex<Option<StoredAccount>>>,
        is_broken: Arc<AtomicBool>,
    }

    impl FakeStore {
        fn fail_when_broken(&self) -> Result<(), String> {
            if self.is_broken.load(Ordering::Relaxed) {
                return Err("the store is broken".to_string());
            }

            Ok(())
        }
    }

    impl TokenStore for FakeStore {
        fn load(&self) -> Result<Option<StoredAccount>, String> {
            self.fail_when_broken()?;

            Ok(self.account.lock().unwrap().clone())
        }

        fn save(&self, account: &StoredAccount) -> Result<(), String> {
            self.fail_when_broken()?;
            *self.account.lock().unwrap() = Some(account.clone());

            Ok(())
        }

        fn clear(&self) -> Result<(), String> {
            self.fail_when_broken()?;
            *self.account.lock().unwrap() = None;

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
            let store = FakeStore {
                account: Arc::new(Mutex::new(stored)),
                ..FakeStore::default()
            };

            Self::start_with(api, store)
        }

        fn start_with(api: FakeApi, store: FakeStore) -> Self {
            let api = Arc::new(api);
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
            self.app_status.send_modify(|status| {
                status.game = GameStatus::Running { game_version: None };
                status.detection = DetectionStatus::Ready;
                status.is_match_running = is_match_running;
            });
        }
    }

    fn stored() -> StoredAccount {
        StoredAccount {
            name: NAME.to_string(),
            token: Token::new("token".to_string()),
        }
    }

    fn still_signed_in() -> SessionAnswer {
        SessionAnswer::SignedIn {
            name: NAME.to_string(),
            can_upload: true,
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
    async fn a_start_keeps_the_player_signed_in_and_asks_until_the_api_answers() {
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
        assert_eq!(app.store.load().unwrap().unwrap().name, "Ada Renamed");

        sleep(Duration::from_secs(3_600)).await;
        assert_eq!(app.api.count("session"), 2);
    }

    #[tokio::test(start_paused = true)]
    async fn a_token_ended_on_the_site_is_forgotten_within_a_day() {
        let api = api_with_sessions([Ok(still_signed_in()), Ok(SessionAnswer::SignedOut)]);
        let mut app = Harness::start(api, Some(stored()));
        let started_at = Instant::now();

        let expected = signed_out(Some(SignInProblem::SignedOut));
        assert_eq!(app.until_signed_out().await, expected);
        assert_eq!(app.store.load(), Ok(None));
        assert_eq!(started_at.elapsed().as_secs(), 10 + 24 * 60 * 60);
    }

    #[tokio::test(start_paused = true)]
    async fn a_refused_token_is_checked_at_once() {
        let api = api_with_sessions([Ok(still_signed_in()), Ok(SessionAnswer::SignedOut)]);
        let mut app = Harness::start(api, Some(stored()));
        sleep(Duration::from_secs(60)).await;
        let refused_at = Instant::now();

        app.account.send(AccountCommand::CheckSession);

        app.until_signed_out().await;
        assert_eq!(refused_at.elapsed(), Duration::ZERO);
    }

    #[tokio::test(start_paused = true)]
    async fn the_session_is_not_checked_while_a_match_runs() {
        let app = Harness::start(FakeApi::default(), Some(stored()));
        app.set_match_running(true);

        sleep(Duration::from_secs(120)).await;
        assert_eq!(app.api.count("session"), 0);

        app.set_match_running(false);
        sleep(Duration::from_secs(1)).await;
        assert_eq!(app.api.count("session"), 1);
    }

    #[tokio::test(start_paused = true)]
    async fn an_approval_that_comes_in_while_cancelling_is_ended() {
        let api = FakeApi {
            poll_takes: Duration::from_secs(2),
            ..api_that_polls([Ok(approved())])
        };
        let mut app = Harness::start(api, None);
        app.until_waiting().await;
        sleep(Duration::from_secs(4)).await;

        app.account.send(AccountCommand::CancelSignIn);
        assert_eq!(app.until_signed_out().await, signed_out(None));
        sleep(Duration::from_secs(4)).await;

        assert_eq!(app.api.count("poll"), 1);
        assert_eq!(app.api.count("sign out"), 1);
        assert_eq!(*app.state.borrow(), signed_out(None));
    }

    #[tokio::test(start_paused = true)]
    async fn a_broken_store_only_costs_the_next_start() {
        let store = FakeStore {
            is_broken: Arc::new(AtomicBool::new(true)),
            ..FakeStore::default()
        };
        let mut app = Harness::start_with(api_that_polls([Ok(approved())]), store);

        app.account.send(AccountCommand::SignIn);
        app.until(|state| matches!(state, AccountState::SignedIn { .. }))
            .await;
        app.account.send(AccountCommand::SignOut);

        assert_eq!(app.until_signed_out().await, signed_out(None));
    }

    #[tokio::test(start_paused = true)]
    async fn a_sign_in_windows_gives_only_after_a_while_is_still_there() {
        let store = FakeStore {
            account: Arc::new(Mutex::new(Some(stored()))),
            is_broken: Arc::new(AtomicBool::new(true)),
        };
        let mut app = Harness::start_with(FakeApi::default(), store.clone());
        assert_eq!(*app.state.borrow(), AccountState::Loading);

        sleep(Duration::from_secs(7)).await;
        store.is_broken.store(false, Ordering::Relaxed);

        app.until(|state| matches!(state, AccountState::SignedIn { .. }))
            .await;
    }

    #[tokio::test(start_paused = true)]
    async fn a_sign_in_windows_never_gives_lets_the_player_sign_in_again() {
        let store = FakeStore {
            account: Arc::new(Mutex::new(Some(stored()))),
            is_broken: Arc::new(AtomicBool::new(true)),
        };
        let mut app = Harness::start_with(FakeApi::default(), store);
        let started_at = Instant::now();

        let expected = signed_out(Some(SignInProblem::Unreadable));
        assert_eq!(app.until_signed_out().await, expected);
        assert_eq!(started_at.elapsed(), Duration::from_secs(60));

        app.until_waiting().await;
    }

    #[tokio::test(start_paused = true)]
    async fn the_session_is_not_checked_before_the_app_knows_whether_a_match_runs() {
        let app = Harness::start(FakeApi::default(), Some(stored()));
        app.app_status.send_modify(|status| {
            status.game = GameStatus::Running { game_version: None };
            status.detection = DetectionStatus::Starting;
        });

        sleep(Duration::from_secs(120)).await;
        assert_eq!(app.api.count("session"), 0);
    }

    #[tokio::test(start_paused = true)]
    async fn an_approval_that_is_in_wins_over_a_cancel() {
        // without its order, the two take turns at random
        for _ in 0..20 {
            let mut app = Harness::start(api_that_polls([Ok(approved())]), None);
            app.until_waiting().await;
            let cancel = app.account.clone();
            tokio::spawn(async move {
                sleep(Duration::from_secs(3)).await;
                cancel.send(AccountCommand::CancelSignIn);
            });

            sleep(Duration::from_secs(4)).await;
            let state = app.state.borrow().clone();
            let is_kept = state == signed_in(stored());
            assert!(is_kept || app.api.count("sign out") == 1, "{state:?}");
        }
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
