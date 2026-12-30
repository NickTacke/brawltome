//! the replays since sign-in and how far each has come, kept on disk so a restart goes on where it stopped

use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::time::Instant;

use super::replay_folder::FoundReplay;

/// finished ones are only kept so the folder's scan doesn't take them for new
const MAX_REPLAYS_KEPT: usize = 400;
const REPLAYS_LEFT_AFTER_CLEANUP: usize = 200;

/// the server reads this many of an account at most, times two
const MAX_BEING_READ: usize = 10;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ReplayState {
    Waiting,
    /// the server has it and is reading it
    Sent {
        upload_id: String,
    },
    Done {
        match_id: String,
    },
    Refused {
        reason: String,
    },
    /// never sent: a custom room without the setting for them, or a file the app can't read
    LeftOut,
}

impl ReplayState {
    fn is_finished(&self) -> bool {
        matches!(
            self,
            Self::Done { .. } | Self::Refused { .. } | Self::LeftOut
        )
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueuedReplay {
    pub file_name: String,
    pub modified_ms: u64,
    pub size_bytes: u64,
    #[serde(flatten)]
    pub state: ReplayState,
    /// how often its next step was put off
    #[serde(skip)]
    pub delays: u32,
    /// how often the server couldn't take it yet
    #[serde(skip)]
    pub refusals: u32,
    /// none is right away, as after a restart
    #[serde(skip)]
    pub due_at: Option<Instant>,
}

impl QueuedReplay {
    fn is_file(&self, found: &FoundReplay) -> bool {
        self.file_name == found.file_name
            && self.modified_ms == found.modified_ms
            && self.size_bytes == found.size_bytes
    }

    fn is_due(&self, now: Instant) -> bool {
        self.due_at.is_none_or(|due_at| due_at <= now)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct QueueFile {
    /// earlier replays are none of the app's business
    since_ms: u64,
    /// in the order they were found
    replays: Vec<QueuedReplay>,
}

pub struct UploadQueue {
    path: PathBuf,
    /// none while nobody is signed in
    file: Option<QueueFile>,
}

impl UploadQueue {
    pub fn open(path: PathBuf) -> Self {
        let file = read_file(&path);

        Self { path, file }
    }

    /// takes in what is played from now on, unless it already does since an earlier start
    pub fn begin(&mut self, now_ms: u64) {
        if self.file.is_some() {
            return;
        }

        self.file = Some(QueueFile {
            since_ms: now_ms,
            replays: Vec::new(),
        });
        self.save();
    }

    /// the next account starts with nothing of the last one
    pub fn clear(&mut self) {
        if self.file.take().is_none() {
            return;
        }

        if let Err(error) = std::fs::remove_file(&self.path) {
            log::warn!("remove the uploads list {}: {error}", self.path.display());
        }
    }

    pub fn since_ms(&self) -> Option<u64> {
        self.file.as_ref().map(|file| file.since_ms)
    }

    pub fn replays(&self) -> &[QueuedReplay] {
        self.file.as_ref().map_or(&[], |file| &file.replays)
    }

    /// a file that changed since it was found, as one still being written does, takes the place of its older self
    pub fn add(&mut self, found: Vec<FoundReplay>) {
        let Some(file) = &mut self.file else {
            return;
        };

        let is_known = |replay: &FoundReplay| file.replays.iter().any(|kept| kept.is_file(replay));
        let new: Vec<FoundReplay> = found
            .into_iter()
            .filter(|replay| !is_known(replay))
            .collect();
        if new.is_empty() {
            return;
        }

        for found in new {
            file.replays.retain(|kept| {
                kept.state != ReplayState::Waiting || kept.file_name != found.file_name
            });
            file.replays.push(QueuedReplay {
                file_name: found.file_name,
                modified_ms: found.modified_ms,
                size_bytes: found.size_bytes,
                state: ReplayState::Waiting,
                delays: 0,
                refusals: 0,
                due_at: None,
            });
        }

        file.forget_oldest();
        self.save();
    }

    /// what to do next: ask after a sent one first, then send the newest, as that is the match just played
    pub fn next_due(&self, now: Instant) -> Option<QueuedReplay> {
        let mut due = self.replays().iter().filter(|replay| replay.is_due(now));
        let is_sent = |replay: &&QueuedReplay| matches!(replay.state, ReplayState::Sent { .. });

        due.clone()
            .find(is_sent)
            .or_else(|| {
                let can_send = self.being_read() < MAX_BEING_READ;
                due.rfind(|replay| can_send && replay.state == ReplayState::Waiting)
            })
            .cloned()
    }

    /// when the next one is due, for a queue in which none is now
    pub fn next_due_at(&self) -> Option<Instant> {
        self.replays()
            .iter()
            .filter(|replay| !replay.state.is_finished())
            .filter_map(|replay| replay.due_at)
            .min()
    }

    pub fn set_state(&mut self, replay: &QueuedReplay, state: ReplayState) {
        self.change(replay, |kept| {
            kept.state = state;
            kept.delays = 0;
            kept.due_at = None;
        });
        self.save();
    }

    pub fn put_off(&mut self, replay: &QueuedReplay, wait: Duration) {
        self.change(replay, |kept| {
            kept.delays += 1;
            kept.due_at = Some(Instant::now() + wait);
        });
    }

    pub fn send_again_after(&mut self, replay: &QueuedReplay, wait: Duration) {
        self.change(replay, |kept| {
            kept.state = ReplayState::Waiting;
            kept.delays = 0;
            kept.refusals += 1;
            kept.due_at = Some(Instant::now() + wait);
        });
        self.save();
    }

    /// its file is gone
    pub fn remove(&mut self, replay: &QueuedReplay) {
        if let Some(file) = &mut self.file {
            file.replays.retain(|kept| !is_same(kept, replay));
        }

        self.save();
    }

    fn change(&mut self, replay: &QueuedReplay, change: impl FnOnce(&mut QueuedReplay)) {
        let kept = self
            .file
            .iter_mut()
            .flat_map(|file| &mut file.replays)
            .find(|kept| is_same(kept, replay));

        if let Some(kept) = kept {
            change(kept);
        }
    }

    fn being_read(&self) -> usize {
        self.replays()
            .iter()
            .filter(|replay| matches!(replay.state, ReplayState::Sent { .. }))
            .count()
    }

    /// a list that can't be saved only costs a second upload after a restart, which the server recognises
    fn save(&self) {
        let Some(file) = &self.file else {
            return;
        };

        if let Err(error) = write_file(&self.path, file) {
            log::warn!("save the uploads list {}: {error}", self.path.display());
        }
    }
}

impl QueueFile {
    /// moves the start past the oldest finished ones, so the scan doesn't find those again
    fn forget_oldest(&mut self) {
        if self.replays.len() <= MAX_REPLAYS_KEPT {
            return;
        }

        self.replays.sort_by_key(|replay| replay.modified_ms);
        let spare = self.replays.len() - REPLAYS_LEFT_AFTER_CLEANUP;
        let forgotten = self
            .replays
            .iter()
            .take(spare)
            .take_while(|replay| replay.state.is_finished())
            .count();

        if let Some(newest) = self.replays.drain(..forgotten).next_back() {
            self.since_ms = newest.modified_ms + 1;
        }
    }
}

fn is_same(kept: &QueuedReplay, other: &QueuedReplay) -> bool {
    kept.file_name == other.file_name && kept.modified_ms == other.modified_ms
}

/// none without a list, and for one this version can't read
fn read_file(path: &Path) -> Option<QueueFile> {
    let text = std::fs::read_to_string(path).ok()?;

    serde_json::from_str(&text)
        .inspect_err(|error| log::warn!("read the uploads list {}: {error}", path.display()))
        .ok()
}

/// a temp file renamed over the old one, so a crash can't leave half a file
fn write_file(path: &Path, file: &QueueFile) -> Result<(), String> {
    let text = serde_json::to_string(file).map_err(|error| error.to_string())?;
    let temp_path = path.with_extension("tmp");

    if let Some(directory) = path.parent() {
        std::fs::create_dir_all(directory).map_err(|error| error.to_string())?;
    }
    std::fs::write(&temp_path, text).map_err(|error| error.to_string())?;

    std::fs::rename(&temp_path, path).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found(number: u64) -> FoundReplay {
        FoundReplay {
            file_name: format!("[11.02] Mammoth ({number}).replay"),
            modified_ms: 1_000 + number,
            size_bytes: 100,
        }
    }

    fn done() -> ReplayState {
        ReplayState::Done {
            match_id: "match".to_string(),
        }
    }

    fn sent() -> ReplayState {
        ReplayState::Sent {
            upload_id: "upload".to_string(),
        }
    }

    struct Folder(tempfile::TempDir);

    impl Folder {
        fn new() -> Self {
            Self(tempfile::tempdir().unwrap())
        }

        fn queue(&self) -> UploadQueue {
            UploadQueue::open(self.0.path().join("app").join("uploads.json"))
        }

        fn queue_of(&self, numbers: impl IntoIterator<Item = u64>) -> UploadQueue {
            let mut queue = self.queue();
            queue.begin(1_000);
            queue.add(numbers.into_iter().map(found).collect());

            queue
        }
    }

    fn numbers(queue: &UploadQueue) -> Vec<u64> {
        let since = |replay: &QueuedReplay| replay.modified_ms - 1_000;

        queue.replays().iter().map(since).collect()
    }

    #[test]
    fn a_restart_goes_on_where_it_stopped() {
        let folder = Folder::new();
        let mut queue = folder.queue_of([1, 2]);
        let first = queue.replays()[0].clone();
        queue.set_state(&first, sent());

        let mut reopened = folder.queue();
        reopened.begin(9_000);

        assert_eq!(reopened.since_ms(), Some(1_000));
        assert_eq!(reopened.replays(), queue.replays());
        assert_eq!(reopened.replays()[0].state, sent());
    }

    #[test]
    fn signing_out_leaves_nothing_for_the_next_account() {
        let folder = Folder::new();
        let mut queue = folder.queue_of([1, 2]);

        queue.clear();
        assert_eq!(queue.next_due(Instant::now()), None);

        let mut reopened = folder.queue();
        assert_eq!(reopened.since_ms(), None);
        reopened.begin(9_000);
        assert_eq!(reopened.since_ms(), Some(9_000));
        assert_eq!(reopened.replays(), []);
    }

    #[test]
    fn a_list_this_version_cannot_read_starts_over() {
        let folder = Folder::new();
        folder.queue_of([1]);
        let path = folder.0.path().join("app").join("uploads.json");
        std::fs::write(&path, r#"{"sinceMs":1,"replays":[{"state":"later"}]}"#).unwrap();

        assert_eq!(folder.queue().since_ms(), None);
    }

    #[test]
    fn a_replay_is_taken_in_once() {
        let mut queue = Folder::new().queue_of([1, 2]);
        let first = queue.replays()[0].clone();
        queue.set_state(&first, done());

        queue.add(vec![found(1), found(2), found(3)]);

        assert_eq!(numbers(&queue), [1, 2, 3]);
        assert_eq!(queue.replays()[0].state, done());
    }

    #[test]
    fn a_file_that_grew_replaces_its_waiting_self() {
        let mut queue = Folder::new().queue_of([1]);
        let grown = FoundReplay {
            size_bytes: 200,
            modified_ms: 1_005,
            ..found(1)
        };

        queue.add(vec![grown]);

        assert_eq!(numbers(&queue), [5]);
        assert_eq!(queue.replays()[0].size_bytes, 200);
    }

    #[tokio::test(start_paused = true)]
    async fn sent_ones_come_first_and_then_the_newest() {
        let mut queue = Folder::new().queue_of([1, 2, 3]);
        let first = queue.replays()[0].clone();
        queue.set_state(&first, sent());
        let next = |queue: &UploadQueue| {
            let due = queue.next_due(Instant::now());
            due.map(|replay| replay.modified_ms - 1_000)
        };

        assert_eq!(next(&queue), Some(1));

        queue.put_off(&first, Duration::from_secs(5));
        assert_eq!(next(&queue), Some(3));
        assert_eq!(
            queue.next_due_at(),
            Some(Instant::now() + Duration::from_secs(5))
        );

        tokio::time::sleep(Duration::from_secs(5)).await;
        assert_eq!(next(&queue), Some(1));
    }

    #[test]
    fn no_more_are_sent_while_ten_are_being_read() {
        let mut queue = Folder::new().queue_of(1..=11);
        let first_ten: Vec<QueuedReplay> = queue.replays()[..10].into();
        for replay in &first_ten {
            queue.set_state(replay, sent());
            queue.put_off(replay, Duration::from_secs(5));
        }

        assert_eq!(queue.next_due(Instant::now()), None);
    }

    #[test]
    fn old_finished_ones_are_forgotten_without_being_found_again() {
        let folder = Folder::new();
        let mut queue = folder.queue_of(1..=400);
        let oldest: Vec<QueuedReplay> = queue.replays()[..150].into();
        for replay in &oldest {
            queue.set_state(replay, done());
        }

        queue.add(vec![found(401)]);

        assert_eq!(numbers(&queue), (151..=401).collect::<Vec<u64>>());
        assert_eq!(queue.since_ms(), Some(1_151));
    }
}
