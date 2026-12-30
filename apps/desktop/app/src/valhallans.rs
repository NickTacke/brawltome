//! who is Valhallan right now, from the official boards: the game's memory stops at Diamond

use std::collections::HashSet;

use brawltome_detection::{MatchSnapshot, MatchType, Player};

use crate::lobby_client::LobbyKind;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Valhallans {
    pub one_vs_one: HashSet<u32>,
    pub teams: HashSet<Team>,
    pub solo_queue: HashSet<u32>,
}

/// two brawlhalla ids, the lower one first
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Team(u32, u32);

impl Team {
    pub fn of(one: u32, two: u32) -> Self {
        Self(one.min(two), one.max(two))
    }
}

impl Valhallans {
    /// nothing tells whether two opponents queued together, so in a 2v2 any team they are Valhallan with counts
    pub fn lists_opponent(&self, kind: LobbyKind, brawlhalla_id: u32) -> bool {
        match kind {
            LobbyKind::OneVsOne => self.one_vs_one.contains(&brawlhalla_id),
            LobbyKind::TwoVsTwo => {
                self.solo_queue.contains(&brawlhalla_id)
                    || self
                        .teams
                        .iter()
                        .any(|team| team.0 == brawlhalla_id || team.1 == brawlhalla_id)
            }
        }
    }

    /// whether the rank on the local player's results screen is a Valhallan one: a party counts as its pair
    pub fn lists_own_side(&self, snapshot: &MatchSnapshot) -> bool {
        let Some(local_player) = snapshot.players.iter().find(|player| player.is_local) else {
            return false;
        };

        if snapshot.match_type == MatchType::Ranked1v1 {
            return self.one_vs_one.contains(&local_player.brawlhalla_id);
        }

        match teammate_of(local_player, snapshot) {
            Some(teammate) if teammate.is_in_party => {
                let team = Team::of(local_player.brawlhalla_id, teammate.brawlhalla_id);

                self.teams.contains(&team)
            }
            Some(_) => self.solo_queue.contains(&local_player.brawlhalla_id),
            None => false,
        }
    }
}

fn teammate_of<'a>(local_player: &Player, snapshot: &'a MatchSnapshot) -> Option<&'a Player> {
    snapshot
        .players
        .iter()
        .find(|player| player.team == local_player.team && !player.is_local)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ME: u32 = 1;
    const MATE: u32 = 2;

    fn player(brawlhalla_id: u32, team: u32, is_in_party: bool) -> Player {
        Player {
            brawlhalla_id,
            name: "player".to_string(),
            team,
            legend: None,
            is_local: brawlhalla_id == ME,
            is_in_party,
            clan: None,
            ranked: None,
        }
    }

    fn two_vs_two(is_mate_in_party: bool) -> MatchSnapshot {
        MatchSnapshot {
            match_type: MatchType::Ranked2v2,
            players: vec![
                player(ME, 1, true),
                player(MATE, 1, is_mate_in_party),
                player(3, 2, false),
                player(4, 2, false),
            ],
        }
    }

    #[test]
    fn a_party_is_valhallan_as_the_pair_it_is() {
        let with_mate = Valhallans {
            teams: HashSet::from([Team::of(MATE, ME)]),
            ..Valhallans::default()
        };
        let with_another = Valhallans {
            teams: HashSet::from([Team::of(ME, 77)]),
            ..Valhallans::default()
        };

        assert!(with_mate.lists_own_side(&two_vs_two(true)));
        assert!(!with_another.lists_own_side(&two_vs_two(true)));
    }

    #[test]
    fn with_a_random_teammate_the_solo_queue_board_decides() {
        let as_team = Valhallans {
            teams: HashSet::from([Team::of(ME, MATE)]),
            ..Valhallans::default()
        };
        let in_solo_queue = Valhallans {
            solo_queue: HashSet::from([ME]),
            ..Valhallans::default()
        };

        assert!(!as_team.lists_own_side(&two_vs_two(false)));
        assert!(in_solo_queue.lists_own_side(&two_vs_two(false)));
    }

    #[test]
    fn the_1v1_board_says_nothing_about_a_2v2() {
        let one_vs_one = Valhallans {
            one_vs_one: HashSet::from([ME]),
            ..Valhallans::default()
        };

        assert!(one_vs_one.lists_opponent(LobbyKind::OneVsOne, ME));
        assert!(!one_vs_one.lists_opponent(LobbyKind::TwoVsTwo, ME));
        assert!(!one_vs_one.lists_own_side(&two_vs_two(true)));
    }
}
