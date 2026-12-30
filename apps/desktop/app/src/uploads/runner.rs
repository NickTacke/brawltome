//! scans the folder and sends what it finds, one replay at a time, whenever a signed-in player wants it and no match runs

use std::io;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use tokio::sync::watch;
use tokio::time::{sleep_until, Instant};

use super::client::{ReplayAnswer, ReplayToSend, UploadApi, UploadFailure};
use super::clock::{epoch_ms_now, trusted_epoch_ms_now};
use super::queue::{QueuedReplay, ReplayState, UploadQueue};
use super::replay_file::{read_replay_kind, ReplayKind, UnreadableReplay};
use super::replay_folder::find_replays;
use crate::account::{AccountCommand, AccountHandle, AccountState, SignInProblem, Token};
use crate::app_status::AppStatus;
use crate::settings::Settings;

/// detection needs a moment after the start to say that a match runs already
const FIRST_LOOK_HOLD_OFF: Duration = Duration::from_secs(10);

/// the game writes a replay around the time the results show, so the folder is looked at a few times after a match
const LOOKS_AFTER_A_MATCH: [Duration; 4] = [
    Duration::from_secs(2),
    Duration::from_secs(5),
    Duration::from_secs(15),
    Duration::from_secs(60),
];
const LOOK_INTERVAL: Duration = Duration::from_secs(300);

/// the server's own limit
const MAX_REPLAY_BYTES: u64 = 2 * 1024 * 1024;

/// a file the game is still writing, or that something else holds open
const UNFINISHED_FILE: Backoff = Backoff::seconds(2, 300);
/// one that is still cut off by then never gets its end
const CUT_OFF_FOR_GOOD_MS: u64 = 3_600_000;

const BEING_READ: Backoff = Backoff::seconds(5, 60);
/// each try is read again and counts towards the day's uploads
const HELD_BACK: Backoff = Backoff::seconds(6 * 3_600, 24 * 3_600);
/// about two weeks, in which a new patch is long supported
const MAX_HOLDS: u32 = 14;

const FAILED_REQUEST: Backoff = Backoff::seconds(30, 1_800);
const ACCOUNT_FULL_WAIT: Duration = Duration::from_secs(1_800);
const CLOSED_WAIT: Duration = Duration::from_secs(3_600);
/// a few hours of tries; one that alone can't get through goes on far less often from then
const MAX_FAILED_TRIES: u32 = 10;
/// lets another replay go first after a pause, in case only the failed one can't get through
const BEHIND_THE_OTHERS: Duration = Duration::from_secs(5);

/// a wait that doubles each time, up to a longest one
struct Backoff {
    first: Duration,
    longest: Duration,
}

impl Backoff {
    const fn seconds(first: u64, longest: u64) -> Self {
        Self {
            first: Duration::from_secs(first),
            longest: Duration::from_secs(longest),
        }
    }

    fn after(&self, tries: u32) -> Duration {
        let factor = 2_u32.saturating_pow(tries);

        self.first.saturating_mul(factor).min(self.longest)
    }
}

pub struct UploadPorts<A> {
    pub api: Arc<A>,
    pub account: AccountHandle,
    pub app_status: watch::Receiver<AppStatus>,
    pub folder: PathBuf,
    /// where the list of replays is kept
    pub queue_path: PathBuf,
    pub settings: watch::Receiver<Settings>,
}

/// runs for as long as the app does
pub fn spawn<A: UploadApi>(ports: UploadPorts<A>) {
    let gate = Gate {
        account: ports.account.state(),
        app_status: ports.app_status.clone(),
        settings: ports.settings.clone(),
        opens_at: Instant::now() + FIRST_LOOK_HOLD_OFF,
    };
    let uploader = Uploader {
        queue: UploadQueue::open(ports.queue_path.clone()),
        ports,
        paused_until: Instant::now(),
        failed_requests: 0,
    };

    tokio::spawn(run(uploader, gate));
}

async fn run<A: UploadApi>(mut uploader: Uploader<A>, mut gate: Gate) {
    while let Some(token) = gate.wait_for_turn(&mut uploader.queue).await {
        // a match that starts drops the request under way: sent again later, the server knows the replay
        tokio::select! {
            biased;
            () = gate.wait_for_turn_end(&token) => {}
            () = uploader.work(&token) => {}
        }
    }
}

