import type { Point } from '../replay/point'
import type { DodgeSide } from './dodge-parts'
import type { DodgeWay } from './dodge-ways'

// what a ring is drawn in, in its own units: the player stands in the middle of the ways, the enemies they dodged
// towards or away from at the far right, and the words of the two sides next to their ways, where none reaches
export type RingFrame = {
  size: { width: number; height: number }
  middle: Point
  // the middle holds the player and the figure of the dodges on the spot, this far out
  middleRadius: number
  // how far a way can reach
  outerRadius: number
  // the room at the far right for the enemies
  towardsRoom: number
}

// the panel's ring: nearly as tall as wide, so it fills the panel. the room at the far right is a whole legend wide
export const ringFrame: RingFrame = {
  size: { width: 470, height: 428 },
  middle: { x: 194, y: 214 },
  middleRadius: 58,
  outerRadius: 186,
  towardsRoom: 84,
}

const gap = 6
const shortest = 12

// the ring of the dodges on the spot has one thickness, however many they are, so it takes no room from the ways
export const spotRing = 14

export type RingWay = Exclude<DodgeWay, 'spot'>

// where a way points, clockwise from the right, where the enemy is. the diagonals lean to their side
const turns: Record<RingWay, number> = {
  in: 0,
  'down-in': 40,
  down: 90,
  'down-out': 140,
  out: 180,
  'up-out': 220,
  up: 270,
  'up-in': 320,
}

export const ringWays: RingWay[] = ['up-out', 'up', 'up-in', 'out', 'in', 'down-out', 'down', 'down-in']

// how much of the circle a way takes. the three ways of a side stand a hairline apart, so they read as one fan
// that the side's figure is for, with a clear gap to up and down
const sideSpread = 39
const betweenSpread = 36

function spreadOf(way: RingWay): number {
  return way === 'up' || way === 'down' ? betweenSpread : sideSpread
}

// where the pieces of a ring stand. the dodges on the spot are a ring round the middle, the ways begin past it
export type RingLayout = {
  inner: number
  // how far out a way of this many dodges goes
  reachOf: (way: RingWay, count: number) => number
}

