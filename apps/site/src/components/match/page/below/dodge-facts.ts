import type { ReplayEvent, ReplayLaunch, ReplayTimelineInput, Timeline } from '@brawltome/replay-core'
import { positionAt, valueAt } from '@brawltome/replay-core'
import type { Series } from './series'
import { moveStart, nextChange, turnsTo } from './series'

// a dodge as the timeline records it
export type DodgeEvent = ReplayEvent & { player: number; kind: string; direction: string; air: boolean }

// what the rules ask of a match
export type DodgeSource = {
  source: ReplayTimelineInput
  timeline: Timeline
  enemiesOf: (slot: number) => number[]
}

// frames from ludo.guide's page on movement: a dodge has 2 frames of startup, then 12 in the air with a direction, 20
// in the air on the spot, 16 on the ground and 17 as a chase dodge. the timeline's own flag agrees: 14, 22, 18 and 19
// steps. landed after an air dodge the next one is 75 frames away, which is how long an enemy has to answer one
export const answerSteps = 75
// the first thing done after the stun of a hit, as the habits count it
const afterStunSteps = 12
// an air dodge on the spot lasts 22 steps, and the ground move has to begin within it
const cancelSteps = 24
// how far a hitbox may pass a body and still be the swing they dodged
const reach = 130
// a swing that began later than this into the dodge was not what they dodged
const lateSteps = 4
// a hop over a gap in the stage has ground under it again sooner
const offStageSteps = 25
const offStageEvery = 5
// a legend's body over its feet
const bodyHalfWidth = 40
const bodyHalfHeight = 65
const acts = new Set(['attack', 'jump', 'dash', 'throw', 'dodge'])

function isDodgeEvent(event: ReplayEvent): event is DodgeEvent {
  return event.type === 'dodge' && event.player !== undefined && 'kind' in event && typeof event.kind === 'string'
}

export function dodgeEventsOf({ source }: DodgeSource, slot: number): DodgeEvent[] {
  return (source.events ?? []).filter(isDodgeEvent).filter(({ player }) => player === slot)
}

function stateOf({ source }: DodgeSource, slot: number): ReplayTimelineInput['state'][number] | undefined {
  return source.state.find((own) => own.slot === slot)
}

// a player who was knocked out still has a place, where they went out or wait to come back
export function isInPlay(source: DodgeSource['source'], slot: number, step: number): boolean {
  const status = valueAt(source.state.find((own) => own.slot === slot)?.status ?? [], step)

  return status === undefined || status === 'live' || status === 'held'
}

export function movesOf(match: DodgeSource, slot: number): Series<string> {
  return stateOf(match, slot)?.move ?? []
}

// how long the game held them in the dodge. one cut short, as by a gravity cancel, is over sooner
export function lengthOf(match: DodgeSource, { player, step }: DodgeEvent): number {
  const dodging = stateOf(match, player)?.dodging ?? []
  const start = [step - 1, step, step + 1, step + 2, step + 3, step + 4].find((at) => valueAt(dodging, at))

  if (start === undefined) {
    return 2
  }

  return Math.max((nextChange(dodging, start) ?? start) - step, 2)
}

// the stun of a hit had just ended and they had done nothing else since
export function isAfterStun(match: DodgeSource, { player, step }: DodgeEvent): boolean {
  const stunEnd = turnsTo(stateOf(match, player)?.hitstun ?? [], false, step - afterStunSteps, step).at(-1)

  if (stunEnd === undefined) {
    return false
  }

  const events = match.source.events ?? []

  return !events.some(
    (event) => event.player === player && acts.has(event.type) && event.step >= stunEnd && event.step < step,
  )
}

// the step of the ground move the dodge was cancelled into in the air, which the game marks with a cloud
export function cancelStep({ source }: DodgeSource, { player, step }: DodgeEvent): number | null {
  const cloud = (source.casts ?? []).find(
    (cast) =>
      cast.player === player &&
      cast.move === 'GravityCancelCloud' &&
      cast.step >= step &&
      cast.step <= step + cancelSteps,
  )

  return cloud?.step ?? null
}

type Spot = { x: number; y: number }