/// when the uploader may work, and for whom
struct Gate {
    account: watch::Receiver<AccountState>,
    app_status: watch::Receiver<AppStatus>,
    settings: watch::Receiver<Settings>,
    opens_at: Instant,
}

impl Gate {
    /// none once the app stops, or no longer hears whether a match runs
    async fn wait_for_turn(&mut self, queue: &mut UploadQueue) -> Option<Token> {
        loop {
            self.account.has_changed().ok()?;
            self.app_status.has_changed().ok()?;

            let token = self.follow_account(queue);
            let is_free = self.app_status.borrow_and_update().is_free_for_work();
            let is_open = self.opens_at <= Instant::now();

            if let (Some(token), true) = (token, is_free && is_open) {
                return Some(token);
            }

            let changed = tokio::select! {
                changed = self.account.changed() => changed,
                changed = self.app_status.changed() => changed,
                changed = self.settings.changed() => changed,
                () = sleep_until(self.opens_at), if !is_open => Ok(()),
            };
            changed.ok()?;
        }
    }

    /// what a player plays counts from the moment they are signed in with uploading on, also during a match
    fn follow_account(&mut self, queue: &mut UploadQueue) -> Option<Token> {
        // first, as a sign-out ends the list also while the settings can't be read
        let token = self.follow_sign_in(queue)?;
        let settings = self.settings.borrow_and_update();

        if settings.is_unread {
            return None;
        }
        if !settings.uploads_matches {
            queue.clear();
            return None;
        }

        begin(queue);

        Some(token)
    }

    fn follow_sign_in(&mut self, queue: &mut UploadQueue) -> Option<Token> {
        match &*self.account.borrow_and_update() {
            AccountState::SignedIn { token, .. } => Some(token.clone()),
            // the sign-in may be there again at the next start, and the list with it
            AccountState::Loading
            | AccountState::SignedOut {
                problem: Some(SignInProblem::Unreadable),
            } => None,
            // whoever signs in now may be someone else
            AccountState::SignedOut { .. }
            | AccountState::Starting
            | AccountState::WaitingForApproval { .. } => {
                queue.clear();

                None
            }
        }
    }

    async fn wait_for_turn_end(&mut self, token: &Token) {
        let is_other_account = |state: &AccountState| match state {
            AccountState::SignedIn { token: current, .. } => current != token,
            _ => true,
        };

        // an error means the app stops, which ends the turn too
        tokio::select! {
            _ = self.account.wait_for(is_other_account) => {}
            _ = self.app_status.wait_for(|status| !status.is_free_for_work()) => {}
            _ = self.settings.wait_for(|settings| !settings.uploads_matches) => {}
        }
    }
}

struct Uploader<A> {
    ports: UploadPorts<A>,
    queue: UploadQueue,
    /// after a failure that every other replay would meet too
    paused_until: Instant,
    failed_requests: u32,
}

impl<A: UploadApi> Uploader<A> {
    async fn work(&mut self, token: &Token) {
        let mut looks = LOOKS_AFTER_A_MATCH.iter();

        loop {
            self.look_into_folder().await;

            let wait = looks.next().copied().unwrap_or(LOOK_INTERVAL);
            self.work_until(Instant::now() + wait, token).await;
        }
    }

    async fn look_into_folder(&mut self) {
        // begun at the sign-in already, unless the list couldn't be read or the clock wasn't set then
        begin(&mut self.queue);

        let Some(since_ms) = self.queue.since_ms() else {
            return;
        };
        let folder = self.ports.folder.clone();

        match on_file_thread(move || find_replays(&folder, since_ms)).await {
            Ok(found) => self.queue.add(found),
            Err(error) => log::warn!("look for replays: {error}"),
        }
    }

    /// always lasts until then, so a replay that is due the whole time can't keep the folder from being looked at
    async fn work_until(&mut self, next_look_at: Instant, token: &Token) {
        while Instant::now() < next_look_at {
            sleep_until(self.paused_until.min(next_look_at)).await;

            match self.queue.next_due(Instant::now()) {
                Some(_) if Instant::now() < self.paused_until => {}
                Some(replay) => self.move_on(&replay, token).await,
                None => {
                    let due_at = self.queue.next_due_at().unwrap_or(next_look_at);
                    sleep_until(due_at.min(next_look_at)).await;
                }
            }
        }
    }

