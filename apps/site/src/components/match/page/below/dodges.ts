import { positionAt } from '@brawltome/replay-core'
import { timeOfStep } from '../../viewer/use-viewer-review'
import type { DodgeEvent, DodgeSource } from './dodge-facts'
import {
  answerSteps,
  cancelStep,
  dodgeEventsOf,
  hasDodgeBetween,
  hitLanded,
  hitTaken,
  isAfterStun,
  isInPlay,
  isOffStage,
  lastHitBy,
  lengthOf,
  lostInAirAt,
  movesOf,
  swungBy,
} from './dodge-facts'
import type { DodgeWay } from './dodge-ways'
import { wayOf } from './dodge-ways'
import { moveEnd } from './series'

// why a dodge was made, in the order they are told. one that fits two has the earlier: what they cancelled it into
// says more than the hit before it, and a swing they dodged more than where they were
export const dodgeReasons = ['cancel', 'string', 'chase', 'swing', 'back', 'other'] as const

export type DodgeReason = (typeof dodgeReasons)[number]

// what came of it: it did what it was for, nothing came of it, an enemy hit them before the next dodge was there, or
// one made off the stage never brought them back onto it
export type DodgeEnd = 'worked' | 'nothing' | 'hit' | 'lost'

export type Dodge = {
  key: string
  slot: number
  step: number
  timeMs: number
  reason: DodgeReason
  end: DodgeEnd
  // the enemy who hit them after it
  hitBy: number | null
  // the enemy the dodge was about: who hit them after it, whose swing they dodged, who had just hit them, or else
  // who was nearest
  enemy: number | null
  // in or out is told from where that enemy stood
  way: DodgeWay
}

// a chase dodge's or a punish's own hit has to land this soon after the dodge
const followSteps = 60

function reasonOf(match: DodgeSource, event: DodgeEvent, length: number): DodgeReason {
  if (cancelStep(match, event) !== null) {
    return 'cancel'
  }

  if (isAfterStun(match, event)) {
    return 'string'
  }

  if (event.kind.startsWith('Fast')) {
    return 'chase'
  }

  if (swungBy(match, event, length) !== null) {
    return 'swing'
  }

  return isOffStage(match, event) ? 'back' : 'other'
}

// the step the move a dodge was cancelled into landed at
function cancelHitStep(match: DodgeSource, event: DodgeEvent): number | null {
  const start = cancelStep(match, event)

  if (start === null) {
    return null
  }

  const end = Math.min(moveEnd(movesOf(match, event.player), start + 1), start + 120)

  return hitLanded(match, event.player, start, end)?.step ?? null
}

// the step their own hit landed at, for a dodge that was made to hit
function ownHitStep(match: DodgeSource, event: DodgeEvent, reason: DodgeReason, length: number): number | null {
  if (reason === 'cancel') {
    return cancelHitStep(match, event)
  }

  if (reason !== 'chase') {
    return null
  }

  return hitLanded(match, event.player, event.step, event.step + length + followSteps)?.step ?? null
}

// what came of a dodge made for a reason
export function endOf(match: DodgeSource, event: DodgeEvent, reason: DodgeReason, length: number): DodgeEnd {
  const isOwnHit = reason === 'cancel' || reason === 'chase'
  const ownStep = ownHitStep(match, event, reason, length)
  const taken = hitTaken(match, event.player, event.step, event.step + answerSteps)

  // what came first decides: their own hit, an enemy's or the stock
  if (ownStep !== null && (taken === null || ownStep <= taken.step)) {
    return 'worked'
  }

  const lostStep = reason === 'back' ? lostInAirAt(match, event) : null

  if (taken && (lostStep === null || taken.step <= lostStep)) {
    return 'hit'
  }

  // of two dodges in one fall only the last can have lost the stock, or it would count twice
  if (lostStep !== null && !hasDodgeBetween(match, event.player, event.step, lostStep)) {
    return 'lost'
  }

  const isAnswered = !isOwnHit && reason !== 'other' && lostStep === null

  return isAnswered ? 'worked' : 'nothing'
}

function nearestEnemy({ source, timeline, enemiesOf }: DodgeSource, { player, step }: DodgeEvent): number | null {
  const own = positionAt(timeline, player, step)

  const inPlay = enemiesOf(player).filter((slot) => isInPlay(source, slot, step))

  const gaps = inPlay.flatMap((slot) => {
    const spot = positionAt(timeline, slot, step)

    return own && spot ? [{ slot, gap: Math.hypot(spot.x - own.x, spot.y - own.y) }] : []
  })

  return gaps.toSorted((left, right) => left.gap - right.gap)[0]?.slot ?? null
}

// who the dodge answered, when it was not punished: the enemy who swung at them, or who had just hit them
function answeredOf(match: DodgeSource, event: DodgeEvent, reason: DodgeReason, length: number): number | null {
  if (reason === 'swing') {
    return swungBy(match, event, length)
  }

  return reason === 'string' ? lastHitBy(match, event.player, event.step) : null
}

function enemyXOf({ timeline }: DodgeSource, enemy: number | null, step: number): number | null {
  return enemy === null ? null : (positionAt(timeline, enemy, step)?.x ?? null)
}

function readDodge(match: DodgeSource, event: DodgeEvent): Dodge {
  const { player, step } = event
  const length = lengthOf(match, event)
  const reason = reasonOf(match, event, length)
  const end = endOf(match, event, reason, length)
  const hitBy = end === 'hit' ? (hitTaken(match, player, step, step + answerSteps)?.attacker ?? null) : null
  const enemy = hitBy ?? answeredOf(match, event, reason, length) ?? nearestEnemy(match, event)
  const ownX = positionAt(match.timeline, player, step)?.x ?? 0

  return {
    key: `dodge-${player}-${step}`,
    slot: player,
    step,
    timeMs: timeOfStep(match.source, step),
    reason,
    end,
    hitBy,
    enemy,
    way: wayOf(event.direction, ownX, enemyXOf(match, enemy, step)),
  }
}

// every dodge of a player with why they made it and what came of it
export function readDodges(match: DodgeSource, slot: number): Dodge[] {
  return dodgeEventsOf(match, slot).map((event) => readDodge(match, event))
}
