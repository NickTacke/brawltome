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
}

// angle is in radians, clockwise. x and y go from the player's feet to where their art's origin is drawn
export type LaunchTilt = { angle: number; x: number; y: number }

type Velocity = { x: number; y: number }

function launchVelocity({ strength, angle }: ReplayLaunch): Velocity {
  const direction = launchDirection(angle)

  return { x: direction.x * strength, y: direction.y * strength }
}

// flightsSinceLaunch is how a player in hitstun has flown at each step since the launch before this one. the game poses
// a player before the step's own hits, which stop them, so in the step of a hit they still fly as they did before it
function flightsSinceLaunch(timeline: Timeline, slot: string | number, step: number): Array<Velocity | undefined> {
  const isHit = lastLaunchBefore(timeline, slot, step + 1)?.step === step
  const lastRecorded = isHit ? step - 1 : step

  if (!valueAt(timeline.state[String(slot)]?.hitstun, lastRecorded)) {
    return []
  }

  const launch = lastLaunchBefore(timeline, slot, step)

  // by its strength, as a speed worked out from x and y again can come out a hair above 50
  if (launch && launch.strength <= TILT.minSpeed) {
    return []
  }

  if (launch?.step === lastRecorded) {
    return [launchVelocity(launch)]
  }

  const from = launch ? launch.step + 1 : lastRecorded

  return Array.from({ length: lastRecorded - from + 1 }, (_, index) => velocityAt(timeline, slot, from + index))
}

// isLaunchPose says whether a player in hitstun can be drawn lying along their flight. some legends have a launch of
// their own, like HitReactLaunchFionaBoots. the game turns any other animation as well, such as the weapon they pick up
// on the way, but never on the ground, and never a hit that doesn't send them flying or a grab that holds them
function isLaunchPose(animation: string, isInAir: boolean): boolean {
  if (animation.startsWith('HitReactLaunch')) {
    return true
  }

  const isHitOrGrab = animation.startsWith('HitReact') || animation.startsWith('GrabHitStun')

  return isInAir && !isHitOrGrab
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

  if (!isLaunchPose(name, isInAir)) {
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