    async fn move_on(&mut self, replay: &QueuedReplay, token: &Token) {
        let answer = if let ReplayState::Sent { upload_id } = &replay.state {
            self.ports.api.read(token, upload_id).await
        } else {
            let Some(to_send) = self.open(replay).await else {
                return;
            };

            self.ports.api.send(token, to_send).await
        };

        match answer {
            Ok(answer) => self.take_answer(replay, answer),
            Err(failure) => self.take_failure(replay, &failure),
        }
    }

    /// none for one that isn't sent, now or ever
    async fn open(&mut self, replay: &QueuedReplay) -> Option<ReplayToSend> {
        if replay.size_bytes > MAX_REPLAY_BYTES {
            self.leave_out(replay, "it is too large");
            return None;
        }

        let path = self.ports.folder.join(&replay.file_name);
        let read = on_file_thread(move || std::fs::read(path)).await;

        match read {
            // the game wrote more since, so the next look finds it as a new one
            Ok(bytes) if bytes.len() as u64 != replay.size_bytes => self.queue.remove(replay),
            Ok(bytes) => return self.accept(replay, bytes),
            Err(error) if error.kind() == io::ErrorKind::NotFound => self.queue.remove(replay),
            Err(_) => self.open_again_later(replay),
        }

        None
    }

    fn accept(&mut self, replay: &QueuedReplay, bytes: Vec<u8>) -> Option<ReplayToSend> {
        match read_replay_kind(&bytes) {
            Ok(ReplayKind::CustomRoom) if !self.takes_custom_rooms() => {
                self.leave_out(replay, "it is from a custom room");
            }
            Ok(ReplayKind::Queue | ReplayKind::CustomRoom) => {
                return Some(ReplayToSend {
                    file_name: replay.file_name.clone(),
                    modified_ms: replay.modified_ms,
                    bytes,
                });
            }
            // a patch may have moved it, and an app update may read it again
            Ok(ReplayKind::Unknown) => self.hold_back(replay, "its queue can't be read"),
            Err(UnreadableReplay::NotAReplay) => self.leave_out(replay, "it is no replay"),
            Err(UnreadableReplay::CutOff) if is_cut_off_for_good(replay) => {
                self.leave_out(replay, "it was never finished");
            }
            Err(UnreadableReplay::CutOff) => self.open_again_later(replay),
        }

        None
    }

    fn takes_custom_rooms(&self) -> bool {
        self.ports.settings.borrow().uploads_custom_rooms
    }

    fn open_again_later(&mut self, replay: &QueuedReplay) {
        self.queue
            .put_off(replay, UNFINISHED_FILE.after(replay.delays));
    }

    fn hold_back(&mut self, replay: &QueuedReplay, reason: &str) {
        self.hold_back_for(replay, HELD_BACK.after(replay.holds), reason);
    }

    fn hold_back_for(&mut self, replay: &QueuedReplay, wait: Duration, reason: &str) {
        if replay.holds >= MAX_HOLDS {
            return self.leave_out(replay, reason);
        }

        log::info!("{} waits: {reason}", replay.file_name);
        self.queue.hold(replay, wait);
    }

    fn leave_out(&mut self, replay: &QueuedReplay, reason: &str) {
        log::info!("{} isn't uploaded: {reason}", replay.file_name);
        self.queue.set_state(replay, ReplayState::LeftOut);
    }

    fn take_answer(&mut self, replay: &QueuedReplay, answer: ReplayAnswer) {
        self.failed_requests = 0;

        match answer {
            ReplayAnswer::BeingRead { upload_id } => self.ask_later(replay, upload_id),
            ReplayAnswer::Done { match_id } => {
                log::info!("{} is match {match_id}", replay.file_name);
                self.queue.set_state(replay, ReplayState::Done { match_id });
            }
            ReplayAnswer::Refused { reason } => {
                log::info!("{} was refused: {reason}", replay.file_name);
                self.queue
                    .set_state(replay, ReplayState::Refused { reason });
            }
            ReplayAnswer::RefusedForNow => {
                self.hold_back(replay, "the server can't take it in yet");
            }
            ReplayAnswer::AccountIsFull => self.pause(ACCOUNT_FULL_WAIT),
        }
    }

