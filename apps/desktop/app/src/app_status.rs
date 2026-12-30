//! what the main window and the tray show about the game, detection, the service and updates

use brawltome_detection::{MatchResult, MatchSnapshot, MatchType};
use serde::Serialize;

use crate::match_usage::MatchUsage;
use crate::overlay_view::{LobbyOpponents, PlayerHead};
use crate::post_match::{is_win, signed_change};
use crate::valhallans::Valhallans;

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum GameStatus {
    #[default]
    NotRunning,
    Running {
        game_version: Option<String>,
    },
}

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum DetectionStatus {
    #[default]
    Waiting,
    Starting,
    Ready,
    /// the patch reads fine, but nobody is signed in to the game yet, or its data can't be found
    AccountNotFound,
    Unsupported {
        message: String,
    },
}

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ServiceStatus {
    #[default]
    Ok,
    Offline,
    Unavailable,
    UpdateRequired {
        minimum_version: String,
    },
}

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum UpdateStatus {
    #[default]
    Idle,
    Downloading {
        version: String,
    },
    ReadyWhenGameCloses {
        version: String,
    },
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RecentMatch {
    pub started_at_ms: u64,
    pub opponents: Vec<PlayerHead>,
    /// none until the app reads how a match ended
    pub is_win: Option<bool>,
    pub rating_change: Option<i32>,
}

/// how long a ranked 1v1 result is kept: long enough that every result of the local day is still there
pub const OWN_RESULTS_KEPT_MS: u64 = 36 * 60 * 60 * 1_000;

/// the local player's 1v1 standing as the game's memory gives it; the page derives the tier from it
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OwnStanding {
    #[serde(skip)]
    pub brawlhalla_id: u32,
    pub name: String,
    pub legend: Option<String>,
    pub rating: u32,
    pub games: u32,
    /// from the official boards; the page only says it while the elo is a Diamond one
    pub is_valhallan: bool,
    /// the ranked 1v1 results of this run, oldest first; the page adds up the ones of today
    pub recent_results: Vec<OwnResult>,
}

/// one ranked 1v1 result; at_ms is on the same clock as RecentMatch::started_at_ms
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OwnResult {
    pub at_ms: u64,
    pub is_win: bool,
    pub rating_change: i32,
}

impl OwnStanding {
    /// the local player of a ranked 1v1 that reads cleanly; none for any other lobby
    pub fn read(snapshot: &MatchSnapshot, valhallans: &Valhallans) -> Option<Self> {
        if snapshot.match_type != MatchType::Ranked1v1 {
            return None;
        }

        // the same rule as the cards: a lobby that doesn't read cleanly gives nothing
        LobbyOpponents::read(snapshot, valhallans)?;
        let local_player = snapshot.players.iter().find(|player| player.is_local)?;
        let ranked = local_player.ranked.as_ref()?;

        Some(Self {
            brawlhalla_id: local_player.brawlhalla_id,
            name: local_player.name.clone(),
            legend: local_player.legend.clone(),
            rating: ranked.rating,
            games: ranked.games,
            is_valhallan: valhallans.lists_own_side(snapshot),
            recent_results: Vec::new(),
        })
    }

    /// the results screen of a ranked 1v1 gives the elo after it
    pub fn apply_result(&mut self, result: &MatchResult, now_ms: u64) {
        self.rating = result.rating.after;
        self.games += 1;
        self.recent_results.push(OwnResult {
            at_ms: now_ms,
            is_win: is_win(result),
            rating_change: signed_change(result.rating),
        });

        // a result this old can't fall on today any more
        self.recent_results
            .retain(|own_result| now_ms.saturating_sub(own_result.at_ms) <= OWN_RESULTS_KEPT_MS);
    }
}

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AppStatus {
    pub game: GameStatus,
    pub detection: DetectionStatus,
    pub service: ServiceStatus,
    pub update: UpdateStatus,
    pub is_overlay_paused: bool,
    /// the overlay stays off without a BrawlTome account; the page reads the account itself
    #[serde(skip)]
    pub is_signed_out: bool,
    /// also one the app has no cards for
    pub is_match_running: bool,
    #[serde(skip)]
    pub is_match_loading: bool,
    /// none until the first ranked 1v1 of this run
    pub you: Option<OwnStanding>,
    pub recent_matches: Vec<RecentMatch>,
    /// none until a match of this run is measured, which only windows can
    pub last_match_usage: Option<MatchUsage>,
}

impl AppStatus {
    /// whether the app may do something heavier by itself. no while it can't tell: a game it can't read may be in a
    /// match
    pub fn is_free_for_work(&self) -> bool {
        if self.game == GameStatus::NotRunning {
            return true;
        }

        self.detection == DetectionStatus::Ready && !self.is_match_loading && !self.is_match_running
    }

    /// whether a lobby gets its cards and a match its result
    pub fn is_overlay_on(&self) -> bool {
        !self.is_overlay_paused && !self.is_signed_out
    }
}

/// "Patch 11.01 isn't supported yet" for game version 11.01.36258
pub fn unsupported_message(game_version: Option<&str>) -> String {
    let known_version = game_version.filter(|version| !version.is_empty());

    match known_version {
        Some(version) => format!("Patch {} isn't supported yet", patch_of(version)),
        None => "This game version isn't supported yet".to_string(),
    }
}

/// the first two parts of a game version: 11.01.36258 is patch 11.01
pub fn patch_of(game_version: &str) -> &str {
    match game_version.match_indices('.').nth(1) {
        Some((index, _)) => &game_version[..index],
        None => game_version,
    }
}
