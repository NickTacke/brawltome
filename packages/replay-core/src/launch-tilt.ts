// how the game turns a player a hard hit sends flying: their art lies along the way they fly, about the middle of their
// body instead of their feet. no Node APIs. the rules are Entity's `_-61V` in 11.00 (0x08bb-0x0cc5), as
// `bhnative dump --code` prints them; compared with the game's own replays frame by frame
import { lastLaunchBefore, launchDirection } from './launches.ts'
import { velocityAt } from './motion.ts'
import type { ReplayLaunch } from './replay-timeline.ts'
import { valueAt } from './steps.ts'
import type { Timeline } from './timeline.ts'

const TILT = {
  // in level units per 1/24 s. slower than this a player is drawn upright again (`_-A5r`, kept squared)
  minSpeed: 50,
  // the art's origin sits this far above the feet, and this far back along the way they fly
  lift: 80,
  back: 25,
  // how much faster a player falls in their first step after a launch
  firstFall: 1.44,
  // how much of their speed towards a wall a player keeps when they bounce off it
  wallBounce: 0.8,
}

// angle is in radians, clockwise. x and y go from the player's feet to where their art's origin is drawn
export type LaunchTilt = { angle: number; x: number; y: number }

type Velocity = { x: number; y: number }

function launchVelocity({ strength, angle }: ReplayLaunch): Velocity {
  const direction = launchDirection(angle)

  return { x: direction.x * strength, y: direction.y * strength }
}

// hitsInARow lists a player's launches around this one that come a step apart, as from a move that hits at every step
function hitsInARow(timeline: Timeline, launch: ReplayLaunch): ReplayLaunch[] {
  const hits = timeline.launches?.filter(({ victim }) => victim === launch.victim) ?? []
  // the same for all hits that come a step apart
  const startOfRow = (hit: ReplayLaunch) => hit.step - hits.indexOf(hit)

  return hits.filter((hit) => startOfRow(hit) === startOfRow(launch))
}

// bouncesOffWall says whether hits in a row hold a player against a wall. only the flight after the last of them is
// recorded turned around, but the game has them bounce at each
function bouncesOffWall(timeline: Timeline, launch: ReplayLaunch): boolean {
  const hits = hitsInARow(timeline, launch)
  const [first, last] = [hits[0], hits.at(-1)]

  if (!first || !last || !valueAt(timeline.state[String(launch.victim)]?.onWall, first.step)) {
    return false
  }

  const after = velocityAt(timeline, launch.victim, last.step + 1)

  return after !== undefined && after.x * launchVelocity(last).x < 0
}

// flightOf is how a launch sends a player off before the next hit
function flightOf(timeline: Timeline, launch: ReplayLaunch): Velocity {
  const { x, y } = launchVelocity(launch)

  return bouncesOffWall(timeline, launch) ? { x: -x * TILT.wallBounce, y } : { x, y }
}

// movedOn is a flight a step further, going faster or slower as it did in the step before
function movedOn(last: Velocity, before: Velocity | undefined): Velocity {
  const from = before ?? { x: last.x, y: last.y - TILT.firstFall }

  return { x: 2 * last.x - from.x, y: 2 * last.y - from.y }
}

// flightsSinceLaunch is how a player in hitstun has flown at each step since the launch before this one. a hit stops
// them, but the game poses a player before the step's own hits, so in that step they still fly on
function flightsSinceLaunch(timeline: Timeline, slot: string | number, step: number): Array<Velocity | undefined> {
  const isHit = lastLaunchBefore(timeline, slot, step + 1)?.step === step
  const lastRecorded = isHit ? step - 1 : step

  if (!valueAt(timeline.state[String(slot)]?.hitstun, lastRecorded)) {
    return []
  }

  const launch = lastLaunchBefore(timeline, slot, step)
  const from = launch ? launch.step + 1 : lastRecorded

  const flights = Array.from({ length: lastRecorded - from + 1 }, (_, index) =>
    velocityAt(timeline, slot, from + index),
  )

  const last = flights.at(-1) ?? (launch && flightOf(timeline, launch))

  if (!isHit || !last) {
    return flights
  }

  return [...flights, movedOn(last, flights.at(-2))]
}

// hasOwnPose says whether the game keeps a player in hitstun upright: a hit that doesn't send them flying, or a grab
// that holds them. it turns them in any other animation, such as the weapon they pick up on the way
function hasOwnPose(animation: string): boolean {
  // some legends have their own, like HitReactLaunchFionaBoots
  const isLaunch = animation.startsWith('HitReactLaunch')

  return !isLaunch && (animation.startsWith('HitReact') || animation.startsWith('GrabHitStun'))
}

const isFast = (velocity: Velocity | undefined) =>
  velocity !== undefined && Math.hypot(velocity.x, velocity.y) > TILT.minSpeed

// launchTiltAt is how a player is turned at a step, or undefined while they are drawn upright. once slow they stay
// upright until the next hit, even when they fall faster again
export function launchTiltAt(
  timeline: Timeline,
  slot: string | number,
  step: number,
  animation: { index: number; facingRight: boolean },
): LaunchTilt | undefined {
  const name = timeline.animations[animation.index]?.[1] ?? ''
  const isInAir = valueAt(timeline.state[String(slot)]?.inAir, step) ?? false

  if (!isInAir || hasOwnPose(name)) {
    return undefined
  }

  const flights = flightsSinceLaunch(timeline, slot, step)
  const velocity = flights.at(-1)

  if (!velocity || !flights.every(isFast)) {
    return undefined
  }

  const speed = Math.hypot(velocity.x, velocity.y)
  const along = Math.atan2(velocity.y, velocity.x)

  return {
    // the art has a player facing right fly backwards, to the left
    angle: animation.facingRight ? along + Math.PI : along,
    x: (-TILT.back * velocity.x) / speed,
    y: (-TILT.back * velocity.y) / speed - TILT.lift,
  }
}