    fn ask_later(&mut self, replay: &QueuedReplay, upload_id: String) {
        let sent = ReplayState::Sent { upload_id };
        if replay.state == sent {
            return self.queue.put_off(replay, BEING_READ.after(replay.delays));
        }

        self.queue.set_state(replay, sent);
        self.queue.put_off(replay, BEING_READ.first);
    }

    fn take_failure(&mut self, replay: &QueuedReplay, failure: &UploadFailure) {
        match failure {
            // the account task signs out if the token is really gone
            UploadFailure::SignedOut => {
                self.ports.account.send(AccountCommand::CheckSession);
                self.pause(FAILED_REQUEST.first);
            }
            UploadFailure::Closed => self.pause(CLOSED_WAIT),
            UploadFailure::Refused => {
                let reason = "request".to_string();
                self.queue
                    .set_state(replay, ReplayState::Refused { reason });
            }
            UploadFailure::NotFound => {
                let wait = FAILED_REQUEST.after(replay.holds);
                self.hold_back_for(replay, wait, "the server doesn't know it");
            }
            UploadFailure::Later { retry_after } => self.wait_out_failure(replay, *retry_after),
        }
    }

    fn wait_out_failure(&mut self, replay: &QueuedReplay, retry_after: Option<Duration>) {
        // with nothing else to send, the others' pauses would never let on that only this one fails
        if replay.failures >= MAX_FAILED_TRIES {
            return self.hold_back(replay, "it keeps failing");
        }

        let own_wait = FAILED_REQUEST.after(self.failed_requests);
        self.failed_requests += 1;
        // the server's own wait stays short through a long outage
        let wait = own_wait.max(retry_after.unwrap_or_default());
        self.pause(wait);

        let replay_wait = wait.max(FAILED_REQUEST.after(replay.failures));
        self.queue
            .put_off_failed(replay, replay_wait + BEHIND_THE_OTHERS);
    }

    fn pause(&mut self, wait: Duration) {
        self.paused_until = Instant::now() + wait;
    }
}

fn begin(queue: &mut UploadQueue) {
    if let Some(now_ms) = trusted_epoch_ms_now() {
        queue.begin(now_ms);
    }
}

/// the disk may be slow, and the other tasks shouldn't wait for it
async fn on_file_thread<T: Send + 'static>(
    work: impl FnOnce() -> io::Result<T> + Send + 'static,
) -> io::Result<T> {
    tokio::task::spawn_blocking(work)
        .await
        .unwrap_or_else(|error| Err(io::Error::other(error)))
}

fn is_cut_off_for_good(replay: &QueuedReplay) -> bool {
    epoch_ms_now().saturating_sub(replay.modified_ms) > CUT_OFF_FOR_GOOD_MS
}

#[cfg(test)]
mod tests {
    use std::collections::{HashMap, VecDeque};
    use std::sync::Mutex;
    use std::time::SystemTime;

    use tokio::sync::mpsc;
    use tokio::time::sleep;

    use super::super::replay_file::test_files::{custom_room, ranked, replay};
    use super::*;

    type Answer = Result<ReplayAnswer, UploadFailure>;

    /// gives each replay its answers in turn, and calls it done once they run out
    #[derive(Default)]
    struct FakeApi {
        answers: Mutex<HashMap<String, VecDeque<Answer>>>,
        calls: Mutex<Vec<String>>,
        takes: Duration,
    }

    impl FakeApi {
        fn answer(name: &str, answers: impl IntoIterator<Item = Answer>) -> Self {
            let answers = HashMap::from([(name.to_string(), answers.into_iter().collect())]);

            Self {
                answers: Mutex::new(answers),
                ..Self::default()
            }
        }

        async fn next(&self, action: &str, name: &str) -> Answer {
            self.calls.lock().unwrap().push(format!("{action} {name}"));
            sleep(self.takes).await;

            let mut answers = self.answers.lock().unwrap();
            let next = answers.get_mut(name).and_then(VecDeque::pop_front);

            next.unwrap_or_else(|| {
                Ok(ReplayAnswer::Done {
                    match_id: format!("match of {name}"),
                })
            })
        }
    }

    impl UploadApi for FakeApi {
        async fn send(&self, _token: &Token, replay: ReplayToSend) -> Answer {
            assert!(!replay.bytes.is_empty());

            self.next("send", &replay.file_name).await
        }

        /// an upload has its replay's name as its id
        async fn read(&self, _token: &Token, upload_id: &str) -> Answer {
            self.next("ask", upload_id).await
        }
    }

