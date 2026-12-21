// the overlays drawn on the canvas, in level units. line widths are screen pixels divided by the scale, so they keep
// their size on screen
import type { BoxFrame, BoxShape, Launch, PathPoint } from '@brawltome/replay-core'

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

function traceShape(ctx: CanvasRenderingContext2D, shape: BoxShape): void {
  ctx.beginPath()

  if (shape.shape === 'circle') {
    ctx.arc(shape.x, shape.y, shape.radius, 0, Math.PI * 2)

    return
  }

  if (shape.shape === 'capsule') {
    const angle = Math.atan2(shape.toY - shape.fromY, shape.toX - shape.fromX)

    ctx.arc(shape.toX, shape.toY, shape.radius, angle - Math.PI / 2, angle + Math.PI / 2)
    ctx.arc(shape.fromX, shape.fromY, shape.radius, angle + Math.PI / 2, angle + (Math.PI * 3) / 2)
    ctx.closePath()

    return
  }

  ctx.save()
  ctx.translate(shape.x + shape.width / 2, shape.y + shape.height / 2)
  ctx.rotate(((shape.rotation ?? 0) * Math.PI) / 180)
  ctx.rect(-shape.width / 2, -shape.height / 2, shape.width, shape.height)
  ctx.restore()
}

export type BoxStyle = { fill: string; stroke: string }

export const HITBOX_STYLE: BoxStyle = { fill: 'rgba(229, 72, 77, 0.25)', stroke: '#e5484d' }

export const HURTBOX_STYLE: BoxStyle = { fill: 'rgba(48, 164, 108, 0.2)', stroke: '#30a46c' }

export function drawBoxes(ctx: CanvasRenderingContext2D, frames: BoxFrame[], style: BoxStyle, scale: number): void {
  ctx.fillStyle = style.fill
  ctx.strokeStyle = style.stroke
  ctx.lineWidth = 1.5 / scale

  for (const frame of frames) {
    for (const shape of frame.shapes) {
      traceShape(ctx, shape)
      ctx.fill()
      ctx.stroke()
    }
  }
}

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, degrees: number, length: number, scale: number) {
  const radians = (degrees * Math.PI) / 180
  const tipX = x + Math.cos(radians) * length
  const tipY = y + Math.sin(radians) * length
  const head = 14 / scale

  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(tipX, tipY)
  ctx.moveTo(tipX - Math.cos(radians - 0.4) * head, tipY - Math.sin(radians - 0.4) * head)
  ctx.lineTo(tipX, tipY)
  ctx.lineTo(tipX - Math.cos(radians + 0.4) * head, tipY - Math.sin(radians + 0.4) * head)
  ctx.stroke()
}

// the launch's direction before DI, faint, and after it, solid; longer for more knockback
export function drawLaunch(ctx: CanvasRenderingContext2D, launch: Launch, color: string, scale: number): void {
  const length = 60 + launch.knockback * 8

  ctx.strokeStyle = color
  ctx.lineWidth = 2 / scale
  ctx.globalAlpha = 0.4
  arrow(ctx, launch.x, launch.y - bodyMiddle, launch.angle, length, scale)
  ctx.globalAlpha = 1
  ctx.lineWidth = 3 / scale
  arrow(ctx, launch.x, launch.y - bodyMiddle, launch.angleAfterDi, length, scale)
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
