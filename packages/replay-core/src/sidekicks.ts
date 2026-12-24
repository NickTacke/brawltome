// the sidekick each player has: it flies about near the top of the view, comes for them after a ko, carries them back
// in and lets go. no Node APIs
import type { AnimationRun, FrameCount, TransformKey } from './animation.ts'
import { keyAt, shownFrameAt } from './animation.ts'
import { cameraBoundsOf } from './bounds.ts'
import { stepMsOf } from './clock.ts'
import type { Matrix, Rect } from './geometry.ts'
import { positionAt } from './motion.ts'
import { randomsFrom } from './random.ts'
import type { Flight } from './sidekick-flight.ts'
import { flightAnywhereIn, settle, turnTo, waitOneStep } from './sidekick-flight.ts'
import { lastAt, valueAt } from './steps.ts'
import type { Timeline } from './timeline.ts'
import type { LevelTint, Tint } from './tint.ts'
import { levelTintOf } from './tint.ts'

// passing is one that flies across the stage for a gadget, hidden one out of sight in its player's taunt, and gone one
// whose player is out of the match
export type SidekickState = 'waiting' | 'coming' | 'carrying' | 'dropping' | 'passing' | 'hidden' | 'gone'

export type Sidekick = {
  slot: number
  file: string
  class: string
  look?: number
  // the level's colour on it while it waits and comes
  tint?: LevelTint
  // where it waits
  area: Rect
  states: Array<[number, SidekickState]>
  animation: AnimationRun[]
  // only while it carries, drops or passes, when its place is the match's
  transform: TransformKey[]
}

// where the game draws a sidekick: between the backdrop and the level's own platforms, under every player or over them
export type SidekickLayer = 'behindLevel' | 'underPlayers' | 'overPlayers'

export type SidekickPose = {
  slot: number
  state: Exclude<SidekickState, 'hidden' | 'gone'>
  // steps since it started on its state
  stepsInState: number
  animationIndex: number // into the timeline's objectAnimations
  look: string // "-", or the index into the timeline's objectLooks
  frame: number
  matrix: Matrix // its own units to level units
  tint: Tint | undefined
  layer: SidekickLayer
}

export type SidekickTrack = {
  // the sidekicks shown at a step, in the view the camera has then
  at(step: number, view: Rect, frameCount?: FrameCount): SidekickPose[]
}

type Stretch = { from: number; to: number; state: SidekickState }

type Point = { x: number; y: number }

// how long it takes to come for a player who was knocked out
const COMING_MS = 1500

// one step of a path: x, y, scale, share of the level's colour, and 1 when it faces left
const FIELDS = 5

// above the view, where one comes from that was out of sight
const OUT_OF_SIGHT = 50

// the part of its way to the middle of the camera bounds a view that shows a point of them would still leave it
const NEAREST = 0.75

const LAYERS = {
  waiting: 'behindLevel',
  coming: 'behindLevel',
  carrying: 'underPlayers',
  dropping: 'underPlayers',
  passing: 'overPlayers',
} as const

const isFree = (state: SidekickState | undefined) => state === 'waiting' || state === 'coming'

// the states in which its place is the match's
const isRecorded = (state: SidekickState | undefined) =>
  state === 'carrying' || state === 'dropping' || state === 'passing'

// recordedPlaceAt puts a sidekick's place in the match at a step into a matrix. it holds the last one before it is free:
// one that stays put has no more keys, and the next is where it lifts its player the next time
function recordedPlaceAt({ states, transform }: Sidekick, step: number, into: Matrix): boolean {
  const following = states.slice(lastAt(states, Math.floor(step)) + 1)
  const freeFrom = following.find(([, state]) => !isRecorded(state))?.[0] ?? Infinity
  const lastKey = transform[lastAt(transform, freeFrom - 1)]

  return keyAt(transform, Math.min(step, lastKey?.[0] ?? step), into)
}

const middleOf = ({ x, y, width, height }: Rect): Point => ({ x: x + width / 2, y: y + height / 2 })

const nearnessAlong = (shown: number, whole: number) => NEAREST + (1 - NEAREST) * (shown / whole)

// a free sidekick is drawn nearer to the middle of the view, and smaller, the less of the camera bounds is in it
const nearnessOf = (view: Rect, bounds: Rect): Point => ({
  x: nearnessAlong(view.width, bounds.width),
  y: nearnessAlong(view.height, bounds.height),
})