    fn being_read(name: &str) -> Answer {
        Ok(ReplayAnswer::BeingRead {
            upload_id: name.to_string(),
        })
    }

    const BUSY: Answer = Err(UploadFailure::Later {
        retry_after: Some(Duration::from_secs(5)),
    });

    fn signed_in() -> AccountState {
        AccountState::SignedIn {
            name: "Ada".to_string(),
            can_upload: true,
            token: Token::new("token".to_string()),
        }
    }

    struct Harness {
        api: Arc<FakeApi>,
        directory: tempfile::TempDir,
        account: watch::Sender<AccountState>,
        account_commands: mpsc::UnboundedReceiver<AccountCommand>,
        app_status: watch::Sender<AppStatus>,
        settings: watch::Sender<Settings>,
    }

    impl Harness {
        /// signed in, past the hold-off, with the game closed
        async fn start(api: FakeApi) -> Self {
            let app = Self::start_now(api);
            sleep(Duration::from_secs(11)).await;

            app
        }

        fn start_now(api: FakeApi) -> Self {
            Self::start_in(tempfile::tempdir().unwrap(), api)
        }

        fn start_in(directory: tempfile::TempDir, api: FakeApi) -> Self {
            let api = Arc::new(api);
            let (account, account_state) = watch::channel(signed_in());
            let (command_sender, account_commands) = mpsc::unbounded_channel();
            let (app_status, app_status_receiver) = watch::channel(AppStatus::default());
            let (settings, settings_receiver) = watch::channel(Settings::default());

            spawn(UploadPorts {
                api: Arc::clone(&api),
                account: AccountHandle::for_test(command_sender, account_state),
                app_status: app_status_receiver,
                folder: directory.path().to_path_buf(),
                queue_path: directory.path().join("uploads.json"),
                settings: settings_receiver,
            });

            Self {
                api,
                directory,
                account,
                account_commands,
                app_status,
                settings,
            }
        }

        fn write(&self, name: &str, bytes: &[u8]) {
            // the folder's clock is the real one, and the test's clock stands still beside it
            let later = SystemTime::now() + Duration::from_secs(60);

            self.write_at(name, bytes, later);
        }

        fn write_at(&self, name: &str, bytes: &[u8], modified: SystemTime) {
            let path = self.directory.path().join(name);
            std::fs::write(&path, bytes).unwrap();

            let file = std::fs::File::options().write(true).open(&path).unwrap();
            file.set_modified(modified).unwrap();
        }

        fn calls(&self) -> Vec<String> {
            self.api.calls.lock().unwrap().clone()
        }

        fn set_match_running(&self, is_running: bool) {
            self.app_status.send_modify(|status| {
                status.game = crate::app_status::GameStatus::Running { game_version: None };
                status.detection = crate::app_status::DetectionStatus::Ready;
                status.is_match_running = is_running;
            });
        }
    }

