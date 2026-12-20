import type { StageBox } from '@brawltome/contracts'
import type { Timeline } from '@brawltome/replay-player'
import { positionAt } from '@brawltome/replay-player'
import { stepAt } from './playback-timeline'

export type Pose = {
  slot: number
  // shares of the stage box; outside 0 to 1 when the player is off screen
  x: number
  y: number
  // false between a KO and the respawn
  isInPlay: boolean
  facingRight: boolean
  weapon: string
  isHitstun: boolean
  isDodging: boolean
  damage: number
  stocksLeft: number
}

type Changes<Value> = Array<[number, Value]>

// the trimmed timeline's tracks beyond what the replay player itself reads
type PlayerState = {
  status?: Changes<string>
  facingRight?: Changes<boolean>
  weapon?: Changes<string>
  damage?: Changes<number>
  stocks?: Changes<number>
  hitstun?: Changes<boolean>
  dodging?: Changes<boolean>
}

// the last change at or before the step
export function valueAt<Value>(changes: Changes<Value> | undefined, step: number, fallback: Value): Value {
  if (!changes) {
    return fallback
  }

  let low = 0
  let high = changes.length - 1
  let found = fallback

  while (low <= high) {
    const middle = (low + high) >> 1
    const change = changes[middle]

    if (change[0] > step) {
      high = middle - 1
      continue
    }

    found = change[1]
    low = middle + 1
  }

  return found
}

// the game sometimes holds a player in place for a moment; they are still in play then
function isInPlayAt(state: PlayerState, step: number): boolean {
  const status = valueAt(state.status, step, '')

  return status === 'live' || status === 'held'
}

function poseOf(timeline: Timeline, slot: string, box: StageBox, step: number): Pose | null {
  const position = positionAt(timeline, slot, step)
  const state = timeline.state[slot] as PlayerState | undefined

  if (!position || !state) {
    return null
  }

  const whole = Math.floor(step)

  return {
    slot: Number(slot),
    x: (position.x - box.minX) / box.width,
    y: (position.y - box.minY) / box.height,
    isInPlay: isInPlayAt(state, whole),
    facingRight: valueAt(state.facingRight, whole, true),
    weapon: valueAt(state.weapon, whole, 'Unarmed'),
    isHitstun: valueAt(state.hitstun, whole, false),
    isDodging: valueAt(state.dodging, whole, false),
    damage: valueAt(state.damage, whole, 0),
    stocksLeft: valueAt(state.stocks, whole, 0),
  }
}

export function posesAt(timeline: Timeline, box: StageBox, timeMs: number): Pose[] {
  const step = stepAt(timeline, timeMs)
  const slots = Object.keys(timeline.state).sort((left, right) => Number(left) - Number(right))

  return slots.flatMap((slot) => poseOf(timeline, slot, box, step) ?? [])
}