function drawnPlaceOf(place: Point, view: Rect, bounds: Rect): Point {
  const middle = middleOf(view)
  const nearness = nearnessOf(view, bounds)

  return { x: middle.x + (place.x - middle.x) * nearness.x, y: middle.y + (place.y - middle.y) * nearness.y }
}

// the place that is drawn at a point, so one that starts to wait goes on from where it was
function placeDrawnAt(drawn: Point, view: Rect, bounds: Rect): Point {
  const middle = middleOf(view)
  const nearness = nearnessOf(view, bounds)

  return { x: middle.x + (drawn.x - middle.x) / nearness.x, y: middle.y + (drawn.y - middle.y) / nearness.y }
}

function stretchesOf({ states }: Sidekick, endStep: number): Stretch[] {
  return states.map(([from, state], index) => ({
    from: Math.max(0, from),
    to: states[index + 1]?.[0] ?? endStep + 1,
    state,
  }))
}

type Flying = { timeline: Timeline; sidekick: Sidekick; bounds: Rect; viewAt: (step: number) => Rect }

// one that was out of sight comes from over the view
function flightFromOverView(flying: Flying, flight: Flight, step: number): Flight {
  const { timeline, sidekick, bounds, viewAt } = flying
  const view = viewAt(step)
  const above = { x: middleOf(view).x, y: view.y - OUT_OF_SIGHT }
  const isFacingLeft = valueAt(timeline.state[String(sidekick.slot)]?.facingRight, step) ?? true

  return { ...flight, ...placeDrawnAt(above, view, bounds), isFacingLeft, isReturning: true, target: undefined }
}

// one whose place was the match's goes on from where that was last. it starts to wait where it was drawn, but one that
// comes for its player at once keeps its place as it was, and so jumps nearer to the middle of a close view, as in the
// game
function flightFromMatch(flying: Flying, flight: Flight, { from, state }: Stretch): Flight {
  const { sidekick, bounds, viewAt } = flying
  const matrix: Matrix = [1, 0, 0, 1, 0, 0]

  if (!recordedPlaceAt(sidekick, from - 1, matrix)) {
    return flight
  }

  const [a, , , , x, y] = matrix
  const place = state === 'waiting' ? placeDrawnAt({ x, y }, viewAt(from), bounds) : { x, y }

  return { ...flight, ...place, isFacingLeft: a < 0, isReturning: true, target: undefined }
}

// flightAtStartOf is a flight as a stretch finds it, after the state before
function flightAtStartOf(flying: Flying, last: Flight, stretch: Stretch, before: SidekickState | undefined): Flight {
  // it was drawn at its full size and in its own colours
  const flight = isRecorded(before) ? { ...last, scale: 1, share: 0 } : last

  if (!isFree(stretch.state)) {
    return flight
  }

  if (before === 'hidden') {
    return flightFromOverView(flying, flight, stretch.from)
  }

  return isRecorded(before) ? flightFromMatch(flying, flight, stretch) : flight
}

// comes for its player slowly first, and is there when it lifts them
function comingAt(start: Flight, player: Point, part: number): Point {
  return { x: start.x + part ** 2 * (player.x - start.x), y: start.y + part ** 2 * (player.y - start.y) }
}

// wayOf is how a free sidekick goes on from each step of a stretch to the next
function wayOf(
  flying: Flying,
  random: () => number,
  start: Flight,
  stretch: Stretch,
  next: SidekickState | undefined,
): (flight: Flight, step: number) => Flight {
  const { timeline, sidekick } = flying
  const stepMs = stepMsOf(timeline)
  const { from, to, state } = stretch

  if (state === 'waiting') {
    return (flight, step) => waitOneStep(flight, sidekick.area, step * stepMs, random)
  }

  const player = positionAt(timeline, sidekick.slot, from) ?? start
  // the match can end, or its player leave, before it gets there
  const steps = next === 'carrying' ? to - from : COMING_MS / stepMs

  return (flight, step) => turnTo(flight, comingAt(start, player, Math.min(1, (step - from) / steps)))
}

