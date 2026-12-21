import { timeAt } from '@brawltome/replay-core'
import type { StoryHit } from '../match-story'
import type { Blow, Landing } from '../replay/landings'
import type { Press } from '../replay/presses'
import type { Swings } from '../replay/swings'
import { nextKoOf } from './knockouts'
import { isTrueLink } from './stun'

// one string as it happened: attacks of one player that landed after each other on an enemy with no way back to neutral
// between them

// 1.5 s without a hit and the game is back in neutral; the same gap the match insights end a punish on
export const resetSteps = 90

export type StringRun = {
  attacker: number
  startMs: number
  // when its last hit landed
  endMs: number
  // every enemy it hit, the first one first
  targets: number[]
  hits: StoryHit[]
  damage: number
  // the stocks it took, by whose and when, the first one first
  kos: Array<{ victim: number; timeMs: number }>
  // the last blow on each enemy, and the last move that landed
  lastBlows: Map<number, Blow>
  lastLanding: Landing
}

// whether the player was hit themselves since their last hit, which ends their string. a trade does too: they were hit
// on the same step
function wasHitBetween({ blows }: Swings, player: number, afterStep: number, untilStep: number): boolean {
  return blows.some(({ target, step }) => target === player && step >= afterStep && step <= untilStep)
}

// the stock a blow took, however long the way out was: nobody else is credited, and the player hit them no more
export function koOfBlow({ timeline, blows }: Swings, { attacker, target, lastStep }: Blow): number | null {
  const ko = nextKoOf(timeline, target, lastStep)

  if (ko?.killer !== attacker) {
    return null
  }

  const isLast = !blows.some(
    (blow) => blow.attacker === attacker && blow.target === target && blow.step > lastStep && blow.step <= ko.step,
  )

  return isLast ? ko.step : null
}

// the blows of a landing that go on with the string: on an enemy it already hit, before they were back in neutral
function followingBlows(run: StringRun, landing: Landing): Blow[] {
  return landing.blows.filter(({ target, step }) => {
    const before = run.lastBlows.get(target)

    return before !== undefined && step - before.lastStep <= resetSteps
  })
}

export function goesOnWith(swings: Swings, run: StringRun, landing: Landing): boolean {
  return (
    followingBlows(run, landing).length > 0 && !wasHitBetween(swings, run.attacker, run.lastLanding.step, landing.step)
  )
}

// a miss is a try at the string while the enemy isn't back in neutral, and not already on the way out
export function isTryAt(swings: Swings, run: StringRun, press: Press): boolean {
  return (
    press.step - run.lastLanding.lastStep <= resetSteps &&
    !wasHitBetween(swings, run.attacker, run.lastLanding.step, press.step)
  )
}

export function isOnWayOut(swings: Swings, run: StringRun): boolean {
  return run.lastLanding.blows.every((blow) => koOfBlow(swings, blow) !== null)
}

function hitOf(startMs: number, timeMs: number, press: Press, landing: Landing, isTrue: boolean): StoryHit {
  return { code: press.code, weapon: press.weapon, damage: landing.damage, offsetMs: timeMs - startMs, isTrue }
}

export function openRun({ timeline }: Swings, press: Press, landing: Landing): StringRun {
  const startMs = timeAt(timeline, landing.step)

  return {
    attacker: press.player,
    startMs,
    endMs: timeAt(timeline, landing.lastStep),
    targets: landing.blows.map(({ target }) => target),
    hits: [hitOf(startMs, startMs, press, landing, false)],
    damage: landing.damage,
    kos: [],
    lastBlows: new Map(landing.blows.map((blow) => [blow.target, blow])),
    lastLanding: landing,
  }
}

// says whether the target had no way out of it
export function extendRun({ timeline }: Swings, run: StringRun, press: Press, landing: Landing): boolean {
  const isTrue = followingBlows(run, landing).some((blow) =>
    isTrueLink(timeline, blow.target, run.lastBlows.get(blow.target)?.lastStep ?? blow.step, blow.step),
  )

  run.hits.push(hitOf(run.startMs, timeAt(timeline, landing.step), press, landing, isTrue))
  run.endMs = Math.max(run.endMs, timeAt(timeline, landing.lastStep))
  run.damage += landing.damage
  run.lastLanding = landing

  for (const blow of landing.blows) {
    run.lastBlows.set(blow.target, blow)
  }

  run.targets = [...run.lastBlows.keys()]

  return isTrue
}

export function closeRun(swings: Swings, run: StringRun): void {
  for (const blow of run.lastBlows.values()) {
    const koStep = koOfBlow(swings, blow)

    if (koStep !== null) {
      run.kos.push({ victim: blow.target, timeMs: timeAt(swings.timeline, koStep) })
    }
  }

  run.kos.sort((left, right) => left.timeMs - right.timeMs)
}
