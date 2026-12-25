// the game takes a step every 16 ms, which no screen refreshes at. so everybody is drawn between where the last two steps
// have them, as far along as the time says: smooth on any screen, for one step's delay. how they look has no delay

import type { Match } from '@brawltome/match-drawing'
import type { ReplayObject, ReplayPlayerState, ReplayTimelineInput } from '@brawltome/replay-core'
import { STEP_MS } from '../game/pace'

type PositionTrack = ReplayTimelineInput['positions']['slots'][number]
type MatchFrom = (source: ReplayTimelineInput) => Match
export type Moment = { match: Match; step: number }

// further than this in one step, in level units, is a jump to another place and not a move
const farthestPerStep = 220
// longer apart than this isn't one movement any more
const mostSteps = 4

const keyOf = (object: ReplayObject) => `${object.from} ${object.class} ${object.owner}`

function trackBetween(before: PositionTrack | undefined, after: PositionTrack, steps: number): PositionTrack {
  const [fromX, fromY] = [before?.x.at(-1), before?.y.at(-1)]
  const [toX, toY] = [after.x.at(-1), after.y.at(-1)]

  if (fromX === undefined || fromY === undefined || toX === undefined || toY === undefined) {
    return after
  }

  const isJump = Math.hypot(toX - fromX, toY - fromY) > farthestPerStep * steps

  const placesFrom = (from: number, to: number) =>
    Array.from({ length: steps + 1 }, (_, step) => (isJump ? to : from + ((to - from) * step) / steps))

  return { slot: after.slot, from: after.from - steps, x: placesFrom(fromX, toX), y: placesFrom(fromY, toY) }
}

type Animation = ReplayPlayerState['animation']
type Transform = ReplayObject['transform']

// what a step says, for the whole way to it
function heldFrom<Value>(list: Array<[number, Value]> | undefined, startStep: number) {
  return list?.slice(-1).map(([, value]): [number, Value] => [startStep, value])
}

function animationFrom(animation: Animation, startStep: number): Animation {
  return animation.slice(-1).map(([, index, frame]) => [startStep, index, frame, 0])
}

// a look can't be between two steps, so it is the newer one's from the start. waiting for the end of the way there would
// show every press a step later
function stateFrom(state: ReplayPlayerState, startStep: number): ReplayPlayerState {
  return {
    ...state,
    animation: animationFrom(state.animation, startStep),
    status: heldFrom(state.status, startStep),
    damage: heldFrom(state.damage, startStep),
    weapon: heldFrom(state.weapon, startStep),
    facingRight: heldFrom(state.facingRight, startStep),
    hitstun: heldFrom(state.hitstun, startStep),
    airJumpsUsed: heldFrom(state.airJumpsUsed, startStep),
    invulnerable: heldFrom(state.invulnerable, startStep),
    afterRespawn: heldFrom(state.afterRespawn, startStep),
    lastHit: heldFrom(state.lastHit, startStep),
    look: heldFrom(state.look, startStep),
    order: heldFrom(state.order, startStep),
  }
}

// how it is turned is the newer step's too: halfway to its mirror image an object would be flat
function transformBetween(before: Transform, after: Transform, startStep: number): Transform {
  const last = before.at(-1)

  if (!last) {
    return after
  }

  const start = after.slice(0, 1).map(([, a, b, c, d]): Transform[number] => [startStep, a, b, c, d, last[5], last[6]])

  return [...start, ...after]
}

// the same goes for objects, and only where they are is in between
function objectsBetween(before: ReplayObject[], after: ReplayObject[], startStep: number): ReplayObject[] {
  const transforms = new Map(before.map((object) => [keyOf(object), object.transform]))

  return after.map((object) => ({
    ...object,
    from: startStep,
    animation: animationFrom(object.animation, startStep),
    transform: transformBetween(transforms.get(keyOf(object)) ?? [], object.transform, startStep),
    alpha: heldFrom(object.alpha, startStep),
    order: heldFrom(object.order, startStep),
  }))
}

// two steps as one match, which can be drawn at any point between them. undefined for steps too far apart
export function joinSteps(before: Match, after: Match, matchFrom: MatchFrom): Match | undefined {
  const [old, now] = [before.source, after.source]
  const steps = now.endStep - old.endStep

  if (steps < 1 || steps > mostSteps) {
    return undefined
  }

  const slots = now.positions.slots.map((track) =>
    trackBetween(
      old.positions.slots.find(({ slot }) => slot === track.slot),
      track,
      steps,
    ),
  )

  return matchFrom({
    ...now,
    startStep: old.endStep,
    state: now.state.map((own) => stateFrom(own, old.endStep)),
    positions: { ...now.positions, slots },
    objects: objectsBetween(old.objects ?? [], now.objects ?? [], old.endStep),
  })
}

type Movement = { match: Match; from: number; end: number }
export type Arrival = { askedAt: number | null; arrivedAt: number; owed: number }

// what to draw of the live game at any moment
export function createBetweenSteps(matchFrom: MatchFrom) {
  // the last few movements, as the one shown may still be going when the next comes in
  let movements: Movement[] = []
  let last: Match | undefined
  // the step due at a time, and how long a step takes to come in
  let dueStep = 0
  let dueAt = 0
  let waitMs = 0

  return {
    // askedAt is the picture the step was asked for
    add: (match: Match, { askedAt, arrivedAt, owed }: Arrival) => {
      const end = match.source.endStep
      const joined = last && joinSteps(last, match, matchFrom)

      movements = joined
        ? [...movements.slice(-2), { match: joined, from: joined.source.startStep, end }]
        : [{ match, from: end, end }]

      last = match
      dueStep = end - 1 + owed
      dueAt = askedAt ?? arrivedAt
      // a step has to be in before it is due. the wait follows the slowest lately, and shrinks again slowly
      waitMs = Math.max(arrivedAt - dueAt, waitMs * 0.985)
    },
    // the match and how far into it at this moment
    at: (nowMs: number, speed: number): Moment | undefined => {
      const newest = movements.at(-1)

      if (!newest) {
        return undefined
      }

      const due = dueStep + ((nowMs - dueAt - Math.min(waitMs, STEP_MS)) * speed) / STEP_MS
      const step = Math.min(Math.max(due, movements[0].from), newest.end)
      const { match } = movements.find((movement) => movement.end >= step) ?? newest

      return { match, step }
    },
    clear: () => {
      movements = []
      last = undefined
      waitMs = 0
    },
  }
}
