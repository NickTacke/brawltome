import type { ReplayTimelineInput } from '@brawltome/replay-core'
import type { Landing } from './landings'
import { readLandings } from './landings'
import type { Press } from './presses'
import { readPresses } from './presses'
import type { TimelineHit } from './timeline-hits'
import { hitsOf } from './timeline-hits'
import { weaponReaderOf } from './weapon-in-hand'

export type SwingPlayer = { slot: number; side: number }

// every attack pressed in the match and what it did to the enemies
export type Swings = {
  timeline: ReplayTimelineInput
  players: SwingPlayer[]
  presses: Press[]
  enemyHits: TimelineHit[]
  landings: Map<Press, Landing>
  weaponAt: (player: number, step: number) => string
}

function enemyHitsOf(timeline: ReplayTimelineInput, players: SwingPlayer[]): TimelineHit[] {
  const sides = new Map(players.map(({ slot, side }) => [slot, side]))

  return hitsOf(timeline).filter((hit) => !hit.isOnTeammate && sides.get(hit.attacker) !== sides.get(hit.target))
}

// null for a replay from a parser version that wrote no casts
export function readSwings(timeline: ReplayTimelineInput, players: SwingPlayer[]): Swings | null {
  if (!timeline.casts || timeline.casts.length === 0) {
    return null
  }

  const presses = readPresses(timeline.casts)
  const enemyHits = enemyHitsOf(timeline, players)

  return {
    timeline,
    players,
    presses,
    enemyHits,
    landings: readLandings(presses, enemyHits),
    weaponAt: weaponReaderOf(timeline),
  }
}