// where the ring of the dodges on the spot begins
export function ringFromOf(frame: RingFrame): number {
  return frame.middleRadius + 2
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

type Turned = (degrees: number, radius: number) => Point

function turnedIn({ middle }: RingFrame): Turned {
  return (degrees, radius) => ({
    x: middle.x + Math.cos(radians(degrees)) * radius,
    y: middle.y + Math.sin(radians(degrees)) * radius,
  })
}

function said({ x, y }: Point): string {
  return `${x.toFixed(1)} ${y.toFixed(1)}`
}

// every dodge of a way has the same area, and a way is a piece of a ring that grows outward
function layoutFor(frame: RingFrame, area: number, hasSpot: boolean): RingLayout {
  const inner = (hasSpot ? ringFromOf(frame) + spotRing : frame.middleRadius) + gap

  return {
    inner,
    // a way of one dodge beside one of thirty is still a piece to see and to point at
    reachOf: (way, count) =>
      Math.max(Math.sqrt(inner ** 2 + (count * area * 2) / radians(spreadOf(way))), inner + shortest),
  }
}

export type RingCount = { way: RingWay; total: number }

// the largest area of a dodge that lets every way end inside the edge
export function layoutOf(frame: RingFrame, counts: RingCount[], hasSpot: boolean): RingLayout {
  const { inner } = layoutFor(frame, 0, hasSpot)
  const room = frame.outerRadius ** 2 - inner ** 2

  const areas = counts
    .filter(({ total }) => total > 0)
    .map(({ way, total }) => (room * radians(spreadOf(way))) / (2 * total))

  return layoutFor(frame, areas.length > 0 ? Math.min(...areas) : 0, hasSpot)
}

// the point of a way at a distance from the middle
export function wayPoint(frame: RingFrame, way: RingWay, radius: number): Point {
  return turnedIn(frame)(turns[way], radius)
}

// the sides and the far end of a way, without the end at the ball
export function wedgeSides(frame: RingFrame, way: RingWay, fromRadius: number, toRadius: number): string {
  const pointAt = turnedIn(frame)
  const [from, to] = [turns[way] - spreadOf(way) / 2, turns[way] + spreadOf(way) / 2]

  return [
    `M ${said(pointAt(from, fromRadius))}`,
    `L ${said(pointAt(from, toRadius))}`,
    `A ${toRadius} ${toRadius} 0 0 1 ${said(pointAt(to, toRadius))}`,
    `L ${said(pointAt(to, fromRadius))}`,
  ].join(' ')
}

// a way's piece of the ring between two distances
export function wedgeShape(frame: RingFrame, way: RingWay, fromRadius: number, toRadius: number): string {
  const from = turns[way] - spreadOf(way) / 2

  return [
    wedgeSides(frame, way, fromRadius, toRadius),
    `A ${fromRadius} ${fromRadius} 0 0 0 ${said(turnedIn(frame)(from, fromRadius))}`,
    'Z',
  ].join(' ')
}

function shareOf({ size }: RingFrame, { x, y }: Point): string {
  return `${((x / size.width) * 100).toFixed(1)}% ${((y / size.height) * 100).toFixed(1)}%`
}

const ordered = Object.values(turns).toSorted((left, right) => left - right)

// half the way from one turn on to the next one round the circle
function halfTo(from: number, to: number): number {
  return ((to - from + 360) % 360) / 2
}

// the part of the drawing in which a pointer means a way: from a distance outward, half the way to its neighbours
// on either side. in percent of the drawing, for a clip
export function reachArea(frame: RingFrame, way: RingWay, fromRadius: number): string {
  const pointAt = turnedIn(frame)
  const own = turns[way]
  const place = ordered.indexOf(own)
  const from = own - halfTo(ordered.at(place - 1) ?? own, own)
  const to = own + halfTo(own, ordered[(place + 1) % ordered.length] ?? own)
  const far = frame.size.width

  return [pointAt(from, fromRadius), pointAt(from, far), pointAt(own, far), pointAt(to, far), pointAt(to, fromRadius)]
    .map((point) => shareOf(frame, point))
    .join(', ')
}

// the middle of the drawing up to a distance, in percent of the drawing, for a clip
export function middleArea(frame: RingFrame, radius: number): string {
  const across = ((radius / frame.size.width) * 100).toFixed(1)
  const down = ((radius / frame.size.height) * 100).toFixed(1)

  return `${across}% ${down}% at ${shareOf(frame, frame.middle)}`
}

const sideWays: Record<DodgeSide, RingWay[]> = {
  towards: ['up-in', 'in', 'down-in'],
  away: ['up-out', 'out', 'down-out'],
}

// how far the pieces of a side go: outward from the middle at most, and over and under the middle within a stretch
// of the way outward
export type FanExtent = { reach: number; over: number; under: number }

const turnStep = 1.5
const reachStep = 3

function* pointsOf(way: RingWay, inner: number, reach: number): Generator<Point> {
  for (let turn = turns[way] - spreadOf(way) / 2; turn <= turns[way] + spreadOf(way) / 2; turn += turnStep) {
    for (let radius = reach; radius >= inner; radius -= reachStep) {
      yield { x: Math.abs(Math.cos(radians(turn)) * radius), y: Math.sin(radians(turn)) * radius }
    }
  }
}

// read off points of the pieces, which is exact enough to stand words clear of them
export function fanExtent(
  layout: RingLayout,
  counts: RingCount[],
  side: DodgeSide,
  from: number,
  to: number,
): FanExtent {
  const extent = { reach: layout.inner, over: 0, under: 0 }

  for (const { way, total } of counts.filter((own) => own.total > 0 && sideWays[side].includes(own.way))) {
    const reach = layout.reachOf(way, total)

    extent.reach = Math.max(extent.reach, reach)

    for (const { x, y } of pointsOf(way, layout.inner, reach)) {
      if (x >= from && x <= to) {
        extent.over = Math.max(extent.over, -y)
        extent.under = Math.max(extent.under, y)
      }
    }
  }

  return extent
}
