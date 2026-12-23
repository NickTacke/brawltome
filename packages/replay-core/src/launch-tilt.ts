// how the game turns a player a hard hit sends flying: their art lies along the way they fly, about the middle of their
// body instead of their feet. no Node APIs. the rules are Entity's `_-61V` in 11.00 (0x08bb-0x0cc5), as
// `bhnative dump --code` prints them; compared with the game's own replays frame by frame
import { velocityAt } from './motion.ts'
import { valueAt } from './steps.ts'
import type { Timeline } from './timeline.ts'

const TILT = {
  animation: 'HitReactLaunch',
  // in level units per 1/24 s. slower than this a player is drawn upright again (`_-A5r`, kept squared)
  minSpeed: 50,
  // the art's origin sits this far above the feet, and this far back along the way they fly
  lift: 80,
  back: 25,
}

// angle is in radians, clockwise. x and y go from the player's feet to where their art's origin is drawn
export type LaunchTilt = { angle: number; x: number; y: number }

// launchTiltAt is how a player is turned at a step, or undefined while they are drawn upright
export function launchTiltAt(
  timeline: Timeline,
  slot: string | number,
  step: number,
  animation: { index: number; facingRight: boolean },
): LaunchTilt | undefined {
  const isLaunched = timeline.animations[animation.index]?.[1] === TILT.animation

  if (!isLaunched || !valueAt(timeline.state[String(slot)]?.hitstun, step)) {
    return undefined
  }

  const velocity = velocityAt(timeline, slot, step)
  const speed = velocity ? Math.hypot(velocity.x, velocity.y) : 0

  if (!velocity || speed <= TILT.minSpeed) {
    return undefined
  }

  const along = Math.atan2(velocity.y, velocity.x)

  return {
    // the art has a player facing right fly backwards, to the left
    angle: animation.facingRight ? along + Math.PI : along,
    x: (-TILT.back * velocity.x) / speed,
    y: (-TILT.back * velocity.y) / speed - TILT.lift,
  }
}
