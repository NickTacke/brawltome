// the overlays drawn on the canvas, in level units. line widths are screen pixels divided by the scale, so they keep
// their size on screen
import type { Capsule, PathPoint, ReplayLaunch } from '@brawltome/replay-core'
import { launchDirection } from '@brawltome/replay-core'

// a player's body middle stands this far above their feet
const bodyMiddle = 80

export function drawPath(ctx: CanvasRenderingContext2D, runs: PathPoint[][], color: string, scale: number): void {
  ctx.strokeStyle = color
  ctx.lineWidth = 2 / scale
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.globalAlpha = 0.3

  for (const run of runs) {
    ctx.beginPath()
    ctx.moveTo(run[0].x, run[0].y - bodyMiddle)

    for (const point of run) {
      ctx.lineTo(point.x, point.y - bodyMiddle)
    }

    ctx.stroke()
  }
}

// fades from the oldest point to the newest
export function drawTrail(ctx: CanvasRenderingContext2D, runs: PathPoint[][], color: string, scale: number): void {
  const points = runs.flat()
  const oldest = points.at(0)
  const newest = points.at(-1)

  if (!oldest || !newest || points.length < 2) {
    return
  }

  const first = oldest.step
  const span = newest.step - first || 1

  ctx.strokeStyle = color
  ctx.lineWidth = 4 / scale
  ctx.lineCap = 'round'

  for (const run of runs) {
    for (let index = 1; index < run.length; index++) {
      const from = run[index - 1]
      const to = run[index]

      ctx.globalAlpha = 0.1 + 0.7 * ((to.step - first) / span)
      ctx.beginPath()
      ctx.moveTo(from.x, from.y - bodyMiddle)
      ctx.lineTo(to.x, to.y - bodyMiddle)
      ctx.stroke()
    }
  }
}

// every point within the radius of the line, as the game tests hits against it
function traceCapsule(ctx: CanvasRenderingContext2D, capsule: Capsule): void {
  const { fromX, fromY, toX, toY, radius } = capsule
  const angle = Math.atan2(toY - fromY, toX - fromX)

  ctx.beginPath()
  ctx.arc(toX, toY, radius, angle - Math.PI / 2, angle + Math.PI / 2)
  ctx.arc(fromX, fromY, radius, angle + Math.PI / 2, angle + (Math.PI * 3) / 2)
  ctx.closePath()
}

export type BoxStyle = { fill: string; stroke: string }

export const HURTBOX_STYLE: BoxStyle = { fill: 'rgba(48, 164, 108, 0.2)', stroke: '#30a46c' }

export function drawCapsules(ctx: CanvasRenderingContext2D, capsules: Capsule[], style: BoxStyle, scale: number): void {
  ctx.fillStyle = style.fill
  ctx.strokeStyle = style.stroke
  ctx.lineWidth = 1.5 / scale

  for (const capsule of capsules) {
    traceCapsule(ctx, capsule)
    ctx.fill()
    ctx.stroke()
  }
}

export type Point = { x: number; y: number }

function arrow(ctx: CanvasRenderingContext2D, from: Point, angle: number, length: number, scale: number): void {
  const direction = launchDirection(angle)
  const tipX = from.x + direction.x * length
  const tipY = from.y + direction.y * length
  const head = 14 / scale
  const backX = -direction.x * head
  const backY = -direction.y * head
  // the two sides of the head, the line back from the tip turned 0.4 radians each way
  const cos = Math.cos(0.4)
  const sin = Math.sin(0.4)

  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(tipX, tipY)
  ctx.moveTo(tipX + backX * cos - backY * sin, tipY + backX * sin + backY * cos)
  ctx.lineTo(tipX, tipY)
  ctx.lineTo(tipX + backX * cos + backY * sin, tipY - backX * sin + backY * cos)
  ctx.stroke()
}

// level units of arrow per unit of the launch's strength, which runs from about 1 to 280
const lengthPerStrength = 2
const shortestArrow = 40

// the angle before DI, when it differs from the angle enough to draw apart from it
function angleBeforeDiOf(launch: ReplayLaunch): number | undefined {
  const before = launch.angleBeforeDi

  if (before === null) {
    return undefined
  }

  // the angles run from -180 to 180, so 179.9 and -179.9 are 0.2 apart
  const turn = Math.abs(((before - launch.angle + 540) % 360) - 180)

  if (turn < 0.5) {
    return undefined
  }

  return before
}

// from the middle of the player's body where they were hit, the way the launch sends them, longer the stronger it is;
// the angle before DI faint behind it when DI turned it
export function drawLaunch(
  ctx: CanvasRenderingContext2D,
  launch: ReplayLaunch,
  feet: Point,
  color: string,
  scale: number,
): void {
  const from = { x: feet.x, y: feet.y - bodyMiddle }
  const length = shortestArrow + launch.strength * lengthPerStrength

  const before = angleBeforeDiOf(launch)

  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (before !== undefined) {
    ctx.lineWidth = 2 / scale
    ctx.globalAlpha = 0.4
    arrow(ctx, from, before, length, scale)
  }

  ctx.globalAlpha = 1
  ctx.lineWidth = 3 / scale
  arrow(ctx, from, launch.angle, length, scale)
}

// a ring round a player in hitstun; with a launch's stun known, the part of it left
export function drawStun(
  ctx: CanvasRenderingContext2D,
  at: { x: number; y: number },
  progress: number | undefined,
  color: string,
  scale: number,
): void {
  const radius = 110
  const left = progress === undefined ? 1 : 1 - progress

  ctx.strokeStyle = color
  ctx.lineWidth = 3 / scale
  ctx.setLineDash(progress === undefined ? [10 / scale, 8 / scale] : [])
  ctx.beginPath()
  ctx.arc(at.x, at.y - bodyMiddle, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left)
  ctx.stroke()
  ctx.setLineDash([])
}
