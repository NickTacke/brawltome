import type { Rect } from '@brawltome/replay-core'
import { positionAt } from '@brawltome/replay-core'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { MatchReplay } from '../replay/match-replay'
import type { Point } from '../replay/point'
import type { Clip } from './clip'

// a camera of the mini player's own, close enough to read a small picture: it waits where the next hit of the clip
// lands, so the players come into the picture for it, and after the hit that takes a stock it goes with the one flying

// from the feet, a player's position, to about the middle of their body, in level units
const bodyMiddle = 110
const room = { x: 620, y: 460 }
const narrowest = 1100
const widest = 2600
const flightWidth = 1500
// the hit itself is seen before the camera goes after them
const followAfterMs = 120

const sampleSteps = 3
// each way, in samples: about a third of a second
const smoothing = 7

type Framing = { x: number; y: number; width: number }

function averageOf(framings: Framing[]): Framing {
  const mean = (read: (framing: Framing) => number) =>
    framings.reduce((sum, framing) => sum + read(framing), 0) / framings.length

  return { x: mean(({ x }) => x), y: mean(({ y }) => y), width: mean(({ width }) => width) }
}

function smooth(framings: Framing[]): Framing[] {
  return framings.map((_, index) => averageOf(framings.slice(Math.max(index - smoothing, 0), index + smoothing + 1)))
}

function frame(points: Point[], aspectRatio: number): Framing | null {
  if (points.length === 0) {
    return null
  }

  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y - bodyMiddle)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const width = Math.max(right - left + room.x, (bottom - top + room.y) * aspectRatio, narrowest)

  return { x: (left + right) / 2, y: (top + bottom) / 2, width: Math.min(width, widest) }
}

// the step of the hit the players are on their way to. after the last one, and in a clip without hits, it is now
function nextHitStep({ source }: MatchReplay, { startMs, hits }: Clip, step: number): number {
  const hitSteps = hits.map(({ offsetMs }) => stepOfTime(source, startMs + offsetMs))

  return hitSteps.find((hitStep) => hitStep >= step) ?? step
}

function framingAt(replay: MatchReplay, clip: Clip, step: number, aspectRatio: number): Framing | null {
  const { source, timeline } = replay
  const { ko } = clip
  const flightStep = ko ? stepOfTime(source, ko.flightFromMs + followAfterMs) : Number.POSITIVE_INFINITY
  // once out, a player is put back at the start, which the camera must not follow
  const lastStep = ko ? stepOfTime(source, ko.timeMs) - 1 : timeline.endStep
  const isFlying = ko !== null && step >= flightStep
  const at = Math.min(isFlying ? step : nextHitStep(replay, clip, step), lastStep)
  const followed = isFlying ? [ko.victim] : clip.slots

  const points = followed.flatMap((slot) => {
    const point = positionAt(timeline, slot, at)

    return point ? [{ x: point.x, y: point.y }] : []
  })

  const framing = frame(points, aspectRatio)

  return framing && isFlying ? { ...framing, width: flightWidth } : framing
}

type Range = { fromStep: number; toStep: number }

// what the mini player shows at each step of a clip; the whole stage when nobody of the clip is in play
export function clipCamera(
  replay: MatchReplay,
  clip: Clip,
  { fromStep, toStep }: Range,
  aspectRatio: number,
): (step: number) => Rect | undefined {
  const count = Math.max(Math.ceil((toStep - fromStep) / sampleSteps), 1) + 1

  const framings = Array.from({ length: count }, (_, index) =>
    framingAt(replay, clip, fromStep + index * sampleSteps, aspectRatio),
  ).filter((framing) => framing !== null)

  const smoothed = smooth(smooth(framings))

  return (step) => {
    const at = Math.min(Math.max((step - fromStep) / sampleSteps, 0), smoothed.length - 1)
    const from = smoothed[Math.floor(at)]
    const to = smoothed[Math.ceil(at)]

    if (!from || !to) {
      return undefined
    }

    const share = at - Math.floor(at)
    const between = (low: number, high: number) => low + (high - low) * share
    const width = between(from.width, to.width)
    const height = width / aspectRatio

    return { x: between(from.x, to.x) - width / 2, y: between(from.y, to.y) - height / 2, width, height }
  }
}
