// reads a player's pose at a step from a replay line's timeline: what a drawing needs (replay-art's src/draw.ts,
// a viewer's art adapter). no Node APIs

import type { AnimationRun, FrameCount, TransformKey } from './animation.ts'
import { keyAt, shownFrameAt } from './animation.ts'
import type { HurtboxTrack } from './hurtboxes.ts'
import { isGoneAt } from './knockout.ts'
import type { LaunchTilt } from './launch-tilt.ts'
import { launchTiltAt } from './launch-tilt.ts'
import type { MotionTrack } from './motion.ts'
import { positionAt } from './motion.ts'
import type { ReplayLaunch } from './replay-timeline.ts'
import type { Sidekick } from './sidekicks.ts'
import type { StageGeometry } from './stage.ts'
import { lastAt, valueAt } from './steps.ts'
import type { LevelTint, Tint } from './tint.ts'
import { levelTintOf, tintAt } from './tint.ts'

export type Timeline = {
  stepMs?: number
  startStep: number
  endStep: number
  animations: Array<[string, string]>
  state: Record<
    string,
    {
      animation: Array<[number, number | null, number, number]>
      facingRight?: Array<[number, boolean]>
      weapon?: Array<[number, string]>
      // the index into the line's playerLooks the player is drawn in, in lines that record them
      look?: Array<[number, number]>
      // where the game draws the player among the objects and the others (src/draw-order.ts), in lines that record it
      order?: Array<[number, number]>
      status?: Array<[number, string]>
      // what the game's drawing tints a player by (src/tint.ts), in lines that record it
      damage?: Array<[number, number]>
      airJumpsUsed?: Array<[number, number]>
      invulnerable?: Array<[number, boolean]>
      afterRespawn?: Array<[number, boolean]>
      lastHit?: Array<[number, number]>
      // read by playerStateAt (src/state.ts), in lines and API timelines that record them
      stocks?: Array<[number, number]>
      move?: Array<[number, string]>
      input?: Array<[number, string[]]>
      inAir?: Array<[number, boolean]>
      onWall?: Array<[number, boolean]>
      hitstun?: Array<[number, boolean]>
      dodging?: Array<[number, boolean]>
    }
  >
  // the game's clock at step 0, in ms, in lines that record the tint's state
  stepZeroTime?: number
  positions: { every: number } & Record<string, { from: number; x: number[]; y: number[] } | number>
  // where each player is at every step, keyed by slot, from the timeline's motion (src/motion.ts)
  motion?: Record<string, MotionTrack>
  // the objects, in lines from bh-native that record them
  objectAnimations?: Array<[string, string]>
  objectLooks?: Array<{
    customArt: Array<[string, string, number] | [string, string, number, boolean]>
    colorSwaps: Array<[number, number, number]>
  }>
  objects?: LineObject[]
  // the level, from the timeline's stage (src/stage.ts)
  stage?: StageGeometry
  // each player's capsule by step, keyed by slot, from the timeline's hurtboxes (src/hurtboxes.ts)
  hurtboxes?: Record<string, HurtboxTrack>
  // in step order, from the timeline's launches (src/launches.ts)
  launches?: ReplayLaunch[]
  // [step, strength] in step order, each ending later than the ones before, from the timeline's shakes (src/shakes.ts)
  shakes?: Array<[number, number]>
  // the one each player has, from the timeline's sidekicks (src/sidekicks.ts)
  sidekicks?: Sidekick[]
}

export type LineObject = {
  from: number
  to: number // the first step it isn't drawn
  owner: number | null
  file: string
  class: string
  look?: number
  behind?: boolean
  // where it is drawn, in the same numbers as the players' order
  order?: Array<[number, number]>
  animation: AnimationRun[]
  transform: TransformKey[]
  alpha?: Array<[number, number]>
  // the level's colour on it, on a companion only
  tint?: LevelTint
}

