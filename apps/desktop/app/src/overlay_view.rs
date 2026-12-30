//! what the overlay page draws, built from a lobby's opponents and the answer about them

use brawltome_detection::{MatchSnapshot, MatchType, Player};
use serde::Serialize;

use crate::api_failure::ApiFailure;
use crate::lobby_client::{LobbyAnswer, LobbyKind};
use crate::post_match::PostMatchCard;
use crate::valhallans::Valhallans;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OverlayView {
    pub lobby_id: u64,
    pub cards: Vec<Card>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Card {
    Solo {
        player: PlayerHead,
        /// from the game's memory, so it shows before the lookup answers
        known: Option<Known>,
        data: CardData,
    },
    Team {
        team: u32,
        data: TeamData,
        players: Vec<TeamPlayer>,
    },
    /// a 2v2 teammate the game matched at random, from its memory only
    Teammate {
        player: PlayerHead,
        known: Option<Known>,
    },
    PostMatch(PostMatchCard),
    /// says the app found the game, and whether it can read this patch
    Status {
        status: StatusView,
    },
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum StatusView {
    /// nobody is signed in to BrawlTome, and the overlay needs that
    SignedOut,
    Connecting,
    Ready {
        patch: String,
    },
    AccountNotFound,
    /// the patch, when the game said which it is
    Unsupported {
        patch: Option<String>,
    },
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PlayerHead {
    pub brawlhalla_id: u32,
    pub name: String,
    pub legend: Option<String>,
}

/// what the game's memory holds of a player in a ranked match: the 1v1 elo, or the own 2v2 elo in a 2v2
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Known {
    pub rating: u32,
    pub games: u32,
    /// from the official boards, which the elo alone doesn't tell
    pub is_valhallan: bool,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum CardData {
    Loading,
    Ranked {
        tier: Option<String>,
        rating: u32,
        peak_rating: u32,
        region_rank: Option<u32>,
        wins: u32,
        games: u32,
        is_refreshing: bool,
    },
    NoRankedData,
    Failed(Failure),
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum TeamData {
    Loading,
    Ready {
        standing: Option<TeamStanding>,
        is_refreshing: bool,
    },
    Failed(Failure),
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TeamStanding {
    pub tier: Option<String>,
    pub rating: u32,
    pub peak_rating: u32,
    pub wins: u32,
    pub games: u32,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TeamPlayer {
    pub brawlhalla_id: u32,
    pub name: String,
    pub legend: Option<String>,
    pub known: Option<Known>,
    pub one_vs_one_rating: Option<u32>,
}

/// why a card has no data, and whether it will or can ask again
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Failure {
    pub reason: FailureReason,
    pub retry_in_seconds: Option<u32>,
    pub can_retry: bool,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum FailureReason {
    Offline,
    RateLimited,
    Unavailable,
    UpdateRequired,
    Rejected,
}

/// the opponents a lobby's cards are about, as detection read them: one for a ranked 1v1, two of
/// one team for a ranked 2v2
#[derive(Clone, Debug, PartialEq)]
pub struct LobbyOpponents {
    kind: LobbyKind,
    players: Vec<Player>,
    /// a 2v2 teammate outside the local party, so one the game matched at random
    random_teammate: Option<Player>,
    /// those of the players above who are Valhallan in this mode
    valhallan_ids: Vec<u32>,
}

impl LobbyOpponents {
    /// none when the lobby isn't a ranked one we can read cleanly
    pub fn read(snapshot: &MatchSnapshot, valhallans: &Valhallans) -> Option<Self> {
        let mut local_players = snapshot.players.iter().filter(|player| player.is_local);
        let local_player = local_players.next()?;
        if local_players.next().is_some() {
            return None;
        }

        let players: Vec<Player> = snapshot
            .players
            .iter()
            .filter(|player| player.team != local_player.team)
            .cloned()
            .collect();
        let kind = match snapshot.match_type {
            MatchType::Ranked1v1 if players.len() == 1 => LobbyKind::OneVsOne,
            MatchType::Ranked2v2 if players.len() == 2 && players[0].team == players[1].team => {
                LobbyKind::TwoVsTwo
            }
            _ => return None,
        };
        let random_teammate = snapshot
            .players
            .iter()
            .find(|player| {
                player.team == local_player.team && !player.is_local && !player.is_in_party
            })
            .filter(|_| kind == LobbyKind::TwoVsTwo)
            .cloned();

        let mut opponents = Self {
            kind,
            players,
            random_teammate,
            valhallan_ids: Vec::new(),
        };
        opponents.mark_valhallans(valhallans);

        Some(opponents)
    }

    pub fn mark_valhallans(&mut self, valhallans: &Valhallans) {
        let listed_opponents = self
            .players
            .iter()
            .map(|player| player.brawlhalla_id)
            .filter(|id| valhallans.lists_opponent(self.kind, *id));
        // a random teammate plays this match on their solo queue rank
        let listed_teammate = self
            .random_teammate
            .iter()
            .map(|teammate| teammate.brawlhalla_id)
            .filter(|id| valhallans.solo_queue.contains(id));

        self.valhallan_ids = listed_opponents.chain(listed_teammate).collect();
    }

    pub fn kind(&self) -> LobbyKind {
        self.kind
    }

    pub fn players(&self) -> &[Player] {
        &self.players
    }

    pub fn heads(&self) -> Vec<PlayerHead> {
        self.players.iter().map(player_head).collect()
    }

    fn known_of(&self, player: &Player) -> Option<Known> {
        let standing = player.ranked.as_ref()?;

        Some(Known {
            rating: standing.rating,
            games: standing.games,
            is_valhallan: self.valhallan_ids.contains(&player.brawlhalla_id),
        })
    }

    fn mark(&self, brawlhalla_id: u32, known: &mut Option<Known>) {
        if let Some(known) = known {
            known.is_valhallan = self.valhallan_ids.contains(&brawlhalla_id);
        }
    }
}

/// the same cards after the Valhallan list changed under them
pub fn remark_valhallans(view: &mut OverlayView, opponents: &LobbyOpponents) {
    for card in &mut view.cards {
        match card {
            Card::Solo { player, known, .. } | Card::Teammate { player, known } => {
                opponents.mark(player.brawlhalla_id, known);
            }
            Card::Team { players, .. } => {
                for player in players {
                    opponents.mark(player.brawlhalla_id, &mut player.known);
                }
            }
            Card::PostMatch(_) | Card::Status { .. } => {}
        }
    }
}

pub fn failure_reason(failure: &ApiFailure) -> FailureReason {
    match failure {
        ApiFailure::UpdateRequired { .. } => FailureReason::UpdateRequired,
        ApiFailure::RateLimited { .. } => FailureReason::RateLimited,
        ApiFailure::Unavailable { .. } => FailureReason::Unavailable,
        ApiFailure::Offline => FailureReason::Offline,
        // an answer we can't read is shown like a refused one: "Couldn't load"
        ApiFailure::Rejected | ApiFailure::InvalidAnswer => FailureReason::Rejected,
    }
}

/// the cards before the answer, with what the game's memory holds
pub fn loading_view(lobby_id: u64, opponents: &LobbyOpponents) -> OverlayView {
    let card = match opponents.kind {
        LobbyKind::OneVsOne => solo_card(opponents, CardData::Loading),
        LobbyKind::TwoVsTwo => team_card(opponents, TeamData::Loading, None),
    };

    view(lobby_id, card, opponents)
}

/// none when the answer misses one of the opponents
pub fn answered_view(
    lobby_id: u64,
    opponents: &LobbyOpponents,
    answer: &LobbyAnswer,
    is_refresh_pending: bool,
) -> Option<OverlayView> {
    let card = match opponents.kind {
        LobbyKind::OneVsOne => answered_solo_card(opponents, answer, is_refresh_pending)?,
        LobbyKind::TwoVsTwo => answered_team_card(opponents, answer, is_refresh_pending)?,
    };

    Some(view(lobby_id, card, opponents))
}

pub fn failed_view(lobby_id: u64, opponents: &LobbyOpponents, failure: Failure) -> OverlayView {
    let card = match opponents.kind {
        LobbyKind::OneVsOne => solo_card(opponents, CardData::Failed(failure)),
        LobbyKind::TwoVsTwo => team_card(opponents, TeamData::Failed(failure), None),
    };

    view(lobby_id, card, opponents)
}

/// the opponents' card, then a random teammate's below it
fn view(lobby_id: u64, card: Card, opponents: &LobbyOpponents) -> OverlayView {
    let teammate_card = opponents
        .random_teammate
        .as_ref()
        .map(|teammate| Card::Teammate {
            player: player_head(teammate),
            known: opponents.known_of(teammate),
        });

    OverlayView {
        lobby_id,
        cards: std::iter::once(card).chain(teammate_card).collect(),
    }
}

fn answered_solo_card(
    opponents: &LobbyOpponents,
    answer: &LobbyAnswer,
    is_refresh_pending: bool,
) -> Option<Card> {
    let player_answer = answer.player(opponents.players[0].brawlhalla_id)?;

    let data = match &player_answer.one_vs_one {
        Some(standing) => CardData::Ranked {
            tier: standing.tier.clone(),
            rating: standing.rating,
            peak_rating: standing.peak_rating,
            region_rank: player_answer.region_rank,
            wins: standing.wins,
            games: standing.games,
            is_refreshing: is_refresh_pending && player_answer.is_refreshing,
        },
        None => CardData::NoRankedData,
    };

    Some(solo_card(opponents, data))
}

fn answered_team_card(
    opponents: &LobbyOpponents,
    answer: &LobbyAnswer,
    is_refresh_pending: bool,
) -> Option<Card> {
    let team_answer = answer
        .teams
        .iter()
        .find(|team| team.team == opponents.players[0].team)?;
    let is_every_opponent_answered = opponents
        .players
        .iter()
        .all(|opponent| answer.player(opponent.brawlhalla_id).is_some());
    if !is_every_opponent_answered {
        return None;
    }

    let is_any_refreshing = team_answer
        .players
        .iter()
        .any(|player| player.is_refreshing);
    let standing = team_answer
        .team_standing
        .as_ref()
        .map(|standing| TeamStanding {
            tier: standing.tier.clone(),
            rating: standing.rating,
            peak_rating: standing.peak_rating,
            wins: standing.wins,
            games: standing.games,
        });
    let data = TeamData::Ready {
        standing,
        is_refreshing: is_refresh_pending && is_any_refreshing,
    };

    Some(team_card(opponents, data, Some(answer)))
}

fn solo_card(opponents: &LobbyOpponents, data: CardData) -> Card {
    let opponent = &opponents.players[0];

    Card::Solo {
        player: player_head(opponent),
        known: opponents.known_of(opponent),
        data,
    }
}

fn team_card(opponents: &LobbyOpponents, data: TeamData, answer: Option<&LobbyAnswer>) -> Card {
    let players = opponents
        .players
        .iter()
        .map(|opponent| team_player(opponent, opponents.known_of(opponent), answer))
        .collect();

    Card::Team {
        team: opponents.players[0].team,
        data,
        players,
    }
}

/// the 1v1 Elo stands in only for a player whose personal 2v2 Elo memory doesn't hold
fn team_player(
    opponent: &Player,
    known: Option<Known>,
    answer: Option<&LobbyAnswer>,
) -> TeamPlayer {
    let fallback_answer = answer.filter(|_| known.is_none());
    let one_vs_one_rating = fallback_answer
        .and_then(|answer| answer.player(opponent.brawlhalla_id))
        .and_then(|player_answer| player_answer.one_vs_one.as_ref())
        .map(|standing| standing.rating);

    TeamPlayer {
        brawlhalla_id: opponent.brawlhalla_id,
        name: opponent.name.clone(),
        legend: opponent.legend.clone(),
        known,
        one_vs_one_rating,
    }
}

fn player_head(player: &Player) -> PlayerHead {
    PlayerHead {
        brawlhalla_id: player.brawlhalla_id,
        name: player.name.clone(),
        legend: player.legend.clone(),
    }
}
