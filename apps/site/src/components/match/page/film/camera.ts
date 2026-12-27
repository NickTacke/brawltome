import type { Rect } from '@brawltome/replay-core'
import { cameraBoundsOf, positionAt } from '@brawltome/replay-core'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import type { MatchReplay } from '../replay/match-replay'
import type { Point } from '../replay/point'
import type { FilmPlan } from './pace'

// a camera of the film's own, which stands still: one picture that holds everybody of the clip from its start to its
// end. only where that would make them small, as for a stock that is taken, does it move, in one slow glide that is on
// its way before the hit lands and never faster than the eye follows

// from the feet, a player's position, up to over the head, in level units
const headAbove = 200
// the move's name is drawn under the feet of who landed it, this many pixels tall with its gap
const labelPx = 46
const room = { x: 400, y: 100 }
// a small picture is this many level units wide at its closest and a large one that many, so fighters come out about
// as tall on the page whatever the picture's size
const closest = { smallPx: 320, small: 760, largePx: 800, large: 1100 }

const sampleSteps = 2
// up to this many times its closest, which is still closer than the replay itself, a picture stands still
const stillUpTo = 2
// one that moves is never closer than this share of the picture that would hold the whole clip
const closestShare = 0.55
// how far a glide reaches each way, in samples: a third of a second, twice over
const glideReach = 10

export type FilmShape = {
  aspectRatio: number
  widthPx: number
  // up to how many times its closest the picture stands still, for one that has to follow sooner than a film does
  stillUpTo?: number
}

type Framing = { x: number; y: number; width: number }

type Shot = {
  replay: MatchReplay
  clip: Clip
  shape: FilmShape
  // as far as the game's own camera goes. past it a level's art ends, and who is knocked out leaves the picture there
  bounds: Rect
  narrowest: number
  firstHitStep: number
  lastHitStep: number
  // once out, a player is put back at the start, which the camera must not follow
  lastStep: number
}

function within(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(high, low))
}

export function narrowestFor(widthPx: number): number {
  const { smallPx, small, largePx, large } = closest
  const share = (widthPx - smallPx) / (largePx - smallPx)

  return within(small + share * (large - small), small, large)
}

function shotOf(replay: MatchReplay, clip: Clip, shape: FilmShape): Shot {
  const { source, timeline } = replay
  const { startMs, hits, ko } = clip

  return {
    replay,
    clip,
    shape,
    bounds: cameraBoundsOf(timeline),
    narrowest: narrowestFor(shape.widthPx),
    firstHitStep: stepOfTime(source, startMs + (hits[0]?.offsetMs ?? 0)),
    lastHitStep: stepOfTime(source, startMs + (hits.at(-1)?.offsetMs ?? 0)),
    lastStep: ko ? stepOfTime(source, ko.timeMs) - 1 : timeline.endStep,
  }
}

// what a player takes of the picture at a step: from over the head to under the move's name. past the bounds they
// count as on their edge
function bodyAt({ replay, clip, bounds, lastStep, narrowest, shape }: Shot, slot: number, step: number): Point[] {
  const feet = positionAt(replay.timeline, slot, slot === clip.ko?.victim ? Math.min(step, lastStep) : step)

  if (!feet) {
    return []
  }

  const labelBelow = (labelPx * narrowest) / shape.widthPx
  const x = within(feet.x, bounds.x, bounds.x + bounds.width)
  const yOf = (y: number) => within(y, bounds.y, bounds.y + bounds.height)

  return [
    { x, y: yOf(feet.y - headAbove) },
    { x, y: yOf(feet.y + labelBelow) },
  ]
}

function frame(points: Point[], { bounds, narrowest, shape }: Shot): Framing | null {
  if (points.length === 0) {
    return null
  }

  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const width = Math.max(right - left + room.x, (bottom - top + room.y) * shape.aspectRatio, narrowest)
  const widest = Math.min(bounds.width, bounds.height * shape.aspectRatio)

  return { x: (left + right) / 2, y: (top + bottom) / 2, width: Math.min(width, widest) }
}

// how much wider the picture gets for who is on their way to the first hit, and for who a last hit that takes no stock
// sends away, against the picture of that hit
const comingWiden = 1.8
const goingWiden = 1.5

// where somebody counts as being before a first or after a last hit: no further from where it landed than the picture
// opens up for them. past that they are out of it, which reads better than two specks on the whole stage
function keptNear(point: Point, landing: Framing, widen: number, { shape }: Shot): Point {
  const width = landing.width * widen
  const reach = { x: (width - room.x) / 2, y: (width / shape.aspectRatio - room.y) / 2 }

  return {
    x: within(point.x, landing.x - reach.x, landing.x + reach.x),
    y: within(point.y, landing.y - reach.y, landing.y + reach.y),
  }
}