    #[cfg(unix)]
    fn set_readable(path: &std::path::Path, is_readable: bool) {
        use std::os::unix::fs::PermissionsExt;

        let mode = if is_readable { 0o600 } else { 0 };
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode)).unwrap();
    }

    async fn seconds(seconds: u64) {
        sleep(Duration::from_secs(seconds)).await;
    }

    #[tokio::test(start_paused = true)]
    async fn a_replay_is_sent_once_and_followed_to_its_match() {
        let name = "a.replay";
        let app = Harness::start(FakeApi::answer(name, [being_read(name), being_read(name)])).await;

        app.write(name, &ranked());
        seconds(3_600).await;

        assert_eq!(
            app.calls(),
            ["send a.replay", "ask a.replay", "ask a.replay"]
        );
    }

    #[tokio::test(start_paused = true)]
    async fn matches_count_from_the_sign_in_and_not_from_the_first_look() {
        let app = Harness::start_now(FakeApi::default());
        seconds(1).await;

        assert!(app.directory.path().join("uploads.json").exists());
        assert_eq!(app.calls(), [""; 0]);
    }

    #[tokio::test(start_paused = true)]
    async fn nothing_is_sent_while_a_match_runs() {
        let app = Harness::start(FakeApi::default()).await;
        app.set_match_running(true);

        app.write("a.replay", &ranked());
        seconds(3_600).await;
        assert_eq!(app.calls(), [""; 0]);

        app.set_match_running(false);
        seconds(1).await;
        assert_eq!(app.calls(), ["send a.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn a_match_that_starts_stops_the_request_and_it_goes_again_afterwards() {
        let api = FakeApi {
            takes: Duration::from_secs(10),
            ..FakeApi::default()
        };
        let app = Harness::start(api).await;
        app.write("a.replay", &ranked());
        app.set_match_running(false);
        seconds(8).await;
        assert_eq!(app.calls(), ["send a.replay"]);

        app.set_match_running(true);
        seconds(600).await;
        assert_eq!(app.calls(), ["send a.replay"]);

        app.set_match_running(false);
        seconds(600).await;
        assert_eq!(app.calls(), ["send a.replay", "send a.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn custom_rooms_stay_out_unless_the_player_wants_them_in() {
        let app = Harness::start(FakeApi::default()).await;

        app.write("before.replay", &custom_room());
        seconds(600).await;
        app.settings
            .send_modify(|settings| settings.uploads_custom_rooms = true);
        app.write("after.replay", &custom_room());
        seconds(600).await;

        assert_eq!(app.calls(), ["send after.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn matches_played_with_uploading_off_stay_out_for_good() {
        let app = Harness::start(FakeApi::default()).await;

        app.settings
            .send_modify(|settings| settings.uploads_matches = false);
        seconds(1).await;
        app.write_at("off.replay", &ranked(), SystemTime::now());
        seconds(3_600).await;
        assert_eq!(app.calls(), [""; 0]);
        assert!(!app.directory.path().join("uploads.json").exists());

        // files are timed by the real clock, which hardly moved since
        std::thread::sleep(Duration::from_millis(5));
        app.settings
            .send_modify(|settings| settings.uploads_matches = true);
        app.write("on.replay", &ranked());
        seconds(3_600).await;
        assert_eq!(app.calls(), ["send on.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn a_file_is_sent_once_the_game_finished_it() {
        let app = Harness::start(FakeApi::default()).await;
        let whole = ranked();

        app.write("a.replay", &whole[..20]);
        seconds(8).await;
        assert_eq!(app.calls(), [""; 0]);

        app.write("a.replay", &whole);
        seconds(600).await;
        assert_eq!(app.calls(), ["send a.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn an_outage_pauses_everything_for_longer_each_time() {
        let name = "a.replay";
        let app = Harness::start(FakeApi::answer(name, [BUSY, BUSY, BUSY])).await;
        app.write(name, &ranked());
        app.set_match_running(false);

        // tries after 0, 35 and 100 seconds
        seconds(80).await;
        assert_eq!(app.calls().len(), 2);
        seconds(30).await;
        assert_eq!(app.calls().len(), 3);

        seconds(3_600).await;
        assert_eq!(app.calls().len(), 4);
    }

    #[tokio::test(start_paused = true)]
    async fn a_replay_the_server_cannot_read_yet_goes_again_after_hours() {
        let name = "a.replay";
        let answers = [being_read(name), Ok(ReplayAnswer::RefusedForNow)];
        let app = Harness::start(FakeApi::answer(name, answers)).await;
        app.write(name, &ranked());

        seconds(5 * 3_600).await;
        assert_eq!(app.calls(), ["send a.replay", "ask a.replay"]);

        seconds(2 * 3_600).await;
        assert_eq!(app.calls().len(), 3);
    }

    #[tokio::test(start_paused = true)]
    async fn a_refused_replay_does_not_hold_up_the_others() {
        let refused = Ok(ReplayAnswer::Refused {
            reason: "never-ended".to_string(),
        });
        let app = Harness::start(FakeApi::answer("a.replay", [refused])).await;

        app.write("a.replay", &ranked());
        app.write("b.replay", &ranked());
        seconds(3_600).await;

        let mut calls = app.calls();
        calls.sort();
        assert_eq!(calls, ["send a.replay", "send b.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn a_refused_token_is_reported_and_signing_out_stops_everything() {
        let name = "a.replay";
        let mut app = Harness::start(FakeApi::answer(name, [Err(UploadFailure::SignedOut)])).await;
        app.write(name, &ranked());

        assert_eq!(
            app.account_commands.recv().await,
            Some(AccountCommand::CheckSession)
        );
        app.account
            .send_replace(AccountState::SignedOut { problem: None });
        seconds(3_600).await;

        assert_eq!(app.calls(), ["send a.replay"]);
        assert!(!app.directory.path().join("uploads.json").exists());
    }

    #[tokio::test(start_paused = true)]
    async fn a_list_survives_a_sign_in_or_settings_that_cannot_be_read() {
        let app = Harness::start(FakeApi::default()).await;
        let list = app.directory.path().join("uploads.json");

        let unreadable = Some(SignInProblem::Unreadable);
        for state in [
            AccountState::Loading,
            AccountState::SignedOut {
                problem: unreadable,
            },
        ] {
            app.account.send_replace(state);
            seconds(60).await;
            assert!(list.exists());
        }

        app.settings.send_modify(|settings| {
            settings.uploads_matches = false;
            settings.is_unread = true;
        });
        app.account.send_replace(signed_in());
        seconds(60).await;
        assert!(list.exists());
        assert_eq!(app.calls(), [""; 0]);
    }

    #[tokio::test(start_paused = true)]
    async fn signing_out_ends_the_list_also_while_the_settings_cannot_be_read() {
        let app = Harness::start(FakeApi::default()).await;
        app.settings.send_modify(|settings| {
            settings.uploads_matches = false;
            settings.is_unread = true;
        });

        app.account
            .send_replace(AccountState::SignedOut { problem: None });
        seconds(1).await;

        assert!(!app.directory.path().join("uploads.json").exists());
    }

    #[tokio::test(start_paused = true)]
    async fn one_failure_after_a_long_read_does_not_send_it_again() {
        let name = "a.replay";
        let mut answers = vec![being_read(name); 13];
        answers.push(BUSY);
        let app = Harness::start(FakeApi::answer(name, answers)).await;

        app.write(name, &ranked());
        seconds(3_600).await;

        let calls = app.calls();
        assert_eq!(calls.len(), 15);
        assert_eq!(
            calls.iter().filter(|call| *call == "send a.replay").count(),
            1
        );
    }

    #[tokio::test(start_paused = true)]
    async fn signing_in_anew_leaves_the_old_list_behind() {
        let app = Harness::start(FakeApi::default()).await;

        app.account.send_replace(AccountState::Starting);
        seconds(1).await;

        assert!(!app.directory.path().join("uploads.json").exists());
    }

    #[tokio::test(start_paused = true)]
    async fn a_list_that_opens_only_after_a_while_is_taken_up_again() {
        let directory = tempfile::tempdir().unwrap();
        let list = directory.path().join("uploads.json");
        std::fs::create_dir(&list).unwrap();
        let app = Harness::start_in(directory, FakeApi::default());
        app.write("a.replay", &ranked());
        seconds(600).await;
        assert_eq!(app.calls(), [""; 0]);

        std::fs::remove_dir(&list).unwrap();
        std::fs::write(&list, r#"{"sinceMs":1,"replays":[]}"#).unwrap();
        seconds(600).await;

        assert_eq!(app.calls(), ["send a.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn one_that_always_fails_is_given_up_in_the_end() {
        let app = Harness::start(FakeApi::answer("a.replay", vec![BUSY; 3_000])).await;

        app.write("a.replay", &ranked());
        seconds(60 * 24 * 3_600).await;

        let tries = app.calls().len();
        assert!(tries < 200, "{tries} tries");
        let list = std::fs::read_to_string(app.directory.path().join("uploads.json")).unwrap();
        assert!(list.contains(r#""state":"leftOut""#), "{list}");
    }

    #[tokio::test(start_paused = true)]
    async fn a_replay_that_keeps_failing_lets_the_others_through() {
        let app = Harness::start(FakeApi::answer("b.replay", vec![BUSY; 200])).await;

        app.write("a.replay", &ranked());
        app.write("b.replay", &ranked());
        app.set_match_running(false);
        seconds(600).await;

        assert!(app.calls().contains(&"send a.replay".to_string()));
    }

    #[tokio::test(start_paused = true)]
    async fn an_upload_the_server_does_not_know_is_sent_again() {
        let name = "a.replay";
        let answers = [being_read(name), Err(UploadFailure::NotFound)];
        let app = Harness::start(FakeApi::answer(name, answers)).await;

        app.write(name, &ranked());
        seconds(600).await;

        assert_eq!(
            app.calls(),
            ["send a.replay", "ask a.replay", "send a.replay"]
        );
    }

    #[tokio::test(start_paused = true)]
    async fn one_the_server_never_takes_is_given_up_after_two_weeks() {
        let answers = vec![Ok(ReplayAnswer::RefusedForNow); 100];
        let app = Harness::start(FakeApi::answer("a.replay", answers)).await;

        app.write("a.replay", &ranked());
        seconds(60 * 24 * 3_600).await;

        assert_eq!(app.calls().len(), 15);
    }

    #[tokio::test(start_paused = true)]
    async fn an_unknown_queue_is_held_back_and_not_left_out() {
        let app = Harness::start(FakeApi::default()).await;

        app.write("a.replay", &replay(4, 1, "PlaylistType_Ranked1v1"));
        seconds(600).await;

        assert_eq!(app.calls(), [""; 0]);
        let list = std::fs::read_to_string(app.directory.path().join("uploads.json")).unwrap();
        assert!(list.contains(r#""state":"waiting""#), "{list}");
        assert!(list.contains("heldUntilMs"), "{list}");
    }

    #[tokio::test(start_paused = true)]
    async fn a_file_cut_off_for_over_an_hour_is_left_out() {
        let directory = tempfile::tempdir().unwrap();
        let list = directory.path().join("uploads.json");
        std::fs::write(&list, r#"{"sinceMs":1,"replays":[]}"#).unwrap();
        let app = Harness::start_in(directory, FakeApi::default());

        let two_hours_ago = SystemTime::now() - Duration::from_secs(7_200);
        app.write_at("old.replay", &ranked()[..20], two_hours_ago);
        app.write("new.replay", &ranked()[..20]);
        seconds(7_200).await;

        let text = std::fs::read_to_string(list).unwrap();
        assert!(text.contains(r#""state":"leftOut""#), "{text}");
        assert!(text.contains(r#""state":"waiting""#), "{text}");
    }

    // only unix lets a test take the right to read away
    #[cfg(unix)]
    #[tokio::test(start_paused = true)]
    async fn a_file_that_opens_only_after_a_while_still_goes() {
        let app = Harness::start(FakeApi::default()).await;
        let path = app.directory.path().join("a.replay");
        app.write("a.replay", &ranked());
        set_readable(&path, false);

        seconds(7_200).await;
        assert_eq!(app.calls(), [""; 0]);

        set_readable(&path, true);
        seconds(600).await;
        assert_eq!(app.calls(), ["send a.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn one_over_the_size_limit_is_never_sent() {
        let app = Harness::start(FakeApi::default()).await;

        app.write("a.replay", &vec![0; 2 * 1024 * 1024 + 1]);
        seconds(600).await;

        assert_eq!(app.calls(), [""; 0]);
    }

    #[tokio::test(start_paused = true)]
    async fn a_full_account_a_closed_server_and_a_busy_one_each_get_their_time() {
        let waits = [
            (Ok(ReplayAnswer::AccountIsFull), 1_800),
            (Err(UploadFailure::Closed), 3_600),
            (
                Err(UploadFailure::Later {
                    retry_after: Some(Duration::from_secs(900)),
                }),
                900,
            ),
        ];

        for (answer, wait_seconds) in waits {
            let app = Harness::start(FakeApi::answer("a.replay", [answer.clone()])).await;
            app.write("a.replay", &ranked());
            app.set_match_running(false);
            seconds(wait_seconds - 10).await;
            assert_eq!(app.calls().len(), 1, "{answer:?}");

            seconds(60).await;
            assert_eq!(app.calls().len(), 2, "{answer:?}");
        }
    }

    #[tokio::test(start_paused = true)]
    async fn a_refusal_of_the_request_is_final() {
        let app = Harness::start(FakeApi::answer("a.replay", [Err(UploadFailure::Refused)])).await;

        app.write("a.replay", &ranked());
        seconds(24 * 3_600).await;

        assert_eq!(app.calls(), ["send a.replay"]);
    }

    #[tokio::test(start_paused = true)]
    async fn nothing_runs_once_nobody_says_whether_a_match_runs() {
        let mut app = Harness::start(FakeApi::default()).await;
        app.write("a.replay", &ranked());
        drop(std::mem::replace(
            &mut app.app_status,
            watch::Sender::new(AppStatus::default()),
        ));

        // hangs if the uploader spins
        seconds(3_600).await;

        assert_eq!(app.calls(), [""; 0]);
    }
}
