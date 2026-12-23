// where a player is and how fast they move at a step, from the api's motion: a value for every step. without it only the
// place is known, from samples taken every few steps. no Node APIs
import type { ReplayMotion } from './replay-timeline.ts'
import { runningSums } from './running-sums.ts'
import type { Timeline } from './timeline.ts'

type Point = { x: number; y: number }

// a player's feet and velocity at each step from `from`: level units, and level units per 1/24 s. y is down
export type MotionTrack = {
  from: number
  x: Array<number | null>
  y: Array<number | null>
  velocityX: Array<number | null>
  velocityY: Array<number | null>
}

// the api counts places in tenths and velocities in hundredths
const PER_UNIT = { place: 10, velocity: 100 }

const valuesOf = (changes: Array<number | null>, perUnit: number) =>
  runningSums(changes).map((sum) => (sum === null ? null : sum / perUnit))

// motionTracksOf reads the api's motion into the values at each step, keyed by slot
export function motionTracksOf(motion: ReplayMotion[]): Record<string, MotionTrack> {
  const tracks: Record<string, MotionTrack> = {}

  for (const { slot, from, x, y, vx, vy } of motion) {
    tracks[String(slot)] = {
      from,
      x: valuesOf(x, PER_UNIT.place),
      y: valuesOf(y, PER_UNIT.place),
      velocityX: valuesOf(vx, PER_UNIT.velocity),
      velocityY: valuesOf(vy, PER_UNIT.velocity),
    }
  }

  return tracks
}

function pointIn(xs: Array<number | null>, ys: Array<number | null>, index: number): Point | undefined {
  const x = xs[index] ?? null
  const y = ys[index] ?? null

  return x === null || y === null ? undefined : { x, y }
}

const between = (from: Point, to: Point, part: number): Point => ({
  x: from.x + (to.x - from.x) * part,
  y: from.y + (to.y - from.y) * part,
})

function recordedPositionAt(track: MotionTrack | undefined, step: number): Point | undefined {
  if (!track) {
    return undefined
  }

  const index = Math.floor(step - track.from)
  const now = pointIn(track.x, track.y, index)
  const next = pointIn(track.x, track.y, index + 1)

  return now && next ? between(now, next, step - track.from - index) : now
}

function sampledPositionAt(positions: Timeline['positions'], slot: string | number, step: number): Point | undefined {
  const samples = positions[String(slot)]

  if (!samples || typeof samples === 'number' || samples.x.length === 0) {
    return undefined
  }

  const last = samples.x.length - 1
  const at = Math.max(0, Math.min(last, (step - samples.from) / positions.every))
  const index = Math.floor(at)
  const now = pointIn(samples.x, samples.y, index)
  const next = pointIn(samples.x, samples.y, Math.min(last, index + 1))

  return now && next ? between(now, next, at - index) : now
}

// positionAt is where a player's feet are at a step. steps may be fractional, for drawing between steps
export function positionAt(
  timeline: Pick<Timeline, 'positions' | 'motion'>,
  slot: string | number,
  step: number,
): Point | undefined {
  return recordedPositionAt(timeline.motion?.[String(slot)], step) ?? sampledPositionAt(timeline.positions, slot, step)
}

// velocityAt is a player's velocity in the step a fractional one is in, in level units per 1/24 s. only the api's motion
// has it: worked out from the samples it can point well away from where a hit sends them
export function velocityAt(timeline: Timeline, slot: string | number, step: number): Point | undefined {
  const track = timeline.motion?.[String(slot)]

  return track && pointIn(track.velocityX, track.velocityY, Math.floor(step) - track.from)
}
