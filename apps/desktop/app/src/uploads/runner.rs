//! scans the folder and sends what it finds, one replay at a time, whenever a signed-in player wants it and no match runs

use std::io;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tokio::sync::watch;
use tokio::time::{sleep_until, Instant};

use super::client::{ReplayAnswer, ReplayToSend, UploadApi, UploadFailure};
use super::queue::{QueuedReplay, ReplayState, UploadQueue};
use super::replay_file::{read_replay_kind, ReplayKind, UnreadableReplay};
use super::replay_folder::find_replays;
use crate::account::{AccountCommand, AccountHandle, AccountState, Token};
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
const MAX_READ_TRIES: u32 = 10;

const BEING_READ: Backoff = Backoff::seconds(5, 60);
/// each try is read again and counts towards the day's uploads
const REFUSED_FOR_NOW: Backoff = Backoff::seconds(6 * 3_600, 24 * 3_600);

const FAILED_REQUEST: Backoff = Backoff::seconds(30, 1_800);
const ACCOUNT_FULL_WAIT: Duration = Duration::from_secs(1_800);
const CLOSED_WAIT: Duration = Duration::from_secs(3_600);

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
    /// none once the app stops
    async fn wait_for_turn(&mut self, queue: &mut UploadQueue) -> Option<Token> {
        loop {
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
        if !self.settings.borrow_and_update().uploads_matches {
            queue.clear();
            return None;
        }

        match &*self.account.borrow_and_update() {
            AccountState::SignedIn { token, .. } => {
                queue.begin(epoch_ms_now());

                Some(token.clone())
            }
            AccountState::SignedOut { .. } => {
                queue.clear();

                None
            }
            AccountState::Starting | AccountState::WaitingForApproval { .. } => None,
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
            Err(_) => self.read_again_later(replay),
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
            Ok(ReplayKind::Unknown) => self.leave_out(replay, "its queue can't be read"),
            Err(UnreadableReplay::NotAReplay) => self.leave_out(replay, "it is no replay"),
            Err(UnreadableReplay::CutOff) => self.read_again_later(replay),
        }

        None
    }

    fn takes_custom_rooms(&self) -> bool {
        self.ports.settings.borrow().uploads_custom_rooms
    }

    fn read_again_later(&mut self, replay: &QueuedReplay) {
        if replay.delays >= MAX_READ_TRIES {
            return self.leave_out(replay, "it was never finished");
        }

        self.queue
            .put_off(replay, UNFINISHED_FILE.after(replay.delays));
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
                let wait = REFUSED_FOR_NOW.after(replay.refusals);
                log::info!("{} can't be read yet", replay.file_name);
                self.queue.send_again_after(replay, wait);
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
            UploadFailure::Later { retry_after } => {
                let own_wait = FAILED_REQUEST.after(self.failed_requests);
                self.failed_requests += 1;
                // the server's own wait stays short through a long outage
                self.pause(own_wait.max(retry_after.unwrap_or_default()));
            }
        }
    }

    fn pause(&mut self, wait: Duration) {
        self.paused_until = Instant::now() + wait;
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

fn epoch_ms_now() -> u64 {
    let since_epoch = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();

    u64::try_from(since_epoch.as_millis()).unwrap_or(u64::MAX)
}

#[cfg(test)]
mod tests {
    use std::collections::{HashMap, VecDeque};
    use std::sync::Mutex;

    use tokio::sync::mpsc;
    use tokio::time::sleep;

    use super::super::replay_file::test_files::{custom_room, ranked};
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
            let api = Arc::new(api);
            let directory = tempfile::tempdir().unwrap();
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
            let path = self.directory.path().join(name);
            std::fs::write(&path, bytes).unwrap();

            // the folder's clock is the real one, and the test's clock stands still beside it
            let later = SystemTime::now() + Duration::from_secs(60);
            let file = std::fs::File::options().write(true).open(&path).unwrap();
            file.set_modified(later).unwrap();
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
        app.write("off.replay", &ranked());
        seconds(3_600).await;
        assert_eq!(app.calls(), [""; 0]);
        assert!(!app.directory.path().join("uploads.json").exists());

        app.settings
            .send_modify(|settings| settings.uploads_matches = true);
        seconds(1).await;
        assert!(app.directory.path().join("uploads.json").exists());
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

        // tries after 0, 30 and 90 seconds
        seconds(80).await;
        assert_eq!(app.calls().len(), 2);
        seconds(20).await;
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
}
