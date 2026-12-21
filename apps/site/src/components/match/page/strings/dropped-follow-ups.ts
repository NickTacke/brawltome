import type { Timeline } from '@brawltome/replay-core'
import { timeAt } from '@brawltome/replay-core'
import { isClash, pressOfHit } from '../replay/landings'
import type { Press } from '../replay/presses'
import type { Swings } from '../replay/swings'
import { resetSteps } from './follow-up-tree'
import { koStepAfter } from './knockouts'
import type { Tested } from './reach'
import { reachOf, testedSteps } from './reach'
import { canActStepAfter, trueLinkSteps } from './stun'

// a dropped follow-up: after a hit the attacker started another attack while the target was still stunned, it hit
// nobody, and it was there to land:
// - it could have hit in time, had it been pressed as soon as the attacker was free. one too slow for that is a read
// - it came near the target
//
// when a move can first hit isn't in the timeline. it is taken as the soonest this move hit anyone in this match; for
// a light attack that never landed, the first step the game tested its hitbox, which is never later

export type DroppedFollowUp = {
  attacker: number
  // where the string it would have gone on from began
  startMs: number
  // the move that landed, and the one that didn't
  after: string
  code: string
  // how much too late it came to be true; 0 for one that came in time and missed
  lateSteps: number
}

// one press landing on one enemy: its hits on them count as one
type Blow = { press: Press; target: number; step: number; lastStep: number }

type DroppedString = { first: Blow; last: Blow }

type Reading = { swings: Swings; hurtboxes: Timeline['hurtboxes']; blows: Blow[] }

// about a legend's width, in level units
const nearUnits = 120

// they can be charged, so their hitbox says little about when they could hit
const heavyCodes = new Set(['nsig', 'ssig', 'dsig', 'rec', 'gp'])

function readBlows({ presses, enemyHits }: Swings): Blow[] {
  const blows: Blow[] = []

  for (const hit of enemyHits.filter((entry) => !isClash(entry))) {
    const press = pressOfHit(presses, hit)
    const known = blows.find((blow) => blow.press === press && blow.target === hit.target)

    if (known) {
      known.lastStep = hit.step
    } else if (press) {
      blows.push({ press, target: hit.target, step: hit.step, lastStep: hit.step })
    }
  }

  return blows
}

// a string runs while a player keeps hitting the same enemy, and ends when they are hit themselves
function readStrings({ swings, blows }: Reading): DroppedString[] {
  const strings: DroppedString[] = []
  const open = new Map<string, DroppedString>()

  for (const blow of blows) {
    for (const [key, { last }] of open) {
      if (last.press.player === blow.target) {
        open.delete(key)
      }
    }

    const key = `${blow.press.player}>${blow.target}`
    const current = open.get(key)

    if (current && isSameString(swings, current.last, blow)) {
      current.last = blow
      continue
    }

    const string = { first: blow, last: blow }

    open.set(key, string)
    strings.push(string)
  }

  return strings
}

function isSameString({ timeline }: Swings, { target, lastStep }: Blow, next: Blow): boolean {
  return next.step - lastStep <= resetSteps && koStepAfter(timeline, target, lastStep) > next.step
}

// the first step after a press its player is in no move
function endStepOf({ timeline }: Swings, { player, step }: Press): number {
  const moves = timeline.state.find((state) => state.slot === player)?.move ?? []

  return moves.find(([changedStep, move]) => changedStep > step && move === '')?.[0] ?? Number.POSITIVE_INFINITY
}

// the attacker's first attack after the blow, when it started while the target was still stunned
function followUpOf({ presses }: Swings, { press, lastStep }: Blow, canActStep: number): Press | null {
  const next = presses.find((entry) => entry.player === press.player && entry.step > lastStep && entry.code !== 'throw')

  return next && next.step < canActStep ? next : null
}

// a leading test of a step or two before a gap is a move reaching out, not its hit
function hitboxStartOf(steps: number[]): number | null {
  const gapIndex = steps.findIndex((step, index) => index > 0 && step - (steps[index - 1] ?? step) > 1)
  const isLeadIn = gapIndex > 0 && gapIndex <= 2

  return steps[isLeadIn ? gapIndex : 0] ?? null
}

function firstHitStepOf({ blows }: Reading, press: Press, tested: Tested[]): number | null {
  const landedAfterSteps = blows
    .filter((blow) => blow.press.move === press.move)
    .map(({ step, press: own }) => step - own.step)

  if (landedAfterSteps.length > 0) {
    return press.step + Math.min(...landedAfterSteps)
  }

  return heavyCodes.has(press.code) ? null : hitboxStartOf(tested.map(({ step }) => step))
}

function readDrop(reading: Reading, { first, last }: DroppedString): DroppedFollowUp | null {
  const { swings, blows, hurtboxes } = reading
  const { timeline } = swings
  const canActStep = canActStepAfter(timeline, last.target, last.lastStep)
  const followUp = followUpOf(swings, last, canActStep)

  if (!followUp || blows.some((blow) => blow.press === followUp)) {
    return null
  }

  const tested = testedSteps(swings, { ...followUp, endStep: endStepOf(swings, followUp) })
  const firstHitStep = firstHitStepOf(reading, followUp, tested)

  // nothing is dropped on a target the hit already sent out
  if (
    firstHitStep === null ||
    koStepAfter(timeline, last.target, last.lastStep) <= Math.max(canActStep, firstHitStep)
  ) {
    return null
  }

  const lateSteps = Math.max(0, firstHitStep - (canActStep + trueLinkSteps))
  const waitedSteps = followUp.step - Math.min(endStepOf(swings, last.press), followUp.step)
  const couldHit = tested.filter(({ step }) => step >= firstHitStep)
  const gapUnits = reachOf(hurtboxes, last.target, couldHit) ?? Number.POSITIVE_INFINITY

  if (lateSteps > waitedSteps || gapUnits > nearUnits) {
    return null
  }

  return {
    attacker: last.press.player,
    startMs: timeAt(timeline, first.step),
    after: last.press.code,
    code: followUp.code,
    lateSteps,
  }
}

// in the order their strings happened. none for a replay from before hitboxes were recorded
export function readDroppedFollowUps(swings: Swings, hurtboxes: Timeline['hurtboxes']): DroppedFollowUp[] {
  const reading = { swings, hurtboxes, blows: readBlows(swings) }

  return readStrings(reading)
    .map((string) => readDrop(reading, string))
    .filter((drop) => drop !== null)
}
