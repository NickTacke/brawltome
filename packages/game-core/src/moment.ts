// what is going on at one step, in a shape that is easy to ask things of. the look under it has everything else
import { moveNotation } from '@brawltome/replay-core'
import type { GameEvent, Look } from './look'

export type Slot = 1 | 2

export type PlayerNow = {
  // their feet, in level units, y down
  x: number
  y: number
  weapon: string
  // the move in progress as players write it, such as `dlight`, or empty
  move: string
  damage: number
  // `live`, `held` while a move has hold of them, or `ko`, `respawning` and `eliminated`
  status: string
  // false from a knockout until they have respawned
  isInPlay: boolean
  isStunned: boolean
  isDodging: boolean
  isInAir: boolean
  isFacingRight: boolean
  airJumpsUsed: number
  // the step they were last hit at
  lastHitAt: number | undefined
}

export type Moment = {
  step: number
  players: Record<Slot, PlayerNow>
  // one of them has no stocks left. the game plays on for a moment, and then step throws until a reset
  isOver: boolean
  // what happened on this very step
  events: GameEvent[]
  look: Look
}

// the last value of a series, which is the step's own
function lastOf<Value>(series: Array<[number, Value]> | undefined): Value | undefined {
  return series?.at(-1)?.[1]
}

function playerIn(look: Look, slot: Slot): PlayerNow {
  const state = look.state[slot]
  const track = look.positions[String(slot)]
  const position = typeof track === 'object' ? track : undefined
  const status = lastOf(state?.status) ?? ''

  return {
    x: position?.x.at(-1) ?? 0,
    y: position?.y.at(-1) ?? 0,
    weapon: lastOf(state?.weapon) ?? 'Unarmed',
    move: moveNotation(lastOf(state?.move) ?? ''),
    damage: lastOf(state?.damage) ?? 0,
    status,
    isInPlay: status === 'live' || status === 'held',
    isStunned: lastOf(state?.hitstun) ?? false,
    isDodging: lastOf(state?.dodging) ?? false,
    isInAir: lastOf(state?.inAir) ?? false,
    isFacingRight: lastOf(state?.facingRight) ?? true,
    airJumpsUsed: lastOf(state?.airJumpsUsed) ?? 0,
    lastHitAt: lastOf(state?.lastHit),
  }
}

export function momentOf(look: Look): Moment {
  const players = { 1: playerIn(look, 1), 2: playerIn(look, 2) }

  return {
    step: look.endStep,
    players,
    isOver: players[1].status === 'eliminated' || players[2].status === 'eliminated',
    events: look.events,
    look,
  }
}
