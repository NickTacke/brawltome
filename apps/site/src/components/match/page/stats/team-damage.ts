import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StoryKo } from '../match-story'
import { teamHitBefore } from '../match-story'
import type { TeamHit } from '../replay/team-hits'

// a move that hit a teammate, and their stock when it took one
export type TeamMove = { hit: TeamHit; ko: StoryKo | null }

// what a player did to their own team
export type TeamDamage = { player: MatchPlayer; damage: number; moves: TeamMove[]; kos: StoryKo[] }

export function readTeamDamage(players: MatchPlayer[], story: MatchStory, teamHits: TeamHit[]): TeamDamage[] {
  return players.map((player) => {
    const kos = story.kos.filter(({ killer, isByTeammate }) => isByTeammate && killer === player.slot)
    const hits = teamHits.filter(({ attacker }) => attacker === player.slot)
    const moves = hits.map((hit) => ({ hit, ko: kos.find((ko) => teamHitBefore(ko, teamHits) === hit) ?? null }))

    return { player, damage: player.insight.oddities.friendlyDamage, moves, kos }
  })
}