// flightsOf plays a sidekick through the match, for the steps its place isn't recorded
function flightsOf(flying: Flying): Float32Array {
  const { timeline, sidekick } = flying
  const flights = new Float32Array(Math.max(0, timeline.endStep + 1) * FIELDS)
  const random = randomsFrom(sidekick.slot * 7919 + timeline.endStep)
  const stretches = stretchesOf(sidekick, timeline.endStep)
  let flight = flightAnywhereIn(sidekick.area, random)

  for (const [index, stretch] of stretches.entries()) {
    const { from, to, state } = stretch

    flight = flightAtStartOf(flying, flight, stretch, stretches[index - 1]?.state)

    // out of sight it goes on to shrink and to take on the level's colour
    if (state === 'hidden') {
      flight = settle(flight, to - from)
    }

    if (!isFree(state)) {
      continue
    }

    const goOn = wayOf(flying, random, flight, stretch, stretches[index + 1]?.state)

    for (let step = from; step < Math.min(to, timeline.endStep + 1); step++) {
      flight = goOn(flight, step)
      flights.set([flight.x, flight.y, flight.scale, flight.share, flight.isFacingLeft ? 1 : 0], step * FIELDS)
    }
  }

  return flights
}

type Shown = Pick<SidekickPose, 'matrix' | 'tint'>

// between two steps it is on its way from one to the other, but never past the last one it is free
function freeAt(flying: Flying, flights: Float32Array, step: number, view: Rect): Shown {
  const { sidekick, bounds } = flying
  const whole = Math.floor(step)
  const next = isFree(valueAt(sidekick.states, whole + 1)) && whole < flying.timeline.endStep ? whole + 1 : whole

  const fieldAt = (field: number) => {
    const now = flights[whole * FIELDS + field]

    return now + (flights[next * FIELDS + field] - now) * (step - whole)
  }

  const place = drawnPlaceOf({ x: fieldAt(0), y: fieldAt(1) }, view, bounds)
  const nearness = nearnessOf(view, bounds)
  const size = fieldAt(2) * Math.min(nearness.x, nearness.y)
  const isFacingLeft = flights[whole * FIELDS + 4] === 1

  return {
    matrix: [isFacingLeft ? -size : size, 0, 0, size, place.x, place.y],
    tint: sidekick.tint && levelTintOf(sidekick.tint, fieldAt(3)),
  }
}

function recordedAt({ sidekick }: Flying, step: number): Shown | undefined {
  const matrix: Matrix = [1, 0, 0, 1, 0, 0]

  return recordedPlaceAt(sidekick, step, matrix) ? { matrix, tint: undefined } : undefined
}

function poseOf(
  flying: Flying,
  flights: () => Float32Array,
  shown: { step: number; view: Rect; frameCount?: FrameCount },
): SidekickPose | undefined {
  const { sidekick } = flying
  const whole = Math.floor(shown.step)
  const index = lastAt(sidekick.states, whole)
  const [from, state] = sidekick.states[index] ?? []

  if (from === undefined || state === undefined || state === 'hidden' || state === 'gone') {
    return undefined
  }

  const look = sidekick.look === undefined ? '-' : String(sidekick.look)
  const drawn = shownFrameAt(sidekick.animation, whole, look, shown.frameCount)
  const place = isFree(state) ? freeAt(flying, flights(), shown.step, shown.view) : recordedAt(flying, shown.step)

  if (!drawn || !place) {
    return undefined
  }

  return { slot: sidekick.slot, state, stepsInState: whole - from, ...drawn, look, ...place, layer: LAYERS[state] }
}

// sidekickTrack plays the match's sidekicks. they fly by the camera while they are free, so viewAt gives the view at
// any step of the match, and each camera has a track of its own
export function sidekickTrack(timeline: Timeline, viewAt: (step: number) => Rect): SidekickTrack {
  const bounds = cameraBoundsOf(timeline)

  const players = (timeline.sidekicks ?? []).map((sidekick) => {
    const flying = { timeline, sidekick, bounds, viewAt }
    let flights: Float32Array | undefined

    // played through on the first draw, as a page may never show them
    const flightsOnce = () => (flights ??= flightsOf(flying))

    return (step: number, view: Rect, frameCount?: FrameCount) =>
      poseOf(flying, flightsOnce, { step, view, frameCount })
  })

  return {
    at: (step, view, frameCount) => {
      const shown = Math.max(0, Math.min(timeline.endStep, step))

      return players.flatMap((poseAt) => poseAt(shown, view, frameCount) ?? [])
    },
  }
}
