import type { Moment } from '@brawltome/contracts'
import { slotColour } from '../match-styles'
import type { DrawnBodies } from './body-ring'
import { bodyRingStyle } from './body-ring'

// then the hit flashes take over
const afterHitMs = 300

type MomentRingProps = { moment: Moment | null; bodies: DrawnBodies; timeMs: number }

// a moment's spot is the hit player's feet at the first hit
export function MomentRing({ moment, bodies, timeMs }: MomentRingProps) {
  if (!moment?.spot) {
    return null
  }

  if (timeMs > moment.timeMs + afterHitMs) {
    return null
  }

  return (
    <span
      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full border-2 border-dashed"
      style={{ ...bodyRingStyle(moment.spot, bodies), borderColor: slotColour(moment.victim) }}
    />
  )
}
