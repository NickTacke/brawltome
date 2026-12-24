// the game takes a step every 16 ms, which no screen refreshes at. so a picture is drawn between the last two steps, as
// far along as the time says: smooth on any screen, for one step's delay
import type { ReplayObject, ReplayPlayerState, ReplayTimelineInput } from '@brawltome/replay-core'
import type { Match } from '@brawltome/replay-drawing'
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

function follow<Value>(before: Value[] | undefined, after: Value[] | undefined): Value[] | undefined {
  return before && after ? [...before.slice(-1), ...after] : after
}

function stateBetween(before: ReplayPlayerState | undefined, after: ReplayPlayerState): ReplayPlayerState {
  if (!before) {
    return after
  }

  return {
    ...after,
    animation: [...before.animation.slice(-1), ...after.animation],
    status: follow(before.status, after.status),
    damage: follow(before.damage, after.damage),
    weapon: follow(before.weapon, after.weapon),
    facingRight: follow(before.facingRight, after.facingRight),
    hitstun: follow(before.hitstun, after.hitstun),
    airJumpsUsed: follow(before.airJumpsUsed, after.airJumpsUsed),
    invulnerable: follow(before.invulnerable, after.invulnerable),
    afterRespawn: follow(before.afterRespawn, after.afterRespawn),
    lastHit: follow(before.lastHit, after.lastHit),
    look: follow(before.look, after.look),
    order: follow(before.order, after.order),
  }
}

function objectsBetween(before: ReplayObject[], after: ReplayObject[], endStep: number): ReplayObject[] {
  const left = new Map(before.map((object) => [keyOf(object), object]))

  const there = after.map((object): ReplayObject => {
    const last = left.get(keyOf(object))

    left.delete(keyOf(object))

    // it is new at this step
    if (!last) {
      return { ...object, from: Math.max(object.from, endStep) }
    }

    return {
      ...object,
      animation: [...last.animation.slice(-1), ...object.animation],
      transform: [...last.transform.slice(-1), ...object.transform],
      alpha: follow(last.alpha, object.alpha),
      order: follow(last.order, object.order),
    }
  })

  const gone = [...left.values()].map((object) => ({ ...object, to: Math.min(object.to, endStep) }))

  return [...gone, ...there].sort((one, other) => one.from - other.from)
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
    state: now.state.map((own) =>
      stateBetween(
        old.state.find(({ slot }) => slot === own.slot),
        own,
      ),
    ),
    positions: { ...now.positions, slots },
    objects: objectsBetween(old.objects ?? [], now.objects ?? [], now.endStep),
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