export type ObjectPose = {
  index: number // into the line's timeline.objects
  animationIndex: number // into the line's timeline.objectAnimations
  look: string // "-", or the index into timeline.objectLooks: the key ObjectsFile.animations[i].looks uses
  frame: number
  matrix: [number, number, number, number, number, number] // the object's units to level units
  alpha: number
  tint?: Tint // the level's colour on it, on a companion only
  behind: boolean // drawn under every player
  order?: number // where it is drawn among the players and the other objects, for drawOrderAt
  owner: number | null
}

export type PlayerPose = {
  animationIndex: number // into the line's timeline.animations
  frame: number // 0-based frame of that animation
  facingRight: boolean
  x: number // the player's feet, in level units
  y: number
  weapon: string // the weapon held ("Scythe", "Unarmed", an item's name)
  look?: number // the index into the line's playerLooks the player is drawn in, in lines that record them
  tint?: Tint // the colour the game draws the player with on top of their art (src/tint.ts), when there's one
  tilt?: LaunchTilt // how the game turns a player flying from a hard hit (src/launch-tilt.ts)
}

// poseAt is a player's pose at a step, or undefined when they show no animation (not spawned, knocked out). the frame
// shown is the run's start frame plus framesPerStep for each step since, as the game counts it; frameCount, when
// given, keeps it on the animation's last frame
export function poseAt(
  timeline: Timeline,
  slot: string | number,
  step: number,
  frameCount?: (animationIndex: number) => number,
): PlayerPose | undefined {
  const state = timeline.state[String(slot)]

  if (!state) {
    return undefined
  }

  const whole = Math.floor(step)
  const run = state.animation[lastAt(state.animation, whole)]

  if (!run || run[1] === null || isGoneAt(state.status, whole, timeline.animations[run[1]]?.[1])) {
    return undefined
  }

  const [start, animationIndex, first, perStep] = run
  let frame = Math.floor(first + perStep * (whole - start))
  const count = frameCount?.(animationIndex)

  if (count !== undefined && frame >= count) {
    frame = count - 1
  }

  const position = positionAt(timeline, slot, step)

  if (!position) {
    return undefined
  }

  const facingRight = valueAt(state.facingRight, whole) ?? true

  return {
    animationIndex,
    frame: Math.max(0, frame),
    facingRight,
    x: position.x,
    y: position.y,
    weapon: valueAt(state.weapon, whole) ?? 'Unarmed',
    look: valueAt(state.look, whole),
    tint: tintAt(timeline, slot, whole),
    tilt: launchTiltAt(timeline, slot, whole, { index: animationIndex, facingRight }),
  }
}

// objectPoseAt is an object's pose at a step, or undefined while it shows no animation. matrix is filled with its
// transform, kept between objects so a step allocates no more than its poses
function objectPoseAt(
  object: LineObject,
  index: number,
  step: number,
  matrix: number[],
  frameCount?: FrameCount,
): ObjectPose | undefined {
  const whole = Math.floor(step)
  const look = object.look === undefined ? '-' : String(object.look)
  const shown = shownFrameAt(object.animation, whole, look, frameCount)

  if (!shown || !keyAt(object.transform, step, matrix)) {
    return undefined
  }

  return {
    index,
    ...shown,
    look,
    matrix: [matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]],
    alpha: valueAt(object.alpha, whole) ?? 1,
    tint: object.tint && levelTintOf(object.tint),
    behind: object.behind ?? false,
    order: valueAt(object.order, whole),
    owner: object.owner,
  }
}

// objectsAt lists the objects drawn at a step, in the order the line has them (the order they appeared). frameCount,
// when given, keeps a frame on its animation's last
export function objectsAt(timeline: Timeline, step: number, frameCount?: FrameCount): ObjectPose[] {
  const poses: ObjectPose[] = []
  const whole = Math.floor(step)
  const objects = timeline.objects ?? []
  const matrix = [0, 0, 0, 0, 0, 0]

  for (let index = 0; index < objects.length; index++) {
    const object = objects[index]

    // objects are in the order they appeared, so none after this one has either
    if (object.from > whole) {
      break
    }

    const pose = whole < object.to ? objectPoseAt(object, index, step, matrix, frameCount) : undefined

    if (pose) {
      poses.push(pose)
    }
  }

  return poses
}
