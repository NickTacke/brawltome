import type { ReplayTimelineInput } from '@brawltome/replay-core'
import type { Blow, Landing } from './landings'
import { readLandings } from './landings'
import type { Press } from './presses'
import { readPresses } from './presses'
import type { TimelineHit } from './timeline-hits'
import { hitsOf } from './timeline-hits'

export type SwingPlayer = { slot: number; side: number }

// every attack pressed in the match and what it did to the enemies
export type Swings = {
  timeline: ReplayTimelineInput
  presses: Press[]
  landings: Map<Press, Landing>
  // what each of them, or an item, did to one enemy, in the order it landed
  blows: Blow[]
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

  const presses = readPresses(timeline)
  const { blows, byPress } = readLandings(presses, enemyHitsOf(timeline, players))

  return { timeline, presses, landings: byPress, blows }
}
