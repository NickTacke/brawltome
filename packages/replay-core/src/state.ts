// what a player is doing at a step, from the timeline's series: what a HUD or an input display shows. no Node APIs
import { valueAt } from './steps.ts'
import type { Timeline } from './timeline.ts'

export type PlayerState = {
  slot: number
  // `spawning`, `live`, `ko`, `respawning` or `eliminated`; empty before the first status
  status: string
  // in play: live, or held in place for a moment by the game
  isInPlay: boolean
  damage: number
  stocks: number
  weapon: string
  // the move in progress by its game name, empty for none
  move: string
  // the buttons held: up, down, left, right, jump, lightAttack, heavyAttack, dodge, throw and so on
  input: string[]
  facingRight: boolean
  inAir: boolean
  onWall: boolean
  hitstun: boolean
  dodging: boolean
}

const noInput: string[] = []

// slots in the order players are numbered
export function slotsOf(timeline: Pick<Timeline, 'state'>): number[] {
  return Object.keys(timeline.state)
    .map(Number)
    .sort((left, right) => left - right)
}

// playerStateAt is a player's state at a step (fractional steps read the step before), or undefined for a slot the
// timeline doesn't have. a series a timeline doesn't record reads as its resting value
export function playerStateAt(timeline: Timeline, slot: number, step: number): PlayerState | undefined {
  const state = timeline.state[String(slot)]

  if (!state) {
    return undefined
  }

  const whole = Math.floor(step)
  const status = valueAt(state.status, whole) ?? ''

  return {
    slot,
    status,
    isInPlay: status === 'live' || status === 'held',
    damage: valueAt(state.damage, whole) ?? 0,
    stocks: valueAt(state.stocks, whole) ?? 0,
    weapon: valueAt(state.weapon, whole) ?? 'Unarmed',
    move: valueAt(state.move, whole) ?? '',
    input: valueAt(state.input, whole) ?? noInput,
    facingRight: valueAt(state.facingRight, whole) ?? true,
    inAir: valueAt(state.inAir, whole) ?? false,
    onWall: valueAt(state.onWall, whole) ?? false,
    hitstun: valueAt(state.hitstun, whole) ?? false,
    dodging: valueAt(state.dodging, whole) ?? false,
  }
}
