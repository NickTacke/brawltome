//! decides what the overlay shows for each event, answer and timer; it runs nothing itself

use brawltome_detection::{Event, MatchResult, MatchSnapshot, UnsupportedReason};

use crate::api_failure::ApiFailure;
use crate::app_status::{
    patch_of, unsupported_message, AppStatus, DetectionStatus, GameStatus, OwnStanding,
    RecentMatch, ServiceStatus, UpdateStatus,
};
use crate::lobby_client::{LobbyAnswer, LobbyPlayer, LobbyRequest};
use crate::match_usage::{usage_between, MatchUsage, ProcessTreeSample};
use crate::overlay_view::{
    answered_view, failed_view, failure_reason, loading_view, remark_valhallans, Card, CardData,
    Failure, FailureReason, LobbyOpponents, OverlayView, PlayerHead, StatusView, TeamData,
};
use crate::post_match::post_match_card;
use crate::valhallans::Valhallans;

pub const CARDS_VISIBLE_MS: u64 = 12_000;
pub const POST_MATCH_VISIBLE_MS: u64 = 10_000;
/// the game can sit on its splash screens for a while before the app can read it
pub const CONNECTING_VISIBLE_MS: u64 = 30_000;
pub const READY_VISIBLE_MS: u64 = 5_000;
pub const UNSUPPORTED_VISIBLE_MS: u64 = 10_000;
pub const SIGNED_OUT_VISIBLE_MS: u64 = 10_000;
/// seen live, a lobby refresh lands 1 to 1.8 s after the first answer; the app asks only once more
pub const REFRESH_REASK_DELAY_MS: u64 = 1_500;
pub const RETRY_DELAYS_MS: [u64; 3] = [1_000, 2_000, 4_000];
pub const MAX_RECENT_MATCHES: usize = 5;
/// the boards behind the list are read every few minutes, but a Valhallan spot rarely changes hands
pub const VALHALLANS_KEPT_MS: u64 = 60 * 60 * 1_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Timer {
    HideCards,
    LookUp,
}

