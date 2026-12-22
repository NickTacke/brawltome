import type { Timeline } from '@brawltome/replay-core'
import { timeAt } from '@brawltome/replay-core'
import type { Blow } from '../replay/landings'
import type { Press } from '../replay/presses'
import type { Swings } from '../replay/swings'
import { readStarters } from './follow-up-tree'
import { nextKoOf } from './knockouts'
import type { Tested } from './reach'
import { reachOf, testedSteps } from './reach'
import type { StringRun } from './string-run'
import { isTryAt } from './string-run'
import { canActStepAfter, trueLinkSteps } from './stun'

// a dropped follow-up: after a hit the attacker started another attack while the target was still stunned, it hit
// nobody, and it was there to land:
// - it could have hit in time, had it been pressed as soon as the attacker was free. one too slow for that is a read
// - it came near the target
//
// when a move can first hit isn't in the timeline. it is taken as the soonest this move hit anyone in this match; for
// a light attack that never landed, the first step the game tested its hitbox, which is never later

export type DroppedFollowUp = {
  // the string it would have gone on from
  run: StringRun
  // the move that landed, and the one that didn't
  after: string
  code: string
  // when it could first have hit
  hitMs: number
  // how much too late it came to be true; 0 for one that came in time and missed
  lateSteps: number
}

type Reading = { swings: Swings; hurtboxes: Timeline['hurtboxes'] }

// about a legend's width, in level units
const nearUnits = 120

// they can be charged, so their hitbox says little about when they could hit
const heavyCodes = new Set(['nsig', 'ssig', 'dsig', 'rec', 'gp'])

// the first step after a press its player is in no move
function endStepOf({ timeline }: Swings, { player, step }: Press): number {
  const moves = timeline.state.find((state) => state.slot === player)?.move ?? []

  return moves.find(([changedStep, move]) => changedStep > step && move === '')?.[0] ?? Number.POSITIVE_INFINITY
}

// the attacker's first attack after the string's last hit, or null when it landed or the string was over by then
function missAfter(swings: Swings, run: StringRun): Press | null {
  const { lastStep } = run.lastLanding

  const next = swings.presses.find(
    ({ player, step, code }) => player === run.attacker && step > lastStep && code !== 'throw',
  )

  return next && !swings.landings.has(next) && isTryAt(swings, run, next) ? next : null
}

// a leading test of a step or two before a gap is a move reaching out, not its hit
function hitboxStartOf(steps: number[]): number | null {
  const gapIndex = steps.findIndex((step, index) => index > 0 && step - (steps[index - 1] ?? step) > 1)
  const isLeadIn = gapIndex > 0 && gapIndex <= 2

  return steps[isLeadIn ? gapIndex : 0] ?? null
}

function firstHitStepOf({ blows }: Swings, press: Press, tested: Tested[]): number | null {
  const landedAfterSteps = blows.flatMap(({ step, press: own }) => (own?.move === press.move ? step - own.step : []))

  if (landedAfterSteps.length > 0) {
    return press.step + Math.min(...landedAfterSteps)
  }

  return heavyCodes.has(press.code) ? null : hitboxStartOf(tested.map(({ step }) => step))
}

// a string's last blow on one enemy, and the attack after it that missed
type Missed = { run: StringRun; blow: Blow; followUp: Press }

function readDrop({ swings, hurtboxes }: Reading, { run, blow, followUp }: Missed): DroppedFollowUp | null {
  const { timeline } = swings
  const { target, lastStep, press } = blow
  const canActStep = canActStepAfter(timeline, target, lastStep)
  const tested = testedSteps(swings, { ...followUp, endStep: endStepOf(swings, followUp) })
  const firstHitStep = firstHitStepOf(swings, followUp, tested)

  if (!press || followUp.step >= canActStep || firstHitStep === null) {
    return null
  }

  const koStep = nextKoOf(timeline, target, lastStep)?.step ?? Number.POSITIVE_INFINITY

  // nothing is dropped on a target the hit already sent out
  if (run.kos.some(({ victim }) => victim === target) || koStep <= Math.max(canActStep, firstHitStep)) {
    return null
  }

  const lateSteps = Math.max(0, firstHitStep - (canActStep + trueLinkSteps))
  const waitedSteps = followUp.step - Math.min(endStepOf(swings, press), followUp.step)
  const couldHit = tested.filter(({ step }) => step >= firstHitStep)
  const gapUnits = reachOf(hurtboxes, target, couldHit) ?? Number.POSITIVE_INFINITY

  if (lateSteps > waitedSteps || gapUnits > nearUnits) {
    return null
  }

  return { run, after: press.code, code: followUp.code, hitMs: timeAt(timeline, firstHitStep), lateSteps }
}

// what a string's next attack dropped. one that could have hit either of two enemies is dropped once, on the one it
// was nearest in time for
function dropAfter(reading: Reading, run: StringRun): DroppedFollowUp[] {
  const followUp = missAfter(reading.swings, run)

  if (!followUp) {
    return []
  }

  return run.lastLanding.blows
    .flatMap((blow) => readDrop(reading, { run, blow, followUp }) ?? [])
    .toSorted((left, right) => left.lateSteps - right.lateSteps)
    .slice(0, 1)
}

// a player's, in the order they happened. none for a replay from before hitboxes were recorded
export function readDroppedFollowUps(reading: Reading, slot: number): DroppedFollowUp[] {
  return readStarters(reading.swings, slot)
    .flatMap((starter) => starter.runs)
    .flatMap((run) => dropAfter(reading, run))
    .toSorted((left, right) => left.hitMs - right.hitMs)
}

// the follow-up dropped most, with every time it was, the nearest to landing first. of two dropped as often it is the
// one that came nearest
export function mostDroppedOf(dropped: DroppedFollowUp[]): DroppedFollowUp[] {
  const byMoves = new Map<string, DroppedFollowUp[]>()

  for (const drop of dropped.toSorted((left, right) => left.lateSteps - right.lateSteps)) {
    const key = `${drop.after}>${drop.code}`

    byMoves.set(key, [...(byMoves.get(key) ?? []), drop])
  }

  return [...byMoves.values()].toSorted((left, right) => right.length - left.length)[0] ?? []
}
