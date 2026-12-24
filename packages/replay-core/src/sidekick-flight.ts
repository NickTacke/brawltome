// how a sidekick flies about near the top of the view while its player is in play. the game picks each spot at random
// and never tells which, so ours go their own way by the same rule. no Node APIs. the rule is the SpawnBot of 11.02,
// checked against the game's own numbers step by step
import type { Rect } from './geometry.ts'

const FLIGHT = {
  // a target is at most this far from the sidekick on each axis, in level units
  reach: 600,
  // how long it can hang about before it sets off
  longestPauseMs: 6000,
  // how long it takes for each unit of its target's distance
  msPerUnit: 6,
  // how far it drifts in a step before it sets off, inside its area and outside, to a target as far from it as from the
  // origin
  drift: 0.75,
  driftOutside: 10,
  // it shrinks back to its size of waiting, and takes on the level's colour, by this much a step
  waitingScale: 0.5,
  shrinking: 0.005,
  colouring: 0.01,
}

type Point = { x: number; y: number }

// distance is from the level's origin and not from the sidekick, by a slip of the game's
type Target = Point & { leavesMs: number; distance: number }

export type Flight = Point & {
  scale: number
  // how much it has of the level's colour, 0 to 1
  share: number
  isFacingLeft: boolean
  // it has just let go of its player, and looks for its first target the way it faces
  isReturning: boolean
  target: Target | undefined
  // where it set off from to its target
  setOffFrom: Point | undefined
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

// the second half of a flight mirrors the first
const inAndOut = (easeIn: (part: number) => number) => (part: number) =>
  part < 0.5 ? easeIn(2 * part) / 2 : 1 - easeIn(2 - 2 * part) / 2

const EASINGS = [
  inAndOut((part) => 1 - Math.cos((part * Math.PI) / 2)),
  inAndOut((part) => 2 ** (10 * (part - 1))),
  inAndOut((part) => part ** 2),
  inAndOut((part) => part ** 3),
  inAndOut((part) => part ** 4),
  inAndOut((part) => 1 - Math.sqrt(1 - part ** 2)),
]

// where it sets off from says how it flies
const easingFrom = ({ x }: Point) => EASINGS[(Math.floor(x) >>> 0) % EASINGS.length]

export function flightAnywhereIn(area: Rect, random: () => number): Flight {
  return {
    x: area.x + random() * area.width,
    y: area.y + random() * area.height,
    scale: FLIGHT.waitingScale,
    share: 1,
    isFacingLeft: false,
    isReturning: false,
    target: undefined,
    setOffFrom: undefined,
  }
}

function targetXOf(flight: Flight, area: Rect, random: () => number): number {
  if (!flight.isReturning) {
    return clamp(area.x + random() * area.width, flight.x - FLIGHT.reach, flight.x + FLIGHT.reach)
  }

  const ahead = FLIGHT.reach * random() * (flight.isFacingLeft ? -1 : 1)

  return clamp(flight.x + ahead, area.x, area.x + area.width)
}

function nextTarget(flight: Flight, area: Rect, nowMs: number, random: () => number): Target {
  const x = targetXOf(flight, area, random)
  const y = clamp(area.y + random() * area.height, flight.y - FLIGHT.reach, flight.y + FLIGHT.reach)

  return {
    x,
    y,
    leavesMs: nowMs + Math.floor(random() * FLIGHT.longestPauseMs),
    distance: Math.hypot(x, y),
  }
}

const travelMsOf = ({ distance }: Target) => FLIGHT.msPerUnit * distance

function driftTo(flight: Flight, target: Target, area: Rect): Point {
  const isInside = flight.x >= area.x && flight.x <= area.x + area.width
  const limit = isInside ? FLIGHT.drift : FLIGHT.driftOutside
  const part = target.distance > limit ? limit / target.distance : 1

  return { x: flight.x + (target.x - flight.x) * part, y: flight.y + (target.y - flight.y) * part }
}

function travelTo(from: Point, target: Target, nowMs: number): Point {
  const travelMs = travelMsOf(target)
  const part = travelMs > 0 ? Math.min(1, (nowMs - target.leavesMs) / travelMs) : 1
  const eased = easingFrom(from)(part)

  return { x: from.x + eased * (target.x - from.x), y: from.y + eased * (target.y - from.y) }
}

// settle is a flight some steps nearer to how it waits: at half its size, in the level's colour
export function settle(flight: Flight, steps: number): Flight {
  return {
    ...flight,
    scale: Math.max(FLIGHT.waitingScale, flight.scale - steps * FLIGHT.shrinking),
    share: Math.min(1, flight.share + steps * FLIGHT.colouring),
  }
}

// turnTo is a flight at its next place, facing the way it went
export function turnTo(flight: Flight, { x, y }: Point): Flight {
  return { ...flight, x, y, isFacingLeft: x === flight.x ? flight.isFacingLeft : x < flight.x }
}

// waitOneStep is a flight a step later, on its way from one random spot of its area to the next
export function waitOneStep(flight: Flight, area: Rect, nowMs: number, random: () => number): Flight {
  const { target: last } = flight
  const isDone = !last || nowMs > last.leavesMs + travelMsOf(last)
  const target = isDone ? nextTarget(flight, area, nowMs, random) : last
  const setOffFrom = isDone ? undefined : flight.setOffFrom
  const isOnItsWay = nowMs >= target.leavesMs
  const from = isOnItsWay ? (setOffFrom ?? { x: flight.x, y: flight.y }) : undefined

  return {
    ...turnTo(settle(flight, 1), from ? travelTo(from, target, nowMs) : driftTo(flight, target, area)),
    isReturning: false,
    target,
    setOffFrom: from,
  }
}
