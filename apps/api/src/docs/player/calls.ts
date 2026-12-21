import type { CameraTrack, Rect, Timeline } from '@brawltome/replay-core'
import {
  bubblesAt,
  cameraBoundsOf,
  cameraTrack,
  collisionBoundsOf,
  hurtboxesAt,
  launchesAt,
  objectsAt,
  offscreenPlayersAt,
  pathBetween,
  playerStateAt,
  poseAt,
  segmentAt,
} from '@brawltome/replay-core'
import type { CameraMode, OverlayName } from '@brawltome/replay-viewer'
import { firstStep } from './settings'

export type ReadMatch = { timeline: Timeline; camera: CameraTrack }

type DrawCall = (ctx: CanvasRenderingContext2D, match: ReadMatch, step: number, scale: number) => void

export type CoreCall = {
  name: string
  note: string
  code: (step: number) => string
  answer: (match: ReadMatch, step: number) => unknown
  // what shows the answer over the match: one of the viewer's overlays, or a drawing of its own
  overlay?: OverlayName
  draw?: DrawCall
  camera?: CameraMode
  // a step where the call has something to answer, for the ones that mostly don't
  step?: number
}

const markColor = '#ffffff'

// the example match's Volkov
const slot = 1
const pathSteps = 60
// the platform that moves
const platform = 8

// drawn in level units, so a width in screen pixels is divided by the scale
function markPoint(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  const reach = 9 / scale

  ctx.strokeStyle = markColor
  ctx.lineWidth = 2 / scale
  ctx.beginPath()
  ctx.moveTo(x - reach, y)
  ctx.lineTo(x + reach, y)
  ctx.moveTo(x, y - reach)
  ctx.lineTo(x, y + reach)
  ctx.stroke()
}

function outline(ctx: CanvasRenderingContext2D, rect: Rect, scale: number): void {
  ctx.strokeStyle = markColor
  ctx.lineWidth = 2 / scale
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height)
}

const drawPose: DrawCall = (ctx, { timeline }, step, scale) => {
  const pose = poseAt(timeline, slot, step)

  if (pose) {
    markPoint(ctx, pose.x, pose.y, scale)
  }
}

const drawObjects: DrawCall = (ctx, { timeline }, step, scale) => {
  for (const { matrix } of objectsAt(timeline, step)) {
    markPoint(ctx, matrix[4], matrix[5], scale)
  }
}

const drawView: DrawCall = (ctx, { camera }, step, scale) => {
  const view = camera.at(step)

  if (view) {
    outline(ctx, view, scale)
  }
}

function segmentOf(timeline: Timeline, step: number) {
  const segment = timeline.stage?.platforms?.[platform]

  return segment && segmentAt(segment, step)
}

const drawSegment: DrawCall = (ctx, { timeline }, step, scale) => {
  const line = segmentOf(timeline, step)

  if (line) {
    ctx.strokeStyle = markColor
    ctx.lineWidth = 3 / scale
    ctx.beginPath()
    ctx.moveTo(line.fromX, line.fromY)
    ctx.lineTo(line.toX, line.toY)
    ctx.stroke()
  }
}

function bubblesIn({ timeline, camera }: ReadMatch, step: number) {
  const view = camera.at(step)

  return view && bubblesAt(view, offscreenPlayersAt(timeline, step))
}

export const firstStepOf = (call: CoreCall): number => call.step ?? firstStep

export const calls: readonly CoreCall[] = [
  {
    name: 'poseAt',
    note: 'What to draw of a player, and where their feet are.',
    code: (step) => `poseAt(timeline, ${slot}, ${step})`,
    answer: ({ timeline }, step) => poseAt(timeline, slot, step),
    draw: drawPose,
  },
  {
    name: 'playerStateAt',
    note: "A player's damage, stocks, move and the buttons they hold.",
    code: (step) => `playerStateAt(timeline, ${slot}, ${step})`,
    answer: ({ timeline }, step) => playerStateAt(timeline, slot, step),
    overlay: 'inputs',
  },
  {
    name: 'objectsAt',
    note: 'Weapons, crates and effects. A cross marks each one.',
    code: (step) => `objectsAt(timeline, ${step})`,
    answer: ({ timeline }, step) => objectsAt(timeline, step),
    draw: drawObjects,
  },
  {
    name: 'pathBetween',
    note: 'Where a player went, here in the last second.',
    code: (step) => `pathBetween(timeline, ${slot}, ${step - pathSteps}, ${step})`,
    answer: ({ timeline }, step) => pathBetween(timeline, slot, step - pathSteps, step),
    overlay: 'trail',
  },
  {
    name: 'hurtboxesAt',
    note: 'The capsule a hit was tested against. Most steps have none.',
    code: (step) => `hurtboxesAt(timeline, ${step})`,
    answer: ({ timeline }, step) => hurtboxesAt(timeline, step),
    overlay: 'hurtboxes',
    step: firstStep,
  },
  {
    name: 'launchesAt',
    note: 'Where a hit sends a player, until the stun ends.',
    code: (step) => `launchesAt(timeline, ${step})`,
    answer: ({ timeline }, step) => launchesAt(timeline, step),
    overlay: 'launches',
    step: firstStep,
  },
  {
    name: 'camera.at',
    note: "The part of the level the game's camera shows.",
    code: (step) => `camera.at(${step})`,
    answer: ({ camera }, step) => camera.at(step),
    draw: drawView,
    camera: 'stage',
  },
  {
    name: 'segmentAt',
    note: 'Where a collision line is, here the platform that moves.',
    code: (step) => `segmentAt(platforms[${platform}], ${step})`,
    answer: ({ timeline }, step) => segmentOf(timeline, step),
    draw: drawSegment,
  },
  {
    name: 'bubblesAt',
    note: 'The bubble for a player past the edge of the view.',
    code: (step) => `bubblesAt(\n  view,\n  offscreenPlayersAt(timeline, ${step}),\n)`,
    answer: bubblesIn,
    step: 3590,
  },
]

// the camera as the viewer runs it: 60 frames a second, with the level's collision as its floor, and a track of its
// own for each speed
export function readMatch(timeline: Timeline, speed: number): ReadMatch {
  const floor = timeline.stage && collisionBoundsOf(timeline.stage)

  return { timeline, camera: cameraTrack(timeline, cameraBoundsOf(timeline), { fps: 60, speed, floor }) }
}