function bodiesOf(shot: Shot, step: number): Point[] {
  return shot.clip.slots.flatMap((slot) => bodyAt(shot, slot, step))
}

function bodiesNear(shot: Shot, step: number, hitStep: number, widen: number): Point[] {
  const landing = frame(bodiesOf(shot, hitStep), shot)

  return landing ? bodiesOf(shot, step).map((point) => keptNear(point, landing, widen, shot)) : bodiesOf(shot, step)
}

// who is nearest to where the first hit lands, all the way there, so the film never starts on an empty stage
function firstToCome(shot: Shot, step: number): Point[] {
  const landing = frame(bodiesOf(shot, shot.firstHitStep), shot)
  const bodies = shot.clip.slots.map((slot) => bodyAt(shot, slot, step)).filter((body) => body.length > 0)
  const awayFrom = ([point]: Point[]) => (landing && point ? Math.hypot(point.x - landing.x, point.y - landing.y) : 0)

  return bodies.toSorted((left, right) => awayFrom(left) - awayFrom(right))[0] ?? []
}

// what a picture has to hold at a step: everybody of the clip, as far as they are near its hits
function bodiesAt(shot: Shot, step: number): Point[] {
  if (step < shot.firstHitStep) {
    return [...bodiesNear(shot, step, shot.firstHitStep, comingWiden), ...firstToCome(shot, step)]
  }

  // a stock that is taken is followed all the way out
  if (step <= shot.lastHitStep || shot.clip.ko) {
    return bodiesOf(shot, step)
  }

  return bodiesNear(shot, step, shot.lastHitStep, goingWiden)
}

function averageOf(framings: Framing[]): Framing | null {
  if (framings.length === 0) {
    return null
  }

  const mean = (read: (framing: Framing) => number) =>
    framings.reduce((sum, framing) => sum + read(framing), 0) / framings.length

  return { x: mean(({ x }) => x), y: mean(({ y }) => y), width: mean(({ width }) => width) }
}

type Range = { fromStep: number; toStep: number }

function around<Sample>(samples: Sample[], index: number, reach: number): Sample[] {
  return samples.slice(Math.max(index - reach, 0), index + reach + 1)
}

function smoothed(framings: Array<Framing | null>): Array<Framing | null> {
  return framings.map((_, index) =>
    averageOf(around(framings, index, glideReach).filter((framing) => framing !== null)),
  )
}

// a picture for every sample, or the one that holds them all. each picture of a glide holds where the players are for as
// long as the glide reaches, so the mean of the pictures around a moment still has everybody of that moment in it
function framingsOf(shot: Shot, { fromStep, toStep }: Range): Array<Framing | null> {
  const count = Math.ceil((toStep - fromStep) / sampleSteps) + 1
  const reach = glideReach * 2

  // the glide looks past both ends of the film, so it does not start or stop with it
  const bodies = Array.from({ length: count + reach * 2 }, (_, index) =>
    bodiesAt(shot, fromStep + (index - reach) * sampleSteps),
  )

  const whole = frame(bodies.slice(reach, reach + count).flat(), shot)

  if (!whole || whole.width <= shot.narrowest * (shot.shape.stillUpTo ?? stillUpTo)) {
    return [whole]
  }

  const wide = { ...shot, narrowest: Math.max(shot.narrowest, whole.width * closestShare) }
  const framings = bodies.map((_, index) => frame(around(bodies, index, reach).flat(), wide))

  return smoothed(smoothed(framings)).slice(reach, reach + count)
}

function between(from: Framing, to: Framing, share: number): Framing {
  const mix = (low: number, high: number) => low + (high - low) * share

  return { x: mix(from.x, to.x), y: mix(from.y, to.y), width: mix(from.width, to.width) }
}

function viewOf({ x, y, width }: Framing, { bounds, shape }: Shot): Rect {
  const height = width / shape.aspectRatio

  return {
    x: within(x - width / 2, bounds.x, bounds.x + bounds.width - width),
    y: within(y - height / 2, bounds.y, bounds.y + bounds.height - height),
    width,
    height,
  }
}

// what a film shows at each step of a clip; the whole stage when nobody of the clip is in play
export function filmCamera(
  replay: MatchReplay,
  clip: Clip,
  { fromMs, toMs }: FilmPlan,
  shape: FilmShape,
): (step: number) => Rect | undefined {
  const shot = shotOf(replay, clip, shape)
  const fromStep = stepOfTime(replay.source, fromMs)
  const framings = framingsOf(shot, { fromStep, toStep: stepOfTime(replay.source, toMs) })

  return (step) => {
    const at = within((step - fromStep) / sampleSteps, 0, framings.length - 1)
    const from = framings[Math.floor(at)]
    const to = framings[Math.ceil(at)]

    if (!from || !to) {
      return undefined
    }

    return viewOf(between(from, to, at - Math.floor(at)), shot)
  }
}