function gapTo([, x, y, radiusX, radiusY]: number[], feet: Spot): number {
  const gapX = Math.max(0, Math.abs((x ?? 0) - feet.x) - (radiusX ?? 0) - bodyHalfWidth)
  const gapY = Math.max(0, Math.abs((y ?? 0) - (feet.y - bodyHalfHeight)) - (radiusY ?? 0) - bodyHalfHeight)

  return Math.hypot(gapX, gapY)
}

// the enemy whose swing came by where they were when they dodged, or where they were during it
export function swungBy(match: DodgeSource, dodge: DodgeEvent, length: number): number | null {
  const { source, timeline } = match
  const { player, step } = dodge
  const enemies = new Set(match.enemiesOf(player))
  const was = positionAt(timeline, player, step)

  const runs = (source.hitboxes ?? []).filter(
    (run) =>
      enemies.has(run.player) &&
      run.from <= step + length &&
      run.from + run.steps.length >= step &&
      moveStart(movesOf(match, run.player), run.from) <= step + lateSteps,
  )

  const near = runs.find((run) =>
    run.steps.some((parts, offset) => {
      const at = run.from + offset
      const now = positionAt(timeline, player, at)
      const spots = [was, now].filter((spot) => spot !== undefined)

      return at >= step && at <= step + length && parts.some((part) => spots.some((spot) => gapTo(part, spot) <= reach))
    }),
  )

  return near?.player ?? null
}

function isOverGround({ source, timeline }: DodgeSource, slot: number, step: number): boolean {
  const feet = positionAt(timeline, slot, step)

  if (!feet) {
    return true
  }

  return (source.stage?.collisions ?? []).some(({ line: [fromX, fromY, toX, toY] }) => {
    const isFloor = Math.abs(toX - fromX) > Math.abs(toY - fromY)
    const isUnder = feet.x >= Math.min(fromX, toX) - 20 && feet.x <= Math.max(fromX, toX) + 20

    return isFloor && isUnder && Math.max(fromY, toY) >= feet.y - 30
  })
}

// in the air with no stage under them, and for longer than a hop takes
export function isOffStage(match: DodgeSource, { player, step, air }: DodgeEvent): boolean {
  if (!air) {
    return false
  }

  const checks = Array.from({ length: offStageSteps / offStageEvery + 1 }, (_, index) => step - index * offStageEvery)

  return checks.every((at) => !isOverGround(match, player, at))
}

function launchesOf({ source }: DodgeSource): ReplayLaunch[] {
  return source.launches ?? []
}

// the step they lost the stock at without having stood on anything since the dodge
export function lostInAirAt(match: DodgeSource, { player, step }: DodgeEvent): number | null {
  const lost = (match.source.events ?? []).find(
    (event) => event.type === 'ko' && event.player === player && event.step > step,
  )

  if (!lost) {
    return null
  }

  const landed = (stateOf(match, player)?.inAir ?? []).find(([at, isInAir]) => at > step && !isInAir)

  return landed === undefined || landed[0] > lost.step ? lost.step : null
}

export function hasDodgeBetween(match: DodgeSource, slot: number, fromStep: number, toStep: number): boolean {
  return dodgeEventsOf(match, slot).some(({ step }) => step > fromStep && step < toStep)
}

// the first hit an enemy landed on them in a stretch
export function hitTaken(match: DodgeSource, slot: number, fromStep: number, toStep: number): ReplayLaunch | null {
  const enemies = new Set(match.enemiesOf(slot))

  const isTaken = (launch: ReplayLaunch) =>
    launch.victim === slot && enemies.has(launch.attacker) && launch.step >= fromStep && launch.step <= toStep

  return launchesOf(match).find(isTaken) ?? null
}

// the enemy who landed the last hit on them before a step
export function lastHitBy(match: DodgeSource, slot: number, beforeStep: number): number | null {
  const enemies = new Set(match.enemiesOf(slot))

  const taken = launchesOf(match).filter(
    (launch) => launch.victim === slot && enemies.has(launch.attacker) && launch.step < beforeStep,
  )

  return taken.at(-1)?.attacker ?? null
}

// the first hit they landed on an enemy in a stretch
export function hitLanded(match: DodgeSource, slot: number, fromStep: number, toStep: number): ReplayLaunch | null {
  const enemies = new Set(match.enemiesOf(slot))

  const isLanded = (launch: ReplayLaunch) =>
    launch.attacker === slot && enemies.has(launch.victim) && launch.step >= fromStep && launch.step <= toStep

  return launchesOf(match).find(isLanded) ?? null
}