/// the two moments the app reads what it has used: a match's loading screen and the match's end
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UsagePoint {
    MatchStart,
    MatchEnd,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Input {
    Detection(Event),
    LookupFinished {
        lobby_id: u64,
        result: Result<LobbyAnswer, ApiFailure>,
    },
    /// none when the list couldn't be read
    ValhallansRead(Option<Valhallans>),
    TimerFired {
        lobby_id: u64,
        timer: Timer,
    },
    RetryClicked,
    ProfileClicked {
        brawlhalla_id: u32,
    },
    OverlayPaused(bool),
    /// whether nobody is signed in to BrawlTome
    SignedOut(bool),
    UpdateStatusChanged(UpdateStatus),
    /// none when windows wouldn't give a reading; it comes back either way, so a match can't wait on it
    UsageSampled {
        point: UsagePoint,
        sample: Option<ProcessTreeSample>,
        logical_cores: u32,
    },
}

#[derive(Debug, Clone, PartialEq)]
pub enum Effect {
    /// abort every lookup and timer started for an earlier lobby
    DropLobbyWork,
    LookUp {
        lobby_id: u64,
        request: LobbyRequest,
    },
    ReadValhallans,
    StartTimer {
        lobby_id: u64,
        timer: Timer,
        after_ms: u64,
    },
    ShowCards(OverlayView),
    HideCards,
    OpenLinks(Vec<String>),
    /// boxed, so every other effect stays small
    StatusChanged(Box<AppStatus>),
    /// read the app's processes now and hand the reading back before anything else
    SampleUsage(UsagePoint),
    ReportMatchUsage(MatchUsage),
}

#[derive(Debug, Default)]
pub struct Session {
    status: AppStatus,
    phase: Phase,
    last_lobby_id: u64,
    /// the opponents of the match whose result is still to come; none when its cards weren't shown
    awaiting_result: Option<AwaitedResult>,
    /// the match under way is a ranked 1v1 whose result moves the player's own elo
    is_own_result_due: bool,
    /// a match the app doesn't follow: spectated, local, unreadable, or already running at the app's start
    is_skipped_match_running: bool,
    /// what the match under way has used so far; none outside a match
    match_meter: Option<MatchMeter>,
    /// the player was signed out during a match and hasn't been told
    is_sign_in_card_due: bool,
    valhallans: Valhallans,
    /// none before the first read and after a failed one, so the next chance reads again
    valhallans_read_at_ms: Option<u64>,
}

#[derive(Debug)]
struct AwaitedResult {
    opponents: Vec<PlayerHead>,
    snapshot: MatchSnapshot,
}

#[derive(Debug, Default)]
struct MatchMeter {
    /// none until the runner hands the reading back, and for good where it can't read one
    start: Option<ProcessTreeSample>,
    request_count: u32,
}

#[derive(Debug, Default)]
enum Phase {
    #[default]
    Menus,
    /// from the preview until the cards hide
    Loading(Box<Lobby>),
    InMatch,
    /// a card shown on its own for a while: the post-match card, or the app's status when the game starts
    Notice {
        lobby_id: u64,
        view: OverlayView,
        is_status: bool,
    },
}

/// a lobby whose cards are up, and where its lookup stands
#[derive(Debug)]
struct Lobby {
    lobby_id: u64,
    opponents: LobbyOpponents,
    hides_at_ms: u64,
    lookup: LookupState,
    retry_count: usize,
    has_reasked_for_refresh: bool,
    answer: Option<LobbyAnswer>,
    view: OverlayView,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum LookupState {
    Idle,
    Asking,
    WaitingUntil { due_at_ms: u64 },
}

impl Session {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn handle(&mut self, input: Input, now_ms: u64) -> Vec<Effect> {
        let status_before = self.status.clone();

        let mut effects = match input {
            Input::Detection(event) => self.on_detection(event, now_ms),
            Input::LookupFinished { lobby_id, result } => {
                self.on_lookup_finished(lobby_id, result, now_ms)
            }
            Input::ValhallansRead(valhallans) => self.on_valhallans_read(valhallans),
            Input::TimerFired { lobby_id, timer } => self.on_timer_fired(lobby_id, timer, now_ms),
            Input::RetryClicked => self.on_retry_clicked(),
            Input::ProfileClicked { brawlhalla_id } => self.on_profile_clicked(brawlhalla_id),
            Input::OverlayPaused(is_paused) => {
                self.status.is_overlay_paused = is_paused;
                self.close_cards_if_off()
            }
            Input::SignedOut(is_signed_out) => self.on_signed_out(is_signed_out),
            Input::UpdateStatusChanged(update) => {
                self.status.update = update;
                Vec::new()
            }
            Input::UsageSampled {
                point,
                sample,
                logical_cores,
            } => self.on_usage_sampled(point, sample, logical_cores),
        };
        self.count_requests(&effects);

        self.status.is_match_running =
            matches!(self.phase, Phase::InMatch) || self.is_skipped_match_running;
        self.status.is_match_loading = matches!(self.phase, Phase::Loading(_));
        if self.status != status_before {
            effects.push(Effect::StatusChanged(Box::new(self.status.clone())));
        }

        effects
    }

    pub fn status(&self) -> &AppStatus {
        &self.status
    }

    pub fn overlay_view(&self) -> Option<&OverlayView> {
        match &self.phase {
            Phase::Loading(lobby) => Some(&lobby.view),
            Phase::Notice { view, .. } => Some(view),
            _ => None,
        }
    }

    fn on_detection(&mut self, event: Event, now_ms: u64) -> Vec<Effect> {
        self.is_skipped_match_running = matches!(event, Event::MatchSkipped { .. });

        match event {
            Event::GameFound { .. } => {
                self.report_game(None, DetectionStatus::Starting);
                self.show_status(StatusView::Connecting, CONNECTING_VISIBLE_MS)
            }
            Event::Ready { game_version, .. } => {
                let patch = patch_of(&game_version).to_string();
                self.report_game(Some(game_version), DetectionStatus::Ready);
                self.show_status(StatusView::Ready { patch }, READY_VISIBLE_MS)
            }
            Event::Unsupported {
                game_version,
                reason: UnsupportedReason::AnchorNotFound,
            } => {
                self.report_game(game_version, DetectionStatus::AccountNotFound);
                self.show_status(StatusView::AccountNotFound, UNSUPPORTED_VISIBLE_MS)
            }
            Event::Unsupported { game_version, .. } => {
                let message = unsupported_message(game_version.as_deref());
                let status = StatusView::Unsupported {
                    patch: game_version
                        .as_deref()
                        .map(|version| patch_of(version).to_string()),
                };
                self.report_game(game_version, DetectionStatus::Unsupported { message });
                self.show_status(status, UNSUPPORTED_VISIBLE_MS)
            }
            Event::MatchStarted(snapshot) => self.start_match(&snapshot, now_ms),
            Event::Queueing => {
                self.abandon_match();

                let mut effects = self.change_phase(Phase::Menus);
                effects.extend(self.read_valhallans(now_ms));
                if self.is_sign_in_card_due {
                    effects.extend(self.ask_to_sign_in());
                }

                effects
            }
            Event::MatchEnded => self.end_match(),
            Event::MatchSkipped { .. } => {
                self.abandon_match();
                self.leave_match()
            }
            Event::MatchResult(result) => self.on_results_screen(&result, now_ms),
            Event::GameClosed => {
                self.status.game = GameStatus::NotRunning;
                self.status.detection = DetectionStatus::Waiting;
                self.abandon_match();
                self.leave_match()
            }
        }
    }

    /// asked for when a queue starts, never while a match loads or runs. detection can't say that one runs already
    /// when the app starts, so being ready is no moment to ask
    fn read_valhallans(&mut self, now_ms: u64) -> Option<Effect> {
        let is_kept = self
            .valhallans_read_at_ms
            .is_some_and(|read_at_ms| now_ms.saturating_sub(read_at_ms) < VALHALLANS_KEPT_MS);
        if is_kept || self.status.is_signed_out {
            return None;
        }

        self.valhallans_read_at_ms = Some(now_ms);

        Some(Effect::ReadValhallans)
    }

    /// a failed read keeps the list there was
    fn on_valhallans_read(&mut self, valhallans: Option<Valhallans>) -> Vec<Effect> {
        let Some(valhallans) = valhallans else {
            self.valhallans_read_at_ms = None;
            return Vec::new();
        };

        self.valhallans = valhallans;
        if let Some(you) = &mut self.status.you {
            you.is_valhallan = self.valhallans.one_vs_one.contains(&you.brawlhalla_id);
        }

        self.remark_loading_lobby()
    }

    /// a queue can be shorter than the read, and then the cards are already up
    fn remark_loading_lobby(&mut self) -> Vec<Effect> {
        let Phase::Loading(lobby) = &mut self.phase else {
            return Vec::new();
        };

        let view_before = lobby.view.clone();
        lobby.opponents.mark_valhallans(&self.valhallans);
        remark_valhallans(&mut lobby.view, &lobby.opponents);
        if lobby.view == view_before {
            return Vec::new();
        }

        self.show_lobby_view()
    }

    fn report_game(&mut self, game_version: Option<String>, detection: DetectionStatus) {
        self.status.game = GameStatus::Running { game_version };
        self.status.detection = detection;
    }

    /// only over the menus or an earlier status, so it never covers a lobby's cards or a result
    fn show_status(&mut self, status: StatusView, visible_ms: u64) -> Vec<Effect> {
        let is_free = match self.phase {
            Phase::Menus => true,
            Phase::Notice { is_status, .. } => is_status,
            Phase::Loading(_) | Phase::InMatch => false,
        };
        // a match the app doesn't follow leaves it in the menus
        if !is_free || self.is_skipped_match_running || self.status.is_overlay_paused {
            return Vec::new();
        }

        // nothing else about the overlay matters until then
        if self.status.is_signed_out {
            self.is_sign_in_card_due = false;
            let status = StatusView::SignedOut;
            return self.show_notice(Card::Status { status }, SIGNED_OUT_VISIBLE_MS, true);
        }

        self.show_notice(Card::Status { status }, visible_ms, true)
    }

    /// the usage is read before the app does anything for the match, so all of that counts
    fn start_match(&mut self, snapshot: &MatchSnapshot, now_ms: u64) -> Vec<Effect> {
        let usage_start = self.start_measuring();
        let effects = self.on_match_started(snapshot, now_ms);

        usage_start.into_iter().chain(effects).collect()
    }

    fn end_match(&mut self) -> Vec<Effect> {
        let mut effects = self.leave_match();
        effects.extend(self.finish_measuring());

        effects
    }

    /// a match whose end went unseen ends at its results screen
    fn on_results_screen(&mut self, result: &MatchResult, now_ms: u64) -> Vec<Effect> {
        let usage_end = self.finish_measuring();
        let effects = self.on_match_result(result, now_ms);

        usage_end.into_iter().chain(effects).collect()
    }

    /// a match left before its end, by a queue, a skip or the game closing, records nothing
    fn abandon_match(&mut self) {
        self.forget_awaited_result();
        self.match_meter = None;
    }

    fn on_match_started(&mut self, snapshot: &MatchSnapshot, now_ms: u64) -> Vec<Effect> {
        self.note_own_standing(snapshot);

        let was_loading = matches!(self.phase, Phase::Loading(_));
        let opponents = LobbyOpponents::read(snapshot, &self.valhallans)
            .filter(|_| self.status.is_overlay_on());

        let Some(opponents) = opponents else {
            // the earlier preview never became a match, and this one isn't shown
            if was_loading {
                self.forget_newest_match();
            }
            self.awaiting_result = None;
            // nothing to show, but the game is in a match from here on
            return self.change_phase(Phase::InMatch);
        };

        self.remember_match(&opponents, was_loading, now_ms);
        self.awaiting_result = Some(AwaitedResult {
            opponents: opponents.heads(),
            snapshot: snapshot.clone(),
        });
        self.show_lobby(opponents, now_ms)
    }

    fn show_lobby(&mut self, opponents: LobbyOpponents, now_ms: u64) -> Vec<Effect> {
        self.last_lobby_id += 1;
        let lobby_id = self.last_lobby_id;
        let is_update_required =
            matches!(self.status.service, ServiceStatus::UpdateRequired { .. });

        let view = if is_update_required {
            failed_view(lobby_id, &opponents, update_required_failure())
        } else {
            loading_view(lobby_id, &opponents)
        };
        let mut lobby = Lobby {
            lobby_id,
            opponents,
            hides_at_ms: now_ms + CARDS_VISIBLE_MS,
            lookup: LookupState::Idle,
            retry_count: 0,
            has_reasked_for_refresh: false,
            answer: None,
            view,
        };
        let lookup = (!is_update_required).then(|| lobby.ask());
        // the previous lobby's work is dropped below, so it can be replaced here
        self.phase = Phase::Loading(Box::new(lobby));

        let mut effects = vec![Effect::DropLobbyWork];
        effects.extend(self.show_lobby_view());
        effects.extend(lookup);
        effects.push(Effect::StartTimer {
            lobby_id,
            timer: Timer::HideCards,
            after_ms: CARDS_VISIBLE_MS,
        });

        effects
    }

    fn on_lookup_finished(
        &mut self,
        lobby_id: u64,
        result: Result<LobbyAnswer, ApiFailure>,
        now_ms: u64,
    ) -> Vec<Effect> {
        let Some(lobby) = self.loading_lobby(lobby_id) else {
            return Vec::new();
        };
        if lobby.lookup != LookupState::Asking {
            return Vec::new();
        }

        lobby.lookup = LookupState::Idle;
        self.note_service(&result);

        match result {
            Ok(answer) => self.on_answer(answer, now_ms),
            Err(failure) => self.on_failure(&failure, now_ms),
        }
    }

    fn on_answer(&mut self, answer: LobbyAnswer, now_ms: u64) -> Vec<Effect> {
        let Phase::Loading(lobby) = &mut self.phase else {
            return Vec::new();
        };

        let is_refresh_pending = answer.is_any_player_refreshing()
            && !lobby.has_reasked_for_refresh
            && lobby.fires_before_hide(now_ms, REFRESH_REASK_DELAY_MS);
        let Some(view) = answered_view(
            lobby.lobby_id,
            &lobby.opponents,
            &answer,
            is_refresh_pending,
        ) else {
            return self.on_failure(&ApiFailure::InvalidAnswer, now_ms);
        };

        lobby.view = view;
        lobby.answer = Some(answer);
        lobby.has_reasked_for_refresh |= is_refresh_pending;
        let reask = is_refresh_pending.then(|| lobby.wait_then_ask(now_ms, REFRESH_REASK_DELAY_MS));

        let mut effects = self.show_lobby_view();
        effects.extend(reask);

        effects
    }

    fn on_failure(&mut self, failure: &ApiFailure, now_ms: u64) -> Vec<Effect> {
        let Phase::Loading(lobby) = &mut self.phase else {
            return Vec::new();
        };

        if let Some(answer) = &lobby.answer {
            // only the refresh failed: the first answer is still worth showing
            if let Some(view) = answered_view(lobby.lobby_id, &lobby.opponents, answer, false) {
                lobby.view = view;
            }
            return self.show_lobby_view();
        }

        let retry_after_ms = retry_delay_ms(failure, lobby.retry_count)
            .filter(|after_ms| lobby.fires_before_hide(now_ms, *after_ms));
        let card_failure = Failure {
            reason: failure_reason(failure),
            retry_in_seconds: retry_after_ms.map(whole_seconds_rounded_up),
            can_retry: can_pass(failure),
        };
        lobby.view = failed_view(lobby.lobby_id, &lobby.opponents, card_failure);
        lobby.retry_count += 1;
        let retry = retry_after_ms.map(|after_ms| lobby.wait_then_ask(now_ms, after_ms));

        let mut effects = self.show_lobby_view();
        effects.extend(retry);

        effects
    }

    fn on_timer_fired(&mut self, lobby_id: u64, timer: Timer, now_ms: u64) -> Vec<Effect> {
        if self.is_notice_of(lobby_id) && timer == Timer::HideCards {
            return self.change_phase(Phase::Menus);
        }

        let Some(lobby) = self.loading_lobby(lobby_id) else {
            return Vec::new();
        };

        match timer {
            Timer::HideCards => self.change_phase(Phase::InMatch),
            Timer::LookUp => lobby.ask_when_due(now_ms).into_iter().collect(),
        }
    }

    fn on_retry_clicked(&mut self) -> Vec<Effect> {
        let Phase::Loading(lobby) = &mut self.phase else {
            return Vec::new();
        };

        let is_retry_offered = lobby.view.cards.iter().any(offers_retry);
        if !is_retry_offered || lobby.lookup == LookupState::Asking {
            return Vec::new();
        }

        vec![lobby.ask()]
    }

    fn on_profile_clicked(&mut self, brawlhalla_id: u32) -> Vec<Effect> {
        if !self.is_shown_player(brawlhalla_id) {
            return Vec::new();
        }

        // the cards are already down, so this click raced the hide; a browser now would cost the player the match
        if matches!(self.phase, Phase::InMatch) {
            return Vec::new();
        }

        // players want the profile during the loading screen, even though the browser takes focus from the game
        vec![Effect::OpenLinks(vec![profile_url(brawlhalla_id)])]
    }

    /// the site can end a sign-in while the game runs, and then the cards would only stop coming
    fn on_signed_out(&mut self, is_signed_out: bool) -> Vec<Effect> {
        if self.status.is_signed_out == is_signed_out {
            return Vec::new();
        }

        self.status.is_signed_out = is_signed_out;
        if !is_signed_out {
            self.is_sign_in_card_due = false;
            return self.close_status();
        }

        let mut effects = self.close_cards_if_off();
        if self.status.game != GameStatus::NotRunning {
            effects.extend(self.ask_to_sign_in());
        }

        effects
    }

    /// during a match it waits for the next queue
    fn ask_to_sign_in(&mut self) -> Vec<Effect> {
        self.is_sign_in_card_due = true;

        self.show_status(StatusView::SignedOut, SIGNED_OUT_VISIBLE_MS)
    }

    fn close_status(&mut self) -> Vec<Effect> {
        match self.phase {
            Phase::Notice {
                is_status: true, ..
            } => self.change_phase(Phase::Menus),
            _ => Vec::new(),
        }
    }

    fn close_cards_if_off(&mut self) -> Vec<Effect> {
        if self.status.is_overlay_on() {
            return Vec::new();
        }

        match self.phase {
            Phase::Loading(_) => self.change_phase(Phase::InMatch),
            Phase::Notice { .. } => self.change_phase(Phase::Menus),
            _ => Vec::new(),
        }
    }

    /// the main window shows the player's own standing even while the overlay is paused
    fn note_own_standing(&mut self, snapshot: &MatchSnapshot) {
        let Some(mut own_standing) = OwnStanding::read(snapshot, &self.valhallans) else {
            self.is_own_result_due = false;
            return;
        };

        // each lobby reads the standing again; the results so far stay with it
        if let Some(previous) = self.status.you.take() {
            own_standing.recent_results = previous.recent_results;
        }

        self.is_own_result_due = true;
        self.status.you = Some(own_standing);
    }

    /// a changed preview is the same match, so it keeps the reading of the first
    fn start_measuring(&mut self) -> Option<Effect> {
        let is_in_match = matches!(self.phase, Phase::Loading(_) | Phase::InMatch);
        if is_in_match {
            return None;
        }

        self.match_meter = Some(MatchMeter::default());

        Some(Effect::SampleUsage(UsagePoint::MatchStart))
    }

    /// nothing to subtract from without a reading at the start
    fn finish_measuring(&mut self) -> Option<Effect> {
        let has_start = self.match_meter.as_ref()?.start.is_some();
        if !has_start {
            self.match_meter = None;
            return None;
        }

        Some(Effect::SampleUsage(UsagePoint::MatchEnd))
    }

    fn on_usage_sampled(
        &mut self,
        point: UsagePoint,
        sample: Option<ProcessTreeSample>,
        logical_cores: u32,
    ) -> Vec<Effect> {
        if point == UsagePoint::MatchStart {
            if let Some(meter) = &mut self.match_meter {
                meter.start = sample;
            }
            return Vec::new();
        }

        // the end reading closes the match whatever it brings, so the results screen can't read again
        let Some(MatchMeter {
            start: Some(start),
            request_count,
        }) = self.match_meter.take()
        else {
            return Vec::new();
        };
        let Some(sample) = sample else {
            return Vec::new();
        };

        let usage = usage_between(&start, &sample, logical_cores, request_count);
        self.status.last_match_usage = Some(usage.clone());

        vec![Effect::ReportMatchUsage(usage)]
    }

    /// every lookup the session asks for belongs to the match under way
    fn count_requests(&mut self, effects: &[Effect]) {
        let Some(meter) = &mut self.match_meter else {
            return;
        };

        let lookup_count = effects
            .iter()
            .filter(|effect| matches!(effect, Effect::LookUp { .. }))
            .count();
        let lookup_count = u32::try_from(lookup_count).unwrap_or(u32::MAX);
        meter.request_count = meter.request_count.saturating_add(lookup_count);
    }

    fn forget_awaited_result(&mut self) {
        self.awaiting_result = None;
        self.is_own_result_due = false;
    }

    /// the result belongs to the match whose cards were shown; the main window gets it too
    fn on_match_result(&mut self, result: &MatchResult, now_ms: u64) -> Vec<Effect> {
        if std::mem::take(&mut self.is_own_result_due) {
            if let Some(you) = &mut self.status.you {
                you.apply_result(result, now_ms);
            }
        }

        let Some(awaited) = self.awaiting_result.take() else {
            return Vec::new();
        };

        // asked now and not at the start, as the list can arrive during the match
        let is_valhallan = self.valhallans.lists_own_side(&awaited.snapshot);
        let card = post_match_card(awaited.opponents, result, is_valhallan);
        if let Some(recent_match) = self.status.recent_matches.first_mut() {
            recent_match.is_win = Some(card.is_win);
            recent_match.rating_change = Some(card.rating_change);
        }

        if !self.status.is_overlay_on() {
            return Vec::new();
        }

        self.show_notice(Card::PostMatch(card), POST_MATCH_VISIBLE_MS, false)
    }

    fn show_notice(&mut self, card: Card, visible_ms: u64, is_status: bool) -> Vec<Effect> {
        self.last_lobby_id += 1;
        let lobby_id = self.last_lobby_id;
        let view = OverlayView {
            lobby_id,
            cards: vec![card],
        };

        let mut effects = self.change_phase(Phase::Notice {
            lobby_id,
            view: view.clone(),
            is_status,
        });
        effects.push(Effect::ShowCards(view));
        effects.push(Effect::StartTimer {
            lobby_id,
            timer: Timer::HideCards,
            after_ms: visible_ms,
        });

        effects
    }

    fn is_notice_of(&self, lobby_id: u64) -> bool {
        matches!(&self.phase, Phase::Notice { lobby_id: shown, .. } if *shown == lobby_id)
    }

    /// moving on from a lobby takes its cards down and drops its work
    fn change_phase(&mut self, next_phase: Phase) -> Vec<Effect> {
        let previous_phase = std::mem::replace(&mut self.phase, next_phase);

        match previous_phase {
            Phase::Loading(_) => vec![Effect::HideCards, Effect::DropLobbyWork],
            Phase::Notice { .. } => vec![Effect::HideCards],
            _ => Vec::new(),
        }
    }

    fn leave_match(&mut self) -> Vec<Effect> {
        self.change_phase(Phase::Menus)
    }

    fn loading_lobby(&mut self, lobby_id: u64) -> Option<&mut Lobby> {
        match &mut self.phase {
            Phase::Loading(lobby) if lobby.lobby_id == lobby_id => Some(lobby),
            _ => None,
        }
    }

    /// shows the loading lobby's view
    fn show_lobby_view(&self) -> Vec<Effect> {
        let Phase::Loading(lobby) = &self.phase else {
            return Vec::new();
        };

        vec![Effect::ShowCards(lobby.view.clone())]
    }

    fn is_shown_player(&self, brawlhalla_id: u32) -> bool {
        let is_on_the_cards = match &self.phase {
            Phase::Loading(lobby) => lobby
                .opponents
                .players()
                .iter()
                .any(|player| player.brawlhalla_id == brawlhalla_id),
            _ => false,
        };
        let is_in_recent_matches = self
            .status
            .recent_matches
            .iter()
            .flat_map(|recent_match| &recent_match.opponents)
            .any(|opponent| opponent.brawlhalla_id == brawlhalla_id);

        is_on_the_cards || is_in_recent_matches
    }

    fn remember_match(&mut self, opponents: &LobbyOpponents, was_loading: bool, now_ms: u64) {
        // a preview that changed while its cards were up is still the same match
        if was_loading {
            self.forget_newest_match();
        }

        let recent_match = RecentMatch {
            started_at_ms: now_ms,
            opponents: opponents.heads(),
            is_win: None,
            rating_change: None,
        };
        let recent_matches = &mut self.status.recent_matches;
        recent_matches.insert(0, recent_match);
        recent_matches.truncate(MAX_RECENT_MATCHES);
    }

    fn forget_newest_match(&mut self) {
        if !self.status.recent_matches.is_empty() {
            self.status.recent_matches.remove(0);
        }
    }

    fn note_service(&mut self, result: &Result<LobbyAnswer, ApiFailure>) {
        self.status.service = match result {
            Ok(_) => ServiceStatus::Ok,
            Err(ApiFailure::Offline) => ServiceStatus::Offline,
            Err(ApiFailure::Unavailable { .. }) => ServiceStatus::Unavailable,
            Err(ApiFailure::UpdateRequired { minimum_version }) => ServiceStatus::UpdateRequired {
                minimum_version: minimum_version.clone(),
            },
            // a limited or refused lookup says nothing new about the service
            Err(_) => return,
        };
    }
}

impl Lobby {
    fn ask(&mut self) -> Effect {
        self.lookup = LookupState::Asking;

        Effect::LookUp {
            lobby_id: self.lobby_id,
            request: request_for(&self.opponents),
        }
    }

    fn wait_then_ask(&mut self, now_ms: u64, after_ms: u64) -> Effect {
        self.lookup = LookupState::WaitingUntil {
            due_at_ms: now_ms + after_ms,
        };

        Effect::StartTimer {
            lobby_id: self.lobby_id,
            timer: Timer::LookUp,
            after_ms,
        }
    }

    /// a retry clicked meanwhile has asked already, so its timer must not ask again early
    fn ask_when_due(&mut self, now_ms: u64) -> Option<Effect> {
        let LookupState::WaitingUntil { due_at_ms } = self.lookup else {
            return None;
        };
        if now_ms < due_at_ms {
            return None;
        }

        Some(self.ask())
    }

    /// nothing is asked once the cards are down and the match runs
    fn fires_before_hide(&self, now_ms: u64, after_ms: u64) -> bool {
        now_ms + after_ms < self.hides_at_ms
    }
}

pub fn profile_url(brawlhalla_id: u32) -> String {
    format!("https://brawltome.app/player/{brawlhalla_id}")
}

fn request_for(opponents: &LobbyOpponents) -> LobbyRequest {
    let players = opponents
        .players()
        .iter()
        .map(|player| LobbyPlayer {
            brawlhalla_id: player.brawlhalla_id,
            team: player.team,
        })
        .collect();

    LobbyRequest {
        kind: opponents.kind(),
        players,
    }
}

/// failures that can pass on their own are worth asking again for
fn can_pass(failure: &ApiFailure) -> bool {
    !matches!(
        failure,
        ApiFailure::Rejected | ApiFailure::UpdateRequired { .. }
    )
}

fn retry_delay_ms(failure: &ApiFailure, retry_count: usize) -> Option<u64> {
    if !can_pass(failure) {
        return None;
    }

    let backoff_ms = RETRY_DELAYS_MS.get(retry_count).copied()?;
    let server_wait_ms = failure
        .retry_after()
        .map(|wait| u64::try_from(wait.as_millis()).unwrap_or(u64::MAX));

    Some(server_wait_ms.unwrap_or(backoff_ms))
}

fn whole_seconds_rounded_up(duration_ms: u64) -> u32 {
    u32::try_from(duration_ms.div_ceil(1_000)).unwrap_or(u32::MAX)
}

fn update_required_failure() -> Failure {
    Failure {
        reason: FailureReason::UpdateRequired,
        retry_in_seconds: None,
        can_retry: false,
    }
}

fn offers_retry(card: &Card) -> bool {
    let failure = match card {
        Card::Solo {
            data: CardData::Failed(failure),
            ..
        } => failure,
        Card::Team {
            data: TeamData::Failed(failure),
            ..
        } => failure,
        _ => return false,
    };

    failure.can_retry
}

#[cfg(test)]
mod tests {
    use brawltome_detection::{
        MatchSnapshot, MatchType, Player, RankedStanding, SkipReason, UnsupportedReason,
    };
    use serde_json::Value;
    use std::collections::{HashMap, HashSet};

    use crate::valhallans::Team;

    use super::*;
    use crate::app_status::{
        DetectionStatus, GameStatus, OwnResult, ServiceStatus, OWN_RESULTS_KEPT_MS,
    };
    use crate::lobby_client::{LobbyKind, LobbyPlayer, PlayerAnswer, Standing, TeamAnswer};
    use crate::overlay_view::{
        Card, CardData, Failure, FailureReason, Known, PlayerHead, TeamData,
    };
    use crate::post_match::PostMatchCard;
    use brawltome_detection::{Change, TeamResult};

    const SHINIGAMI: u32 = 91_913_839;
    const TIDECALLER: u32 = 50_427_113;
    const KOA: u32 = 91_913_850;
    const RIMELIGHT: u32 = 91_913_851;

    fn player(brawlhalla_id: u32, name: &str, team: u32, legend: &str) -> Player {
        Player {
            brawlhalla_id,
            name: name.to_string(),
            team,
            legend: Some(legend.to_string()),
            is_local: false,
            is_in_party: false,
            clan: None,
            ranked: None,
        }
    }

    fn local_player() -> Player {
        Player {
            is_local: true,
            is_in_party: true,
            ..player(1, "me", 1, "Bodvar")
        }
    }

    /// a teammate the local player queued with
    fn party_mate() -> Player {
        Player {
            is_in_party: true,
            ..player(2, "mate", 1, "Ember")
        }
    }

    fn with_personal_rating(player: Player, rating: u32) -> Player {
        Player {
            ranked: Some(RankedStanding { rating, games: 40 }),
            ..player
        }
    }

    fn snapshot(match_type: MatchType, players: Vec<Player>) -> MatchSnapshot {
        MatchSnapshot {
            match_type,
            players,
        }
    }

    fn ranked_1v1() -> MatchSnapshot {
        let shinigami = Player {
            ranked: Some(RankedStanding {
                rating: 2130,
                games: 1204,
            }),
            ..player(SHINIGAMI, "Shinigami", 2, "Hattori")
        };

        snapshot(MatchType::Ranked1v1, vec![local_player(), shinigami])
    }

    fn ranked_1v1_against(brawlhalla_id: u32, name: &str) -> MatchSnapshot {
        snapshot(
            MatchType::Ranked1v1,
            vec![local_player(), player(brawlhalla_id, name, 2, "Ada")],
        )
    }

    fn ranked_2v2() -> MatchSnapshot {
        let shinigami = player(SHINIGAMI, "Shinigami", 2, "Hattori");
        let tidecaller = player(TIDECALLER, "tidecaller", 2, "Petra");

        snapshot(
            MatchType::Ranked2v2,
            vec![
                local_player(),
                party_mate(),
                with_personal_rating(shinigami, 2190),
                with_personal_rating(tidecaller, 2075),
            ],
        )
    }

    fn standing(rating: u32, peak_rating: u32, tier: &str, wins: u32, games: u32) -> Standing {
        Standing {
            rating,
            peak_rating,
            tier: Some(tier.to_string()),
            wins,
            games,
        }
    }

    fn player_answer(brawlhalla_id: u32) -> PlayerAnswer {
        let (one_vs_one, region_rank) = match brawlhalla_id {
            SHINIGAMI => (Some(standing(2130, 2204, "Diamond", 734, 1204)), Some(48)),
            _ => (None, None),
        };

        PlayerAnswer {
            brawlhalla_id,
            one_vs_one,
            region_rank,
            is_refreshing: false,
        }
    }

    /// what the server would answer for the snapshot's opponents
    fn answer_for(snapshot: &MatchSnapshot) -> LobbyAnswer {
        let opponents: Vec<&Player> = snapshot
            .players
            .iter()
            .filter(|player| player.team != 1)
            .collect();
        let team_standing = match snapshot.match_type {
            MatchType::Ranked2v2 => Some(standing(2284, 2301, "Diamond", 51, 90)),
            _ => None,
        };
        let team = TeamAnswer {
            team: opponents[0].team,
            team_standing,
            players: opponents
                .iter()
                .map(|opponent| player_answer(opponent.brawlhalla_id))
                .collect(),
        };

        LobbyAnswer { teams: vec![team] }
    }

    fn refreshing(mut answer: LobbyAnswer) -> LobbyAnswer {
        for player in answer
            .teams
            .iter_mut()
            .flat_map(|team| team.players.iter_mut())
        {
            player.is_refreshing = true;
        }

        answer
    }

    fn with_one_vs_one(mut answer: LobbyAnswer, one_vs_one: Option<Standing>) -> LobbyAnswer {
        answer.teams[0].players[0].one_vs_one = one_vs_one;
        answer.teams[0].players[0].region_rank = None;

        answer
    }

    fn detection(event: Event) -> Input {
        Input::Detection(event)
    }

    fn started(snapshot: MatchSnapshot) -> Input {
        detection(Event::MatchStarted(snapshot))
    }

    fn answered(lobby_id: u64, answer: LobbyAnswer) -> Input {
        Input::LookupFinished {
            lobby_id,
            result: Ok(answer),
        }
    }

    fn failed(lobby_id: u64, failure: ApiFailure) -> Input {
        Input::LookupFinished {
            lobby_id,
            result: Err(failure),
        }
    }

    fn fired(lobby_id: u64, timer: Timer) -> Input {
        Input::TimerFired { lobby_id, timer }
    }

    fn clicked(brawlhalla_id: u32) -> Input {
        Input::ProfileClicked { brawlhalla_id }
    }

    fn shown(effects: &[Effect]) -> Vec<&OverlayView> {
        effects
            .iter()
            .filter_map(|effect| match effect {
                Effect::ShowCards(view) => Some(view),
                _ => None,
            })
            .collect()
    }

    fn lookups(effects: &[Effect]) -> Vec<&LobbyRequest> {
        effects
            .iter()
            .filter_map(|effect| match effect {
                Effect::LookUp { request, .. } => Some(request),
                _ => None,
            })
            .collect()
    }

    fn timers(effects: &[Effect]) -> Vec<(Timer, u64)> {
        effects
            .iter()
            .filter_map(|effect| match effect {
                Effect::StartTimer {
                    timer, after_ms, ..
                } => Some((*timer, *after_ms)),
                _ => None,
            })
            .collect()
    }

    fn opened(effects: &[Effect]) -> Vec<String> {
        effects
            .iter()
            .filter_map(|effect| match effect {
                Effect::OpenLinks(links) => Some(links.clone()),
                _ => None,
            })
            .flatten()
            .collect()
    }

    /// starts a lobby that is shown and returns its id
    fn start(session: &mut Session, snapshot: MatchSnapshot, now_ms: u64) -> u64 {
        let effects = session.handle(started(snapshot), now_ms);
        let views = shown(&effects);

        assert_eq!(views.len(), 1, "the lobby is shown: {effects:?}");
        views[0].lobby_id
    }

    fn solo_data(view: &OverlayView) -> &CardData {
        match &view.cards[..] {
            [Card::Solo { data, .. }] => data,
            cards => panic!("expected one solo card, got {cards:?}"),
        }
    }

    fn solo_failure(view: &OverlayView) -> &Failure {
        match solo_data(view) {
            CardData::Failed(failure) => failure,
            data => panic!("expected a failed card, got {data:?}"),
        }
    }

    fn only_shown(effects: &[Effect]) -> &OverlayView {
        let views = shown(effects);

        assert_eq!(views.len(), 1, "one view is shown: {effects:?}");
        views[0]
    }

    fn fixture(json: &str) -> Value {
        serde_json::from_str(json).expect("fixture is json")
    }

    fn view_fixture(json: &str, lobby_id: u64) -> Value {
        let mut expected = fixture(json);

        // the page fixtures pick a lobby id, the session numbers its own
        expected["lobbyId"] = lobby_id.into();
        expected
    }

    fn as_json<T: serde::Serialize>(value: &T) -> Value {
        serde_json::to_value(value).expect("serializes")
    }

    #[test]
    fn game_found_then_ready_then_closed_is_reported() {
        let mut session = Session::new();

        let effects = session.handle(detection(Event::GameFound { process_id: 4242 }), 0);
        assert_eq!(
            session.status().game,
            GameStatus::Running { game_version: None }
        );
        assert_eq!(session.status().detection, DetectionStatus::Starting);
        assert!(effects.contains(&Effect::StatusChanged(Box::new(session.status().clone()))));

        let ready = Event::Ready {
            local_brawlhalla_id: 1,
            game_version: "11.00.36258".to_string(),
        };
        session.handle(detection(ready), 100);
        let running = GameStatus::Running {
            game_version: Some("11.00.36258".to_string()),
        };
        assert_eq!(session.status().game, running);
        assert_eq!(session.status().detection, DetectionStatus::Ready);

        session.handle(detection(Event::GameClosed), 200);
        assert_eq!(*session.status(), AppStatus::default());
    }

    fn ready_on(game_version: &str) -> Input {
        detection(Event::Ready {
            local_brawlhalla_id: 1,
            game_version: game_version.to_string(),
        })
    }

    fn status_of(view: &OverlayView) -> &StatusView {
        match &view.cards[..] {
            [Card::Status { status }] => status,
            other => panic!("expected a status card, got {other:?}"),
        }
    }

    #[test]
    fn the_game_starting_shows_connecting_then_ready_for_five_seconds() {
        let mut session = Session::new();

        let found = session.handle(detection(Event::GameFound { process_id: 4242 }), 0);
        assert_eq!(status_of(shown(&found)[0]), &StatusView::Connecting);
        assert_eq!(
            timers(&found),
            vec![(Timer::HideCards, CONNECTING_VISIBLE_MS)]
        );

        let ready = session.handle(ready_on("11.01.17529"), 2_000);
        let expected = StatusView::Ready {
            patch: "11.01".to_string(),
        };
        assert_eq!(ready[0], Effect::HideCards);
        assert_eq!(status_of(shown(&ready)[0]), &expected);
        assert_eq!(timers(&ready), vec![(Timer::HideCards, READY_VISIBLE_MS)]);
        assert_eq!(
            as_json(&shown(&ready)[0].cards[0]),
            serde_json::json!({ "kind": "status", "status": { "state": "ready", "patch": "11.01" } })
        );

        let ready_id = shown(&ready)[0].lobby_id;
        let hidden = session.handle(fired(ready_id, Timer::HideCards), 7_000);
        assert_eq!(hidden, vec![Effect::HideCards]);
    }

    #[test]
    fn the_connecting_card_hides_when_its_time_is_up() {
        let mut session = Session::new();
        let found = session.handle(detection(Event::GameFound { process_id: 4242 }), 0);
        let connecting_id = shown(&found)[0].lobby_id;

        let hidden = session.handle(
            fired(connecting_id, Timer::HideCards),
            CONNECTING_VISIBLE_MS,
        );

        assert_eq!(hidden, vec![Effect::HideCards]);
    }

    #[test]
    fn an_unsupported_patch_says_so_for_ten_seconds() {
        let mut session = Session::new();
        let unsupported = Event::Unsupported {
            game_version: Some("11.02.1".to_string()),
            reason: UnsupportedReason::MissingRole("lobby".to_string()),
        };

        let effects = session.handle(detection(unsupported), 0);

        let expected = StatusView::Unsupported {
            patch: Some("11.02".to_string()),
        };
        assert_eq!(status_of(shown(&effects)[0]), &expected);
        assert_eq!(
            timers(&effects),
            vec![(Timer::HideCards, UNSUPPORTED_VISIBLE_MS)]
        );
    }

    #[test]
    fn a_missing_account_does_not_blame_the_patch() {
        let mut session = Session::new();
        let not_found = Event::Unsupported {
            game_version: Some("11.02.1".to_string()),
            reason: UnsupportedReason::AnchorNotFound,
        };

        let effects = session.handle(detection(not_found), 0);

        assert_eq!(status_of(shown(&effects)[0]), &StatusView::AccountNotFound);
        assert_eq!(session.status().detection, DetectionStatus::AccountNotFound);

        session.handle(ready_on("11.02.1"), 60_000);

        assert_eq!(session.status().detection, DetectionStatus::Ready);
    }

    #[test]
    fn the_status_never_covers_a_lobby_a_match_or_a_result() {
        let mut loading = Session::new();
        start(&mut loading, ranked_1v1(), 0);
        assert!(shown(&loading.handle(ready_on("11.01.1"), 1_000)).is_empty());

        let mut playing = Session::new();
        let lobby_id = start(&mut playing, ranked_1v1(), 0);
        playing.handle(fired(lobby_id, Timer::HideCards), 12_000);
        assert!(shown(&playing.handle(ready_on("11.01.1"), 13_000)).is_empty());

        let mut after_match = Session::new();
        ended_match(&mut after_match);
        after_match.handle(won_1v1(), 201_000);
        assert!(shown(&after_match.handle(ready_on("11.01.1"), 202_000)).is_empty());
    }

    #[test]
    fn a_paused_overlay_shows_no_status() {
        let mut session = Session::new();
        session.handle(Input::OverlayPaused(true), 0);

        let effects = session.handle(detection(Event::GameFound { process_id: 4242 }), 1_000);

        assert!(shown(&effects).is_empty());
    }

    #[test]
    fn a_lobby_takes_over_from_the_status() {
        let mut session = Session::new();
        session.handle(ready_on("11.01.1"), 0);

        let effects = session.handle(started(ranked_1v1()), 1_000);

        assert_eq!(shown(&effects).len(), 1);
        assert!(matches!(shown(&effects)[0].cards[0], Card::Solo { .. }));
    }

    #[test]
    fn an_unsupported_patch_names_the_patch() {
        let cases = [
            (Some("11.01.36258"), "Patch 11.01 isn't supported yet"),
            (None, "This game version isn't supported yet"),
        ];

        for (game_version, message) in cases {
            let mut session = Session::new();
            let unsupported = Event::Unsupported {
                game_version: game_version.map(str::to_string),
                reason: UnsupportedReason::MissingRole("lobby".to_string()),
            };

            session.handle(detection(Event::GameFound { process_id: 4242 }), 0);
            session.handle(detection(unsupported), 100);

            let expected = DetectionStatus::Unsupported {
                message: message.to_string(),
            };
            assert_eq!(session.status().detection, expected, "{game_version:?}");
        }
    }

    #[test]
    fn a_ranked_1v1_preview_shows_the_opponent_at_once_and_asks_once() {
        let mut session = Session::new();

        let effects = session.handle(started(ranked_1v1()), 1_000);

        let lobby_id = only_shown(&effects).lobby_id;
        let loading = OverlayView {
            lobby_id,
            cards: vec![Card::Solo {
                player: PlayerHead {
                    brawlhalla_id: SHINIGAMI,
                    name: "Shinigami".to_string(),
                    legend: Some("Hattori".to_string()),
                },
                known: Some(Known {
                    rating: 2130,
                    games: 1204,
                    is_valhallan: false,
                }),
                data: CardData::Loading,
            }],
        };
        let request = LobbyRequest {
            kind: LobbyKind::OneVsOne,
            players: vec![LobbyPlayer {
                brawlhalla_id: SHINIGAMI,
                team: 2,
            }],
        };
        let expected = vec![
            Effect::SampleUsage(UsagePoint::MatchStart),
            Effect::DropLobbyWork,
            Effect::ShowCards(loading),
            Effect::LookUp { lobby_id, request },
            Effect::StartTimer {
                lobby_id,
                timer: Timer::HideCards,
                after_ms: 12_000,
            },
            Effect::StatusChanged(Box::new(session.status().clone())),
        ];
        assert_eq!(effects, expected);
        let page_fixture = view_fixture(
            include_str!("../../tests/fixtures/overlay-view-solo-loading.json"),
            lobby_id,
        );
        assert_eq!(as_json(only_shown(&effects)), page_fixture);
    }

    #[test]
    fn the_answer_fills_the_card() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);

        let effects = session.handle(answered(lobby_id, answer_for(&ranked_1v1())), 800);

        assert_eq!(effects.len(), 1, "{effects:?}");
        let expected = view_fixture(
            include_str!("../../tests/fixtures/overlay-view-solo-ranked.json"),
            lobby_id,
        );
        assert_eq!(as_json(only_shown(&effects)), expected);
        assert_eq!(session.overlay_view(), Some(only_shown(&effects)));
    }

    #[test]
    fn a_refreshing_player_is_asked_for_once_more_and_only_once() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let refreshing_answer = refreshing(answer_for(&ranked_1v1()));

        let first = session.handle(answered(lobby_id, refreshing_answer.clone()), 500);
        assert_eq!(
            timers(&first),
            vec![(Timer::LookUp, REFRESH_REASK_DELAY_MS)]
        );
        let page_fixture = view_fixture(
            include_str!("../../tests/fixtures/overlay-view-solo-refreshing.json"),
            lobby_id,
        );
        assert_eq!(as_json(only_shown(&first)), page_fixture);

        let reask = session.handle(fired(lobby_id, Timer::LookUp), 3_500);
        assert_eq!(lookups(&reask).len(), 1);

        let second = session.handle(answered(lobby_id, refreshing_answer), 4_000);
        assert_eq!(timers(&second), vec![]);
        assert!(matches!(
            solo_data(only_shown(&second)),
            CardData::Ranked {
                is_refreshing: false,
                ..
            }
        ));
    }

    #[test]
    fn a_failed_lookup_retries_with_backoff_then_stops() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let cases = [
            (Some(1_000), Some(1)),
            (Some(2_000), Some(2)),
            (Some(4_000), Some(4)),
            (None, None),
        ];
        let mut now_ms = 0;

        for (retry_after_ms, retry_in_seconds) in cases {
            let unavailable = ApiFailure::Unavailable {
                retry_after_seconds: None,
            };
            let effects = session.handle(failed(lobby_id, unavailable), now_ms);

            let expected_timers: Vec<_> = retry_after_ms
                .map(|after_ms| (Timer::LookUp, after_ms))
                .into_iter()
                .collect();
            assert_eq!(timers(&effects), expected_timers, "at {now_ms} ms");
            assert_eq!(
                solo_failure(only_shown(&effects)).retry_in_seconds,
                retry_in_seconds
            );

            let Some(after_ms) = retry_after_ms else {
                break;
            };
            now_ms += after_ms;
            let retry = session.handle(fired(lobby_id, Timer::LookUp), now_ms);
            assert_eq!(lookups(&retry).len(), 1, "retry at {now_ms} ms");
        }
    }

    #[test]
    fn a_retry_waits_as_long_as_the_server_asks() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let unavailable = ApiFailure::Unavailable {
            retry_after_seconds: Some(5),
        };

        let effects = session.handle(failed(lobby_id, unavailable), 0);

        assert_eq!(timers(&effects), vec![(Timer::LookUp, 5_000)]);
        assert_eq!(solo_failure(only_shown(&effects)).retry_in_seconds, Some(5));
    }

    #[test]
    fn a_retry_that_would_land_in_the_match_is_not_started() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let rate_limited = ApiFailure::RateLimited {
            retry_after_seconds: Some(60),
        };

        let effects = session.handle(failed(lobby_id, rate_limited), 0);

        assert_eq!(timers(&effects), vec![]);
        assert_eq!(solo_failure(only_shown(&effects)).retry_in_seconds, None);
    }

    #[test]
    fn an_update_requirement_is_shown_and_remembered() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let update_required = ApiFailure::UpdateRequired {
            minimum_version: "0.2.0".to_string(),
        };
        let update_card = CardData::Failed(Failure {
            reason: FailureReason::UpdateRequired,
            retry_in_seconds: None,
            can_retry: false,
        });

        let effects = session.handle(failed(lobby_id, update_required), 300);
        assert_eq!(*solo_data(only_shown(&effects)), update_card);
        assert_eq!(timers(&effects), vec![]);
        let service = ServiceStatus::UpdateRequired {
            minimum_version: "0.2.0".to_string(),
        };
        assert_eq!(session.status().service, service);

        session.handle(detection(Event::MatchEnded), 60_000);
        let next = session.handle(started(ranked_1v1()), 90_000);
        assert_eq!(*solo_data(only_shown(&next)), update_card);
        assert_eq!(lookups(&next).len(), 0);
        assert_eq!(timers(&next), vec![(Timer::HideCards, 12_000)]);
    }

    #[test]
    fn an_answer_for_an_earlier_lobby_is_dropped() {
        let mut session = Session::new();
        let first_lobby_id = start(&mut session, ranked_1v1(), 0);
        let second_lobby_id = start(&mut session, ranked_1v1_against(KOA, "Koa"), 400);
        assert_ne!(first_lobby_id, second_lobby_id);

        let late_inputs = [
            answered(first_lobby_id, answer_for(&ranked_1v1())),
            failed(first_lobby_id, ApiFailure::Offline),
            fired(first_lobby_id, Timer::LookUp),
            fired(first_lobby_id, Timer::HideCards),
        ];

        for input in late_inputs {
            let description = format!("{input:?}");
            assert_eq!(session.handle(input, 900), vec![], "{description}");
        }
        assert_eq!(
            session.overlay_view().map(|view| view.lobby_id),
            Some(second_lobby_id)
        );
    }

    #[test]
    fn a_changed_preview_starts_over() {
        let mut session = Session::new();
        let first_lobby_id = start(&mut session, ranked_1v1(), 0);

        let effects = session.handle(started(ranked_1v1_against(KOA, "Koa")), 400);

        assert_eq!(effects[0], Effect::DropLobbyWork);
        let second_lobby_id = only_shown(&effects).lobby_id;
        assert_ne!(second_lobby_id, first_lobby_id);
        let request = LobbyRequest {
            kind: LobbyKind::OneVsOne,
            players: vec![LobbyPlayer {
                brawlhalla_id: KOA,
                team: 2,
            }],
        };
        let expected = Effect::LookUp {
            lobby_id: second_lobby_id,
            request,
        };
        assert!(effects.contains(&expected), "{effects:?}");
    }

    #[test]
    fn cards_hide_when_their_time_is_up() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);

        let effects = session.handle(fired(lobby_id, Timer::HideCards), 12_000);

        assert!(session.status().is_match_running);
        let expected = vec![
            Effect::HideCards,
            Effect::DropLobbyWork,
            Effect::StatusChanged(Box::new(session.status().clone())),
        ];
        assert_eq!(effects, expected);
        assert_eq!(session.overlay_view(), None);
    }

    #[test]
    fn leaving_the_match_hides_the_cards() {
        let leaving_events = [
            Event::MatchEnded,
            Event::Queueing,
            Event::MatchSkipped {
                reason: SkipReason::Spectating,
            },
            Event::GameClosed,
        ];

        for event in leaving_events {
            let mut session = Session::new();
            start(&mut session, ranked_1v1(), 0);
            let description = format!("{event:?}");

            let effects = session.handle(detection(event), 2_000);

            assert_eq!(
                effects[..2],
                [Effect::HideCards, Effect::DropLobbyWork],
                "{description}"
            );
            assert_eq!(session.overlay_view(), None, "{description}");
        }
    }

    #[test]
    fn a_custom_room_and_other_queues_show_nothing() {
        let match_types = [MatchType::Custom, MatchType::Other("FFA".to_string())];

        for match_type in match_types {
            let mut session = Session::new();
            let description = format!("{match_type:?}");
            let lobby = snapshot(match_type, ranked_1v1().players);

            let effects = session.handle(started(lobby), 0);

            assert_eq!(shown(&effects).len(), 0, "{description}");
            assert_eq!(lookups(&effects).len(), 0, "{description}");
            assert_eq!(session.overlay_view(), None, "{description}");
        }
    }

    #[test]
    fn a_lobby_that_does_not_add_up_shows_nothing() {
        let no_local_player = vec![
            Player {
                is_local: false,
                ..local_player()
            },
            player(SHINIGAMI, "Shinigami", 2, "Hattori"),
        ];
        let two_opponents = vec![
            local_player(),
            player(SHINIGAMI, "Shinigami", 2, "Hattori"),
            player(TIDECALLER, "tidecaller", 2, "Petra"),
        ];
        let one_opponent = vec![
            local_player(),
            party_mate(),
            player(SHINIGAMI, "Shinigami", 2, "Hattori"),
        ];
        let opponents_on_two_teams = vec![
            local_player(),
            party_mate(),
            player(SHINIGAMI, "Shinigami", 2, "Hattori"),
            player(TIDECALLER, "tidecaller", 3, "Petra"),
        ];
        let cases = [
            (
                "no local player",
                snapshot(MatchType::Ranked1v1, no_local_player),
            ),
            (
                "1v1 with two opponents",
                snapshot(MatchType::Ranked1v1, two_opponents),
            ),
            (
                "2v2 with one opponent",
                snapshot(MatchType::Ranked2v2, one_opponent),
            ),
            (
                "2v2 with opponents on two teams",
                snapshot(MatchType::Ranked2v2, opponents_on_two_teams),
            ),
        ];

        for (description, lobby) in cases {
            let mut session = Session::new();

            let effects = session.handle(started(lobby), 0);

            assert_eq!(shown(&effects).len(), 0, "{description}");
            assert_eq!(lookups(&effects).len(), 0, "{description}");
        }
    }

    #[test]
    fn work_waits_while_a_match_loads_runs_or_is_one_the_app_does_not_follow() {
        let mut session = Session::new();
        assert!(session.status().is_free_for_work());

        session.handle(detection(Event::GameFound { process_id: 1 }), 0);
        assert!(!session.status().is_free_for_work());
        session.handle(ready(), 0);
        assert!(session.status().is_free_for_work());

        let lobby_id = start(&mut session, ranked_1v1(), 0);
        assert!(!session.status().is_free_for_work());
        session.handle(fired(lobby_id, Timer::HideCards), 12_000);
        assert!(!session.status().is_free_for_work());
        session.handle(detection(Event::MatchEnded), 200_000);
        assert!(session.status().is_free_for_work());

        let reason = SkipReason::Spectating;
        session.handle(detection(Event::MatchSkipped { reason }), 210_000);
        assert!(!session.status().is_free_for_work());
        assert!(session.status().is_match_running);
        session.handle(detection(Event::MatchEnded), 400_000);
        assert!(session.status().is_free_for_work());

        session.handle(detection(Event::GameClosed), 410_000);
        assert!(session.status().is_free_for_work());
    }

    #[test]
    fn nothing_is_asked_during_a_match() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        session.handle(failed(lobby_id, ApiFailure::Offline), 500);
        session.handle(fired(lobby_id, Timer::HideCards), 12_000);

        let inputs = [
            Input::RetryClicked,
            fired(lobby_id, Timer::LookUp),
            failed(lobby_id, ApiFailure::Offline),
            answered(lobby_id, answer_for(&ranked_1v1())),
        ];

        for input in inputs {
            let description = format!("{input:?}");
            let effects = session.handle(input, 12_500);

            assert_eq!(lookups(&effects).len(), 0, "{description}");
            assert_eq!(timers(&effects), vec![], "{description}");
            assert_eq!(shown(&effects).len(), 0, "{description}");
        }
    }

    #[test]
    fn a_2v2_lobby_becomes_one_team_card() {
        let mut session = Session::new();

        let effects = session.handle(started(ranked_2v2()), 0);

        let lobby_id = only_shown(&effects).lobby_id;
        let request = LobbyRequest {
            kind: LobbyKind::TwoVsTwo,
            players: vec![
                LobbyPlayer {
                    brawlhalla_id: SHINIGAMI,
                    team: 2,
                },
                LobbyPlayer {
                    brawlhalla_id: TIDECALLER,
                    team: 2,
                },
            ],
        };
        assert_eq!(lookups(&effects), vec![&request]);

        let answer = session.handle(answered(lobby_id, answer_for(&ranked_2v2())), 700);
        let expected = view_fixture(
            include_str!("../../tests/fixtures/overlay-view-team.json"),
            lobby_id,
        );
        assert_eq!(as_json(only_shown(&answer)), expected);
    }

    #[test]
    fn a_random_teammate_gets_a_card_below_the_opponents() {
        let mut session = Session::new();
        let mut lobby = ranked_2v2();
        lobby.players[1] = with_personal_rating(player(3, "random", 1, "Ember"), 1200);

        let effects = session.handle(started(lobby), 0);

        let cards = &only_shown(&effects).cards;
        assert!(matches!(cards[0], Card::Team { .. }));
        assert_eq!(
            cards[1],
            Card::Teammate {
                player: PlayerHead {
                    brawlhalla_id: 3,
                    name: "random".to_string(),
                    legend: Some("Ember".to_string()),
                },
                known: Some(Known {
                    rating: 1200,
                    games: 40,
                    is_valhallan: false,
                }),
            }
        );
    }

    #[test]
    fn a_teammate_in_the_party_gets_no_card() {
        let mut session = Session::new();

        let effects = session.handle(started(ranked_2v2()), 0);

        assert_eq!(only_shown(&effects).cards.len(), 1);
    }

    #[test]
    fn a_2v2_card_without_memory_ratings_carries_the_1v1_elo() {
        let mut session = Session::new();
        let mut lobby = ranked_2v2();
        for player in &mut lobby.players {
            player.ranked = None;
        }
        let lobby_id = start(&mut session, lobby.clone(), 0);
        let mut answer = answer_for(&lobby);
        answer.teams[0].team_standing = None;

        let effects = session.handle(answered(lobby_id, answer), 700);

        let expected = view_fixture(
            include_str!("../../tests/fixtures/overlay-view-team-bare.json"),
            lobby_id,
        );
        assert_eq!(as_json(only_shown(&effects)), expected);
    }

    #[test]
    fn a_known_player_with_no_games_is_ranked_with_zeros() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let no_games = with_one_vs_one(
            answer_for(&ranked_1v1()),
            Some(standing(0, 782, "Tin 0", 0, 0)),
        );

        let effects = session.handle(answered(lobby_id, no_games), 700);

        let expected = CardData::Ranked {
            tier: Some("Tin 0".to_string()),
            rating: 0,
            peak_rating: 782,
            region_rank: None,
            wins: 0,
            games: 0,
            is_refreshing: false,
        };
        assert_eq!(*solo_data(only_shown(&effects)), expected);
    }

    #[test]
    fn an_unknown_player_has_no_ranked_data() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let unknown = with_one_vs_one(answer_for(&ranked_1v1()), None);

        let effects = session.handle(answered(lobby_id, unknown), 700);

        assert_eq!(*solo_data(only_shown(&effects)), CardData::NoRankedData);
        let expected = view_fixture(
            include_str!("../../tests/fixtures/overlay-view-solo-no-data.json"),
            lobby_id,
        );
        assert_eq!(as_json(only_shown(&effects)), expected);
    }

    #[test]
    fn a_click_while_loading_opens_the_profile_at_once() {
        let mut session = Session::new();
        start(&mut session, ranked_1v1(), 0);

        let effects = session.handle(clicked(SHINIGAMI), 1_000);

        assert_eq!(
            effects,
            vec![Effect::OpenLinks(vec![
                "https://brawltome.app/player/91913839".to_string()
            ])]
        );
        assert!(session.overlay_view().is_some());
    }

    #[test]
    fn the_end_of_a_match_opens_nothing() {
        let mut session = Session::new();
        start(&mut session, ranked_1v1(), 0);
        session.handle(clicked(SHINIGAMI), 1_000);

        let ended = session.handle(detection(Event::MatchEnded), 200_000);

        assert_eq!(opened(&ended), Vec::<String>::new());
    }

    #[test]
    fn a_click_outside_a_match_opens_at_once() {
        let mut session = Session::new();
        start(&mut session, ranked_1v1(), 0);
        session.handle(detection(Event::MatchEnded), 200_000);

        let effects = session.handle(clicked(SHINIGAMI), 300_000);

        assert_eq!(
            effects,
            vec![Effect::OpenLinks(vec![profile_url(SHINIGAMI)])]
        );
    }

    #[test]
    fn a_click_on_a_player_we_never_showed_does_nothing() {
        let mut idle_session = Session::new();
        assert_eq!(idle_session.handle(clicked(SHINIGAMI), 0), vec![]);

        let mut loading_session = Session::new();
        start(&mut loading_session, ranked_1v1(), 0);
        assert_eq!(loading_session.handle(clicked(KOA), 500), vec![]);
        loading_session.handle(detection(Event::MatchEnded), 200_000);
        assert_eq!(
            opened(&loading_session.handle(clicked(KOA), 300_000)),
            Vec::<String>::new()
        );
    }

    #[test]
    fn a_paused_overlay_shows_and_asks_nothing() {
        let mut paused_session = Session::new();
        paused_session.handle(Input::OverlayPaused(true), 0);

        let effects = paused_session.handle(started(ranked_1v1()), 1_000);
        assert_eq!(shown(&effects).len(), 0);
        assert_eq!(lookups(&effects).len(), 0);

        let mut loading_session = Session::new();
        start(&mut loading_session, ranked_1v1(), 0);
        let paused = loading_session.handle(Input::OverlayPaused(true), 1_000);
        let expected = vec![
            Effect::HideCards,
            Effect::DropLobbyWork,
            Effect::StatusChanged(Box::new(loading_session.status().clone())),
        ];
        assert_eq!(paused, expected);
        assert!(loading_session.status().is_overlay_paused);
    }

    #[test]
    fn a_signed_out_overlay_only_asks_to_sign_in() {
        let mut session = Session::new();
        session.handle(Input::SignedOut(true), 0);

        let found = session.handle(detection(Event::GameFound { process_id: 7 }), 1_000);
        let queued = session.handle(detection(Event::Queueing), 20_000);
        let started = session.handle(started(ranked_1v1()), 30_000);

        assert_eq!(status_of(shown(&found)[0]), &StatusView::SignedOut);
        assert!(!queued.contains(&Effect::ReadValhallans));
        assert_eq!(shown(&started).len(), 0);
        assert_eq!(lookups(&started).len(), 0);
        assert!(session.status().is_match_running);
    }

    #[test]
    fn a_sign_in_that_ends_while_the_game_runs_is_said_once() {
        let mut in_menus = Session::new();
        in_menus.handle(detection(Event::GameFound { process_id: 7 }), 0);
        let at_once = in_menus.handle(Input::SignedOut(true), 60_000);
        assert_eq!(status_of(shown(&at_once)[0]), &StatusView::SignedOut);
        let queued = in_menus.handle(detection(Event::Queueing), 90_000);
        assert!(shown(&queued).is_empty());

        let mut in_match = Session::new();
        in_match.handle(detection(Event::GameFound { process_id: 7 }), 0);
        start(&mut in_match, ranked_1v1(), 10_000);
        let during = in_match.handle(Input::SignedOut(true), 60_000);
        assert!(shown(&during).is_empty());
        in_match.handle(detection(Event::MatchEnded), 100_000);
        let queued = in_match.handle(detection(Event::Queueing), 110_000);
        assert_eq!(status_of(shown(&queued)[0]), &StatusView::SignedOut);
    }

    #[test]
    fn the_sign_in_card_never_covers_a_match_the_app_does_not_follow() {
        let mut session = Session::new();
        session.handle(detection(Event::GameFound { process_id: 7 }), 0);
        let reason = SkipReason::Spectating;
        session.handle(detection(Event::MatchSkipped { reason }), 10_000);

        let during = session.handle(Input::SignedOut(true), 60_000);
        assert!(shown(&during).is_empty());

        let queued = session.handle(detection(Event::Queueing), 110_000);
        assert_eq!(status_of(shown(&queued)[0]), &StatusView::SignedOut);
    }

    #[test]
    fn signing_in_takes_the_card_away() {
        let mut session = Session::new();
        session.handle(Input::SignedOut(true), 0);
        session.handle(detection(Event::GameFound { process_id: 7 }), 1_000);

        let signed_in = session.handle(Input::SignedOut(false), 3_000);

        assert!(signed_in.contains(&Effect::HideCards));
        assert_eq!(session.overlay_view(), None);
    }

    #[test]
    fn signing_out_closes_the_cards_and_signing_in_brings_the_next_ones() {
        let mut session = Session::new();
        start(&mut session, ranked_1v1(), 0);

        let signed_out = session.handle(Input::SignedOut(true), 1_000);
        assert!(signed_out.contains(&Effect::HideCards));
        assert!(signed_out.contains(&Effect::DropLobbyWork));

        session.handle(detection(Event::MatchEnded), 100_000);
        session.handle(Input::SignedOut(false), 110_000);
        let next = session.handle(started(ranked_1v1()), 120_000);
        assert_eq!(shown(&next).len(), 1);
        assert_eq!(lookups(&next).len(), 1);
    }

    #[test]
    fn retry_asks_again_now() {
        let cases = [
            (ApiFailure::Offline, FailureReason::Offline, true),
            (
                ApiFailure::RateLimited {
                    retry_after_seconds: None,
                },
                FailureReason::RateLimited,
                true,
            ),
            (
                ApiFailure::Unavailable {
                    retry_after_seconds: None,
                },
                FailureReason::Unavailable,
                true,
            ),
            (ApiFailure::InvalidAnswer, FailureReason::Rejected, true),
            (ApiFailure::Rejected, FailureReason::Rejected, false),
            (
                ApiFailure::UpdateRequired {
                    minimum_version: "0.2.0".to_string(),
                },
                FailureReason::UpdateRequired,
                false,
            ),
        ];

        for (failure, reason, can_retry) in cases {
            let mut session = Session::new();
            let lobby_id = start(&mut session, ranked_1v1(), 0);
            let description = format!("{failure:?}");

            let failed_effects = session.handle(failed(lobby_id, failure), 500);
            let card_failure = solo_failure(only_shown(&failed_effects));
            assert_eq!(card_failure.reason, reason, "{description}");
            assert_eq!(card_failure.can_retry, can_retry, "{description}");

            let retry = session.handle(Input::RetryClicked, 600);
            let expected_lookups = usize::from(can_retry);
            assert_eq!(lookups(&retry).len(), expected_lookups, "{description}");
        }
    }

    #[test]
    fn offline_is_reported_until_a_lookup_works() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);

        let offline = session.handle(failed(lobby_id, ApiFailure::Offline), 500);
        assert_eq!(session.status().service, ServiceStatus::Offline);
        assert!(offline.contains(&Effect::StatusChanged(Box::new(session.status().clone()))));

        session.handle(fired(lobby_id, Timer::LookUp), 1_500);
        let working = session.handle(answered(lobby_id, answer_for(&ranked_1v1())), 1_800);
        assert_eq!(session.status().service, ServiceStatus::Ok);
        assert!(working.contains(&Effect::StatusChanged(Box::new(session.status().clone()))));
    }

    #[test]
    fn shown_lobbies_are_remembered_newest_first_up_to_five() {
        let mut session = Session::new();

        for index in 0..6 {
            let brawlhalla_id = 100 + index;
            let now_ms = u64::from(index) * 60_000;
            start(
                &mut session,
                ranked_1v1_against(brawlhalla_id, "someone"),
                now_ms,
            );
            session.handle(detection(Event::MatchEnded), now_ms + 30_000);
        }

        let remembered: Vec<_> = session
            .status()
            .recent_matches
            .iter()
            .map(|recent| (recent.started_at_ms, recent.opponents[0].brawlhalla_id))
            .collect();
        let expected = vec![
            (300_000, 105),
            (240_000, 104),
            (180_000, 103),
            (120_000, 102),
            (60_000, 101),
        ];
        assert_eq!(remembered, expected);
        assert_eq!(MAX_RECENT_MATCHES, 5);
    }

    #[test]
    fn a_changed_preview_is_remembered_once() {
        let mut session = Session::new();
        start(&mut session, ranked_1v1(), 0);

        start(&mut session, ranked_1v1_against(KOA, "Koa"), 400);

        let remembered: Vec<_> = session
            .status()
            .recent_matches
            .iter()
            .map(|recent| recent.opponents[0].brawlhalla_id)
            .collect();
        assert_eq!(remembered, vec![KOA]);
    }

    #[test]
    fn an_answer_that_misses_an_opponent_shows_the_error_state() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_2v2(), 0);
        let mut answer = answer_for(&ranked_2v2());
        answer.teams[0].players.pop();

        let effects = session.handle(answered(lobby_id, answer), 700);

        let Card::Team { data, .. } = &only_shown(&effects).cards[0] else {
            panic!("expected a team card")
        };
        assert!(matches!(data, TeamData::Failed(_)), "{data:?}");
    }

    #[test]
    fn a_failed_refresh_keeps_the_first_answer() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        session.handle(
            answered(lobby_id, refreshing(answer_for(&ranked_1v1()))),
            500,
        );
        session.handle(fired(lobby_id, Timer::LookUp), 3_500);

        let effects = session.handle(failed(lobby_id, ApiFailure::Offline), 4_000);

        assert_eq!(timers(&effects), vec![]);
        assert!(matches!(
            solo_data(only_shown(&effects)),
            CardData::Ranked {
                is_refreshing: false,
                ..
            }
        ));
    }

    #[test]
    fn a_failed_card_is_drawn_the_way_the_page_expects() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let unavailable = ApiFailure::Unavailable {
            retry_after_seconds: Some(4),
        };

        let effects = session.handle(failed(lobby_id, unavailable), 0);

        let expected = view_fixture(
            include_str!("../../tests/fixtures/overlay-view-solo-failed.json"),
            lobby_id,
        );
        assert_eq!(as_json(only_shown(&effects)), expected);
    }

    #[test]
    fn a_retry_click_while_a_retry_waits_asks_only_once() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        let unavailable = ApiFailure::Unavailable {
            retry_after_seconds: None,
        };
        let first_failure = session.handle(failed(lobby_id, unavailable.clone()), 0);
        assert_eq!(timers(&first_failure), vec![(Timer::LookUp, 1_000)]);

        let click = session.handle(Input::RetryClicked, 200);
        assert_eq!(lookups(&click).len(), 1);
        assert_eq!(
            session.handle(Input::RetryClicked, 250),
            vec![],
            "already asking"
        );

        let second_failure = session.handle(failed(lobby_id, unavailable), 300);
        assert_eq!(timers(&second_failure), vec![(Timer::LookUp, 2_000)]);

        let early_timer = session.handle(fired(lobby_id, Timer::LookUp), 1_000);
        assert_eq!(early_timer, vec![], "the first timer is not due anymore");
        let unasked_answer = session.handle(answered(lobby_id, answer_for(&ranked_1v1())), 1_100);
        assert_eq!(unasked_answer, vec![], "nothing was asked");

        let due_timer = session.handle(fired(lobby_id, Timer::LookUp), 2_300);
        assert_eq!(lookups(&due_timer).len(), 1);
    }

    #[test]
    fn a_click_that_lands_after_the_cards_hid_does_nothing() {
        let mut session = Session::new();
        let lobby_id = start(&mut session, ranked_1v1(), 0);
        session.handle(fired(lobby_id, Timer::HideCards), 12_000);

        let click = session.handle(clicked(SHINIGAMI), 13_000);
        assert_eq!(click, vec![]);
        assert_eq!(session.overlay_view(), None);

        let ended = session.handle(detection(Event::MatchEnded), 200_000);
        assert_eq!(opened(&ended), Vec::<String>::new());
    }

    #[test]
    fn a_changed_preview_that_is_not_shown_is_forgotten() {
        let mut session = Session::new();
        start(&mut session, ranked_1v1(), 0);
        let no_local_player = vec![
            player(KOA, "Koa", 1, "Ada"),
            player(SHINIGAMI, "Shinigami", 2, "Hattori"),
        ];

        let effects = session.handle(
            started(snapshot(MatchType::Ranked1v1, no_local_player)),
            400,
        );

        assert_eq!(effects[..2], [Effect::HideCards, Effect::DropLobbyWork]);
        assert_eq!(session.status().recent_matches, vec![]);
    }

    #[test]
    fn the_status_serializes_as_the_ui_reads_it() {
        let idle = Session::new();
        assert_eq!(
            as_json(idle.status()),
            fixture(include_str!("../../tests/fixtures/app-status-idle.json"))
        );

        let mut ready = Session::new();
        let ready_event = Event::Ready {
            local_brawlhalla_id: 1,
            game_version: "11.00.36258".to_string(),
        };
        let two_vs_two = snapshot(
            MatchType::Ranked2v2,
            vec![
                local_player(),
                party_mate(),
                player(KOA, "Koa", 2, "Ada"),
                player(RIMELIGHT, "rimelight", 2, "Lucien"),
            ],
        );
        let moonfall = Player {
            name: "moonfall".to_string(),
            ..ranked_local_player(2112, 312)
        };
        let won_against_shinigami = MatchResult {
            rating: Change {
                before: 2112,
                after: 2130,
            },
            tier: Change {
                before: 31,
                after: 31,
            },
            team: None,
        };
        ready.handle(detection(Event::GameFound { process_id: 4242 }), 0);
        ready.handle(detection(ready_event), 1_000);
        start(&mut ready, two_vs_two, 600_000);
        ready.handle(detection(Event::MatchEnded), 900_000);
        start(
            &mut ready,
            with_local_player(ranked_1v1(), moonfall),
            1_800_000,
        );
        let start_sample = usage_sample(1_800_000, &[(100, 5_000), (200, 12_000)], &[]);
        ready.handle(sampled(UsagePoint::MatchStart, start_sample), 1_800_000);
        ready.handle(detection(Event::MatchEnded), 2_000_000);
        let end_sample = usage_sample(
            2_000_000,
            &[(100, 5_120), (200, 12_170)],
            &[(100, 41 * MB), (200, 51 * MB)],
        );
        ready.handle(sampled(UsagePoint::MatchEnd, end_sample), 2_000_000);
        ready.handle(
            detection(Event::MatchResult(won_against_shinigami)),
            2_001_000,
        );
        assert_eq!(
            as_json(ready.status()),
            fixture(include_str!("../../tests/fixtures/app-status-ready.json"))
        );

        let mut unsupported = Session::new();
        let unsupported_event = Event::Unsupported {
            game_version: Some("11.01.36258".to_string()),
            reason: UnsupportedReason::MissingRole("lobby".to_string()),
        };
        unsupported.handle(detection(Event::GameFound { process_id: 4242 }), 0);
        unsupported.handle(detection(unsupported_event), 1_000);
        let expected = fixture(include_str!(
            "../../tests/fixtures/app-status-unsupported.json"
        ));
        assert_eq!(as_json(unsupported.status()), expected);
    }

    fn listed(valhallans: Valhallans) -> Input {
        Input::ValhallansRead(Some(valhallans))
    }

    fn ready() -> Input {
        detection(Event::Ready {
            local_brawlhalla_id: 1,
            game_version: "11.02.96325".to_string(),
        })
    }

    fn list_reads(effects: &[Effect]) -> usize {
        effects
            .iter()
            .filter(|effect| matches!(effect, Effect::ReadValhallans))
            .count()
    }

    #[test]
    fn the_valhallan_list_is_read_at_a_queue_and_at_most_once_an_hour() {
        const HOUR_MS: u64 = 3_600_000;
        let mut session = Session::new();
        let mut reads_at = |input: Input, now_ms: u64| list_reads(&session.handle(input, now_ms));

        // the app can start during a match, which detection doesn't tell
        assert_eq!(reads_at(ready(), 0), 0);
        assert_eq!(reads_at(detection(Event::Queueing), 1_000), 1);
        assert_eq!(reads_at(listed(Valhallans::default()), 1_200), 0);
        assert_eq!(reads_at(detection(Event::Queueing), HOUR_MS), 0);
        assert_eq!(reads_at(started(ranked_1v1()), HOUR_MS + 1_000), 0);
        assert_eq!(reads_at(detection(Event::Queueing), HOUR_MS + 1_000), 1);
    }

    #[test]
    fn a_failed_read_keeps_the_list_and_asks_again_at_the_next_queue() {
        let mut session = Session::new();
        session.handle(detection(Event::Queueing), 0);
        session.handle(listed(one_vs_one_list(SHINIGAMI)), 200);
        session.handle(detection(Event::Queueing), VALHALLANS_KEPT_MS);
        session.handle(Input::ValhallansRead(None), VALHALLANS_KEPT_MS + 200);

        let retry = session.handle(detection(Event::Queueing), VALHALLANS_KEPT_MS + 9_000);
        let lobby = session.handle(started(ranked_1v1()), VALHALLANS_KEPT_MS + 10_000);

        assert_eq!(list_reads(&retry), 1);
        assert_eq!(solo_known(only_shown(&lobby)), Some(true));
    }

    fn one_vs_one_list(brawlhalla_id: u32) -> Valhallans {
        Valhallans {
            one_vs_one: HashSet::from([brawlhalla_id]),
            ..Valhallans::default()
        }
    }

    fn solo_known(view: &OverlayView) -> Option<bool> {
        match &view.cards[0] {
            Card::Solo { known, .. } => known.map(|known| known.is_valhallan),
            other => panic!("expected a solo card, got {other:?}"),
        }
    }

    #[test]
    fn a_2v2_marks_the_valhallans_of_that_mode_before_the_lookup() {
        let mut session = Session::new();
        let mut lobby = ranked_2v2();
        lobby.players[1] = with_personal_rating(player(3, "random", 1, "Ember"), 2210);
        session.handle(
            listed(Valhallans {
                one_vs_one: HashSet::from([SHINIGAMI]),
                teams: HashSet::from([Team::of(TIDECALLER, 77)]),
                solo_queue: HashSet::from([3]),
            }),
            0,
        );

        let effects = session.handle(started(lobby), 1_000);

        let cards = &only_shown(&effects).cards;
        let Card::Team { players, .. } = &cards[0] else {
            panic!("expected a team card, got {:?}", cards[0]);
        };
        let opponents: Vec<Option<bool>> = players
            .iter()
            .map(|player| player.known.map(|known| known.is_valhallan))
            .collect();
        assert_eq!(opponents, vec![Some(false), Some(true)]);
        assert!(matches!(
            cards[1],
            Card::Teammate {
                known: Some(Known {
                    is_valhallan: true,
                    ..
                }),
                ..
            }
        ));
    }

    #[test]
    fn the_own_rank_is_valhallan_in_the_window_and_on_the_result() {
        let mut session = Session::new();
        session.handle(listed(one_vs_one_list(1)), 0);
        let lobby = with_local_player(ranked_1v1(), ranked_local_player(2290, 312));
        start(&mut session, lobby, 1_000);
        session.handle(detection(Event::MatchEnded), 200_000);

        let result = Event::MatchResult(at_diamond(2290, 2304));
        let effects = session.handle(detection(result), 201_000);

        assert!(session.status().you.as_ref().unwrap().is_valhallan);
        assert_eq!(
            post_match(only_shown(&effects)).tier.as_deref(),
            Some("Valhallan")
        );
    }

    fn at_diamond(before: u32, after: u32) -> MatchResult {
        MatchResult {
            rating: Change { before, after },
            tier: Change {
                before: 31,
                after: 31,
            },
            team: None,
        }
    }

    #[test]
    fn a_list_that_arrives_after_the_cards_marks_them_and_the_window() {
        let mut session = Session::new();
        let lobby = with_local_player(ranked_1v1(), ranked_local_player(2290, 312));
        let lobby_id = start(&mut session, lobby.clone(), 0);
        session.handle(answered(lobby_id, answer_for(&lobby)), 100);
        let mut both = one_vs_one_list(SHINIGAMI);
        both.one_vs_one.insert(1);

        let first = session.handle(listed(both.clone()), 300);
        let again = session.handle(listed(both), 400);

        assert_eq!(solo_known(only_shown(&first)), Some(true));
        assert!(matches!(
            only_shown(&first).cards[0],
            Card::Solo {
                data: CardData::Ranked { .. },
                ..
            }
        ));
        assert!(session.status().you.as_ref().unwrap().is_valhallan);
        assert_eq!(shown(&again).len(), 0);
    }

    #[test]
    fn a_list_that_arrives_during_the_match_shows_nothing_until_the_result() {
        let mut session = Session::new();
        let lobby = with_local_player(ranked_1v1(), ranked_local_player(2290, 312));
        let lobby_id = start(&mut session, lobby, 0);
        session.handle(fired(lobby_id, Timer::HideCards), CARDS_VISIBLE_MS);

        let read = session.handle(listed(one_vs_one_list(1)), 13_000);
        session.handle(detection(Event::MatchEnded), 200_000);
        let result = Event::MatchResult(at_diamond(2290, 2304));
        let effects = session.handle(detection(result), 201_000);

        assert_eq!(shown(&read).len(), 0);
        assert_eq!(
            post_match(only_shown(&effects)).tier.as_deref(),
            Some("Valhallan")
        );
    }

    #[test]
    fn a_2v2_result_is_valhallan_by_the_pair_that_played() {
        let tier_with = |mate: u32| {
            let mut session = Session::new();
            let lists = Valhallans {
                one_vs_one: HashSet::from([1]),
                teams: HashSet::from([Team::of(1, mate)]),
                ..Valhallans::default()
            };
            session.handle(listed(lists), 0);
            start(&mut session, ranked_2v2(), 1_000);
            session.handle(detection(Event::MatchEnded), 200_000);

            let personal = at_diamond(2100, 2110);
            let team = TeamResult {
                rating: Change {
                    before: 2290,
                    after: 2304,
                },
                tier: personal.tier,
            };
            let result = MatchResult {
                team: Some(team),
                ..personal
            };
            let effects = session.handle(detection(Event::MatchResult(result)), 201_000);

            post_match(only_shown(&effects)).tier.clone()
        };

        assert_eq!(tier_with(2).as_deref(), Some("Valhallan"));
        assert_eq!(tier_with(77).as_deref(), Some("Diamond"));
    }

    #[test]
    fn a_random_teammate_goes_by_the_solo_queue_and_not_by_their_usual_team() {
        let mut session = Session::new();
        let mut lobby = ranked_2v2();
        lobby.players[1] = with_personal_rating(player(3, "random", 1, "Ember"), 2210);
        let lists = Valhallans {
            teams: HashSet::from([Team::of(3, 77)]),
            ..Valhallans::default()
        };
        session.handle(listed(lists), 0);

        let effects = session.handle(started(lobby), 1_000);

        assert!(matches!(
            only_shown(&effects).cards[1],
            Card::Teammate {
                known: Some(Known {
                    is_valhallan: false,
                    ..
                }),
                ..
            }
        ));
    }

    fn won_1v1() -> Input {
        detection(Event::MatchResult(MatchResult {
            rating: Change {
                before: 1652,
                after: 1667,
            },
            tier: Change {
                before: 24,
                after: 24,
            },
            team: None,
        }))
    }

    fn post_match(view: &OverlayView) -> &PostMatchCard {
        match &view.cards[..] {
            [Card::PostMatch(card)] => card,
            other => panic!("expected a post-match card, got {other:?}"),
        }
    }

    /// a ranked 1v1 shown, played and ended, waiting for its result
    fn ended_match(session: &mut Session) {
        let lobby_id = start(session, ranked_1v1(), 0);
        session.handle(fired(lobby_id, Timer::HideCards), 12_000);
        session.handle(detection(Event::MatchEnded), 200_000);
    }

    #[test]
    fn the_result_shows_the_post_match_card_against_the_match_opponents() {
        let mut session = Session::new();
        ended_match(&mut session);

        let effects = session.handle(won_1v1(), 201_000);

        let card = post_match(only_shown(&effects));
        assert!(card.is_win);
        assert_eq!(card.rating, 1667);
        assert_eq!(card.rating_change, 15);
        assert_eq!(card.opponents[0].brawlhalla_id, SHINIGAMI);
        assert_eq!(timers(&effects), vec![(Timer::HideCards, 10_000)]);
    }

    #[test]
    fn the_result_fills_in_the_recent_match() {
        let mut session = Session::new();
        ended_match(&mut session);

        session.handle(won_1v1(), 201_000);

        let recent_match = &session.status().recent_matches[0];
        assert_eq!(recent_match.is_win, Some(true));
        assert_eq!(recent_match.rating_change, Some(15));
    }

    #[test]
    fn the_post_match_card_hides_after_its_time_or_on_the_next_queue() {
        let mut timed = Session::new();
        ended_match(&mut timed);
        let lobby_id = only_shown(&timed.handle(won_1v1(), 201_000)).lobby_id;

        let effects = timed.handle(fired(lobby_id, Timer::HideCards), 211_000);
        assert_eq!(effects, vec![Effect::HideCards]);
        assert!(timed.overlay_view().is_none());

        let mut queued = Session::new();
        ended_match(&mut queued);
        queued.handle(won_1v1(), 201_000);

        let effects = queued.handle(detection(Event::Queueing), 203_000);
        assert!(effects.contains(&Effect::HideCards));
    }

    #[test]
    fn a_result_without_shown_cards_shows_nothing() {
        let mut session = Session::new();
        session.handle(detection(Event::MatchEnded), 200_000);

        let effects = session.handle(won_1v1(), 201_000);

        assert_eq!(effects, vec![]);
    }

    #[test]
    fn a_result_comes_once_per_match() {
        let mut session = Session::new();
        ended_match(&mut session);
        session.handle(won_1v1(), 201_000);
        session.handle(detection(Event::Queueing), 203_000);

        let effects = session.handle(won_1v1(), 204_000);

        assert_eq!(effects, vec![]);
    }

    #[test]
    fn a_paused_overlay_keeps_the_result_for_the_main_window_only() {
        let mut session = Session::new();
        ended_match(&mut session);
        session.handle(Input::OverlayPaused(true), 200_500);

        let effects = session.handle(won_1v1(), 201_000);

        assert!(shown(&effects).is_empty());
        assert_eq!(session.status().recent_matches[0].is_win, Some(true));
    }

    fn ranked_local_player(rating: u32, games: u32) -> Player {
        Player {
            ranked: Some(RankedStanding { rating, games }),
            ..local_player()
        }
    }

    fn own_standing(rating: u32, games: u32) -> OwnStanding {
        OwnStanding {
            name: "me".to_string(),
            legend: Some("Bodvar".to_string()),
            rating,
            games,
            brawlhalla_id: 1,
            is_valhallan: false,
            recent_results: Vec::new(),
        }
    }

    fn won_at(at_ms: u64, rating_change: i32) -> OwnResult {
        OwnResult {
            at_ms,
            is_win: true,
            rating_change,
        }
    }

    fn with_results(standing: OwnStanding, recent_results: Vec<OwnResult>) -> OwnStanding {
        OwnStanding {
            recent_results,
            ..standing
        }
    }

    /// a ranked 1v1 started, ended and its result read, all at the given time
    fn play_own_1v1(session: &mut Session, at_ms: u64) {
        let lobby = with_local_player(ranked_1v1(), ranked_local_player(1652, 40));

        session.handle(started(lobby), at_ms);
        session.handle(detection(Event::MatchEnded), at_ms);
        session.handle(won_1v1(), at_ms);
    }

    fn own_results(session: &Session) -> Vec<OwnResult> {
        session
            .status()
            .you
            .as_ref()
            .map(|you| you.recent_results.clone())
            .unwrap_or_default()
    }

    fn with_local_player(mut snapshot: MatchSnapshot, local: Player) -> MatchSnapshot {
        snapshot.players.retain(|player| !player.is_local);
        snapshot.players.insert(0, local);

        snapshot
    }

    #[test]
    fn the_own_standing_comes_from_a_ranked_1v1_only() {
        let ranked_me = ranked_local_player(1652, 40);
        let two_local_players = {
            let mut lobby = with_local_player(ranked_1v1(), ranked_me.clone());
            lobby.players.push(Player {
                is_local: true,
                ..player(3, "also me", 1, "Ember")
            });
            lobby
        };
        let cases = [
            (
                "ranked 1v1",
                with_local_player(ranked_1v1(), ranked_me.clone()),
                Some(own_standing(1652, 40)),
            ),
            ("no ranked data", ranked_1v1(), None),
            (
                "ranked 2v2",
                with_local_player(ranked_2v2(), ranked_me.clone()),
                None,
            ),
            (
                "custom room",
                snapshot(
                    MatchType::Custom,
                    vec![ranked_me.clone(), player(SHINIGAMI, "Shinigami", 2, "Ada")],
                ),
                None,
            ),
            ("two local players", two_local_players, None),
        ];

        for (name, lobby, expected) in cases {
            let mut session = Session::new();

            session.handle(started(lobby), 0);

            assert_eq!(session.status().you, expected, "{name}");
        }
    }

    #[test]
    fn a_ranked_1v1_result_moves_the_own_elo_and_counts_the_game() {
        let mut session = Session::new();
        let lobby_id = start(
            &mut session,
            with_local_player(ranked_1v1(), ranked_local_player(1652, 40)),
            0,
        );
        session.handle(fired(lobby_id, Timer::HideCards), 12_000);
        session.handle(detection(Event::MatchEnded), 200_000);

        let effects = session.handle(won_1v1(), 201_000);

        let expected = with_results(own_standing(1667, 41), vec![won_at(201_000, 15)]);
        assert_eq!(session.status().you, Some(expected));
        assert!(effects.contains(&Effect::StatusChanged(Box::new(session.status().clone()))));
    }

    #[test]
    fn only_the_result_of_the_own_ranked_1v1_moves_the_own_elo() {
        let ranked_me = ranked_local_player(1652, 40);
        let cases = [
            (
                "after a 2v2",
                Some(with_local_player(ranked_2v2(), ranked_me.clone())),
                None,
            ),
            ("after a queue", None, Some(Event::Queueing)),
            ("after the game closed", None, Some(Event::GameClosed)),
        ];

        for (name, next_match, event_before_result) in cases {
            let mut session = Session::new();
            session.handle(
                started(with_local_player(ranked_1v1(), ranked_me.clone())),
                0,
            );
            if let Some(next_match) = next_match {
                session.handle(started(next_match), 300_000);
            }
            if let Some(event) = event_before_result {
                session.handle(detection(event), 300_000);
            }

            session.handle(won_1v1(), 400_000);

            assert_eq!(session.status().you, Some(own_standing(1652, 40)), "{name}");
        }
    }

    #[test]
    fn a_1v1_played_while_the_overlay_is_paused_still_counts() {
        let mut session = Session::new();
        session.handle(Input::OverlayPaused(true), 0);

        session.handle(
            started(with_local_player(
                ranked_1v1(),
                ranked_local_player(1652, 40),
            )),
            1_000,
        );
        session.handle(detection(Event::MatchEnded), 200_000);
        session.handle(won_1v1(), 201_000);

        let expected = with_results(own_standing(1667, 41), vec![won_at(201_000, 15)]);
        assert_eq!(session.status().you, Some(expected));
        assert!(session.status().recent_matches.is_empty());
    }

    #[test]
    fn every_ranked_1v1_result_of_a_long_day_is_counted() {
        let mut session = Session::new();
        let played_at_ms: Vec<u64> = (0..8).map(|index| index * 600_000).collect();

        for at_ms in &played_at_ms {
            play_own_1v1(&mut session, *at_ms);
        }

        let expected: Vec<OwnResult> = played_at_ms
            .iter()
            .map(|at_ms| won_at(*at_ms, 15))
            .collect();
        assert_eq!(own_results(&session), expected);
        assert_eq!(session.status().recent_matches.len(), MAX_RECENT_MATCHES);
    }

    #[test]
    fn a_2v2_result_is_not_counted() {
        let mut session = Session::new();
        play_own_1v1(&mut session, 0);
        let two_vs_two = with_local_player(ranked_2v2(), ranked_local_player(1652, 40));

        session.handle(started(two_vs_two), 600_000);
        session.handle(detection(Event::MatchEnded), 900_000);
        session.handle(won_1v1(), 901_000);

        assert_eq!(own_results(&session), vec![won_at(0, 15)]);
    }

    #[test]
    fn results_older_than_a_day_and_a_half_are_dropped() {
        let mut session = Session::new();
        let next_day_ms = OWN_RESULTS_KEPT_MS + 1;
        play_own_1v1(&mut session, 0);
        play_own_1v1(&mut session, 1_000);

        play_own_1v1(&mut session, next_day_ms);

        assert_eq!(
            own_results(&session),
            vec![won_at(1_000, 15), won_at(next_day_ms, 15)]
        );
    }

    const LOGICAL_CORES: u32 = 8;
    const MB: u64 = 1024 * 1024;

    fn usage_sample(
        at_ms: u64,
        cpu_ms: &[(u32, u64)],
        private_bytes: &[(u32, u64)],
    ) -> ProcessTreeSample {
        ProcessTreeSample {
            cpu_ms_by_pid: HashMap::from_iter(cpu_ms.iter().copied()),
            private_bytes_by_pid: HashMap::from_iter(private_bytes.iter().copied()),
            at_ms,
        }
    }

    fn sampled(point: UsagePoint, sample: ProcessTreeSample) -> Input {
        Input::UsageSampled {
            point,
            sample: Some(sample),
            logical_cores: LOGICAL_CORES,
        }
    }

    fn not_sampled(point: UsagePoint) -> Input {
        Input::UsageSampled {
            point,
            sample: None,
            logical_cores: LOGICAL_CORES,
        }
    }

    fn usage_samples(effects: &[Effect]) -> Vec<UsagePoint> {
        effects
            .iter()
            .filter_map(|effect| match effect {
                Effect::SampleUsage(point) => Some(*point),
                _ => None,
            })
            .collect()
    }

    fn reported(effects: &[Effect]) -> Vec<&MatchUsage> {
        effects
            .iter()
            .filter_map(|effect| match effect {
                Effect::ReportMatchUsage(usage) => Some(usage),
                _ => None,
            })
            .collect()
    }

    /// a lobby shown and its start read, as the runner does on windows; returns the lobby id
    fn start_measured(session: &mut Session, snapshot: MatchSnapshot, at_ms: u64) -> u64 {
        let lobby_id = start(session, snapshot, at_ms);
        let start_sample = usage_sample(at_ms, &[(100, 5_000)], &[(100, 92 * MB)]);
        session.handle(sampled(UsagePoint::MatchStart, start_sample), at_ms);

        lobby_id
    }

    /// ends the match and hands back the end reading; returns what the app used
    fn end_measured(session: &mut Session, at_ms: u64) -> Option<MatchUsage> {
        let ended = session.handle(detection(Event::MatchEnded), at_ms);
        assert_eq!(usage_samples(&ended), vec![UsagePoint::MatchEnd]);

        let end_sample = usage_sample(at_ms, &[(100, 5_040)], &[(100, 92 * MB)]);
        let measured = session.handle(sampled(UsagePoint::MatchEnd, end_sample), at_ms);

        reported(&measured).first().copied().cloned()
    }

    #[test]
    fn a_match_is_measured_from_its_loading_screen_to_its_end() {
        let mut session = Session::new();

        let started_effects = session.handle(started(ranked_1v1()), 1_000);
        assert_eq!(
            started_effects[0],
            Effect::SampleUsage(UsagePoint::MatchStart),
            "read before the app does anything for the match"
        );
        let start_sample = usage_sample(1_000, &[(100, 5_000)], &[(100, 92 * MB)]);
        session.handle(sampled(UsagePoint::MatchStart, start_sample), 1_000);

        let ended = session.handle(detection(Event::MatchEnded), 183_000);
        assert_eq!(usage_samples(&ended), vec![UsagePoint::MatchEnd]);

        let end_sample = usage_sample(183_000, &[(100, 5_040)], &[(100, 92 * MB)]);
        let measured = session.handle(sampled(UsagePoint::MatchEnd, end_sample), 183_000);

        let usage = MatchUsage {
            cpu_ms: 40,
            cpu_percent: 4_000.0 / (182_000.0 * 8.0),
            ram_mb: 92,
            request_count: 1,
            duration_ms: 182_000,
        };
        assert_eq!(reported(&measured), vec![&usage]);
        assert_eq!(session.status().last_match_usage, Some(usage));
        assert!(measured.contains(&Effect::StatusChanged(Box::new(session.status().clone()))));
    }

    #[test]
    fn nothing_is_read_while_the_match_runs() {
        let mut session = Session::new();
        let lobby_id = start_measured(&mut session, ranked_1v1(), 0);
        session.handle(failed(lobby_id, ApiFailure::Offline), 500);

        let inputs = [
            fired(lobby_id, Timer::HideCards),
            fired(lobby_id, Timer::LookUp),
            Input::RetryClicked,
            Input::OverlayPaused(true),
        ];

        for input in inputs {
            let description = format!("{input:?}");
            let effects = session.handle(input, 12_000);

            assert_eq!(usage_samples(&effects), vec![], "{description}");
        }
    }

    fn answer_refreshing(session: &mut Session, lobby_id: u64) {
        let refreshing_answer = refreshing(answer_for(&ranked_1v1()));

        session.handle(answered(lobby_id, refreshing_answer.clone()), 500);
        session.handle(fired(lobby_id, Timer::LookUp), 2_000);
        session.handle(answered(lobby_id, refreshing_answer), 2_500);
    }

    fn fail_twice_then_answer(session: &mut Session, lobby_id: u64) {
        let unavailable = ApiFailure::Unavailable {
            retry_after_seconds: None,
        };

        session.handle(failed(lobby_id, unavailable.clone()), 500);
        session.handle(fired(lobby_id, Timer::LookUp), 1_500);
        session.handle(failed(lobby_id, unavailable), 1_800);
        session.handle(fired(lobby_id, Timer::LookUp), 3_800);
        session.handle(answered(lobby_id, answer_for(&ranked_1v1())), 4_000);
    }

    fn click_retry(session: &mut Session, lobby_id: u64) {
        session.handle(failed(lobby_id, ApiFailure::Offline), 500);
        session.handle(Input::RetryClicked, 700);
    }

    fn change_the_preview(session: &mut Session, _lobby_id: u64) {
        start(session, ranked_1v1_against(KOA, "Koa"), 400);
    }

    /// what happens in a lobby between its start and the end of the match
    type LobbyPlay = fn(&mut Session, u64);

    #[test]
    fn every_lookup_of_the_match_is_counted() {
        let cases: [(&str, LobbyPlay, u32); 5] = [
            ("the first ask", |_, _| {}, 1),
            ("a refresh asked once more", answer_refreshing, 2),
            ("two retries", fail_twice_then_answer, 3),
            ("a retry clicked", click_retry, 2),
            (
                "a changed preview asks for the new lobby",
                change_the_preview,
                2,
            ),
        ];

        for (description, play, request_count) in cases {
            let mut session = Session::new();
            let lobby_id = start_measured(&mut session, ranked_1v1(), 0);

            play(&mut session, lobby_id);
            let usage = end_measured(&mut session, 180_000);

            let counted = usage.map(|usage| usage.request_count);
            assert_eq!(counted, Some(request_count), "{description}");
        }
    }

    #[test]
    fn a_changed_preview_keeps_the_reading_of_the_first() {
        let mut session = Session::new();
        start_measured(&mut session, ranked_1v1(), 0);

        let changed = session.handle(started(ranked_1v1_against(KOA, "Koa")), 400);

        assert_eq!(usage_samples(&changed), vec![]);
        let usage = end_measured(&mut session, 180_000);
        assert_eq!(usage.map(|usage| usage.duration_ms), Some(180_000));
    }

    #[test]
    fn a_match_without_cards_is_still_measured() {
        let mut session = Session::new();
        session.handle(Input::OverlayPaused(true), 0);

        let effects = session.handle(started(ranked_1v1()), 1_000);
        assert_eq!(usage_samples(&effects), vec![UsagePoint::MatchStart]);
        let start_sample = usage_sample(1_000, &[(100, 5_000)], &[]);
        session.handle(sampled(UsagePoint::MatchStart, start_sample), 1_000);

        let usage = end_measured(&mut session, 181_000);
        assert_eq!(usage.map(|usage| usage.request_count), Some(0));
    }

    #[test]
    fn a_match_left_without_an_end_records_nothing() {
        let leaving_events = [
            Event::Queueing,
            Event::MatchSkipped {
                reason: SkipReason::Spectating,
            },
            Event::GameClosed,
        ];

        for event in leaving_events {
            let mut session = Session::new();
            start_measured(&mut session, ranked_1v1(), 0);
            let description = format!("{event:?}");

            let left = session.handle(detection(event), 60_000);
            let ended = session.handle(detection(Event::MatchEnded), 61_000);
            let late_sample = usage_sample(61_000, &[(100, 5_040)], &[]);
            let late = session.handle(sampled(UsagePoint::MatchEnd, late_sample), 61_000);

            assert_eq!(usage_samples(&left), vec![], "{description}");
            assert_eq!(usage_samples(&ended), vec![], "{description}");
            assert_eq!(reported(&late), Vec::<&MatchUsage>::new(), "{description}");
            assert_eq!(session.status().last_match_usage, None, "{description}");
        }
    }

    #[test]
    fn the_result_ends_the_match_only_when_its_end_was_missed() {
        let mut missed_end = Session::new();
        start_measured(&mut missed_end, ranked_1v1(), 0);
        let result = missed_end.handle(won_1v1(), 180_000);
        assert_eq!(usage_samples(&result), vec![UsagePoint::MatchEnd]);

        let mut seen_end = Session::new();
        start_measured(&mut seen_end, ranked_1v1(), 0);
        end_measured(&mut seen_end, 180_000);
        let result = seen_end.handle(won_1v1(), 181_000);
        assert_eq!(usage_samples(&result), vec![]);
    }

    #[test]
    fn a_failed_end_reading_closes_the_match() {
        let mut session = Session::new();
        start_measured(&mut session, ranked_1v1(), 0);
        session.handle(detection(Event::MatchEnded), 180_000);

        let failed_end = session.handle(not_sampled(UsagePoint::MatchEnd), 180_000);
        let result = session.handle(won_1v1(), 181_000);

        assert_eq!(reported(&failed_end), Vec::<&MatchUsage>::new());
        assert_eq!(
            usage_samples(&result),
            vec![],
            "the result reads nothing more"
        );
        assert_eq!(session.status().last_match_usage, None);
    }

    #[test]
    fn a_match_whose_start_was_not_read_reads_nothing_at_its_end() {
        let mut session = Session::new();
        start(&mut session, ranked_1v1(), 0);

        let ended = session.handle(detection(Event::MatchEnded), 180_000);
        let result = session.handle(won_1v1(), 181_000);

        assert_eq!(usage_samples(&ended), vec![]);
        assert_eq!(usage_samples(&result), vec![]);
    }

    #[test]
    fn the_next_match_replaces_the_last_usage() {
        let mut session = Session::new();
        start_measured(&mut session, ranked_1v1(), 0);
        end_measured(&mut session, 180_000);

        start_measured(&mut session, ranked_1v1_against(KOA, "Koa"), 300_000);
        let usage = end_measured(&mut session, 400_000);

        assert_eq!(usage.as_ref().map(|usage| usage.duration_ms), Some(100_000));
        assert_eq!(session.status().last_match_usage, usage);
    }
}
