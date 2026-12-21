import type { OverlayFrame } from '@brawltome/replay-viewer'
import type { Point } from './point'

// the site's ink, text colour and font, as the canvas can't read the page's variables
const ink = 'hsl(224 19.5% 13.5%)'
const font = '"Golos Text", system-ui, sans-serif'

export const strong = 'hsl(207 26% 95%)'

// 1 on a desktop's stage, smaller on a phone's
export function sizeOf(frame: OverlayFrame): number {
  const width = frame.view.width * frame.scale

  return Math.min(Math.max(width / 1600, 0.45), 1)
}

const pointsPerSample = 4

// rounds off the corners between a path's samples, a curve through every one of them
function smoothed(points: Point[]): Point[] {
  if (points.length < 3) {
    return points
  }

  return points.flatMap((point, index) => {
    const next = points[index + 1]

    if (!next) {
      return [point]
    }

    const before = points[index - 1] ?? point
    const after = points[index + 2] ?? next

    return Array.from({ length: pointsPerSample }, (_, step) => {
      const share = step / pointsPerSample

      return {
        x: curveAt(share, before.x, point.x, next.x, after.x),
        y: curveAt(share, before.y, point.y, next.y, after.y),
      }
    })
  })
}

// catmull and rom's curve between the middle two of four values
function curveAt(share: number, before: number, from: number, to: number, after: number): number {
  const first = 2 * from
  const second = (to - before) * share
  const third = (2 * before - 5 * from + 4 * to - after) * share ** 2
  const fourth = (3 * from - before - 3 * to + after) * share ** 3

  return (first + second + third + fourth) / 2
}

// the outline of a band along a path that swells towards its end
function bandOf(points: Point[], fromWidth: number, toWidth: number): Path2D {
  const upper: Point[] = []
  const lower: Point[] = []

  for (const [index, point] of points.entries()) {
    const before = points[index - 1] ?? point
    const after = points[index + 1] ?? point
    const length = Math.hypot(after.x - before.x, after.y - before.y) || 1
    const half = (fromWidth + (toWidth - fromWidth) * (index / (points.length - 1))) / 2
    const across = { x: (-(after.y - before.y) / length) * half, y: ((after.x - before.x) / length) * half }

    upper.push({ x: point.x + across.x, y: point.y + across.y })
    lower.push({ x: point.x - across.x, y: point.y - across.y })
  }

  const band = new Path2D()

  for (const point of [...upper, ...lower.reverse()]) {
    band.lineTo(point.x, point.y)
  }

  band.closePath()

  return band
}

type TrailLook = { colour: string; widthPx: number; opacity?: number }

// the way someone flew: out of nothing where the hit landed, full at its end, with the dark edge the game's own art has
export function drawTrail(ctx: CanvasRenderingContext2D, scale: number, points: Point[], look: TrailLook): void {
  const path = smoothed(points)
  const from = path[0]
  const to = path.at(-1)

  if (!from || !to || path.length < 2) {
    return
  }

  const { colour, widthPx, opacity = 1 } = look
  const fade = ctx.createLinearGradient(from.x, from.y, to.x, to.y)

  fade.addColorStop(0, 'rgb(0 0 0 / 0)')
  fade.addColorStop(0.55, 'rgb(0 0 0 / 0.75)')
  fade.addColorStop(1, 'rgb(0 0 0 / 1)')

  const width = (widthPx + 5) / scale
  const box = boxInCanvas(ctx, path, width)

  if (!box) {
    return
  }

  paintFaded(ctx, { box, fade, opacity }, (target) => {
    target.fillStyle = ink
    target.fill(bandOf(path, 0, width))
    target.fillStyle = colour
    target.fill(bandOf(path, 0, widthPx / scale))
  })
}

type Box = { left: number; top: number; width: number; height: number }

// the part of the canvas a band along the points covers, in its pixels
function boxInCanvas(ctx: CanvasRenderingContext2D, points: Point[], bandWidth: number): Box | null {
  const { a, b, c, d, e, f } = ctx.getTransform()
  const margin = bandWidth * Math.max(Math.hypot(a, b), Math.hypot(c, d))
  const across = points.map((point) => a * point.x + c * point.y + e)
  const down = points.map((point) => b * point.x + d * point.y + f)
  const left = Math.max(Math.floor(Math.min(...across) - margin), 0)
  const top = Math.max(Math.floor(Math.min(...down) - margin), 0)
  const width = Math.min(Math.ceil(Math.max(...across) + margin), ctx.canvas.width) - left
  const height = Math.min(Math.ceil(Math.max(...down) + margin), ctx.canvas.height) - top

  return width > 0 && height > 0 ? { left, top, width, height } : null
}

type FadedLook = { box: Box; fade: CanvasGradient; opacity: number }

let layer: CanvasRenderingContext2D | null = null

// paints on a canvas of its own, keeps of it what the fade lets through, and lays that over the stage. it is no larger
// than what is painted, as this happens for every trail in every frame
function paintFaded(
  ctx: CanvasRenderingContext2D,
  { box, fade, opacity }: FadedLook,
  paint: (target: CanvasRenderingContext2D) => void,
): void {
  layer ??= document.createElement('canvas').getContext('2d')

  if (!layer) {
    return
  }

  const { a, b, c, d, e, f } = ctx.getTransform()

  layer.canvas.width = box.width
  layer.canvas.height = box.height
  layer.setTransform(a, b, c, d, e - box.left, f - box.top)
  paint(layer)
  layer.globalCompositeOperation = 'destination-in'
  layer.fillStyle = fade
  layer.fillRect(-1e5, -1e5, 2e5, 2e5)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = opacity
  ctx.drawImage(layer.canvas, box.left, box.top)
  ctx.restore()
}

type StageText = { text: string; at: Point; px: number; colour: string; weight?: number }

// text straight on the art, with a rim of ink as the game's own numbers have
export function drawText(ctx: CanvasRenderingContext2D, scale: number, look: StageText): void {
  const { text, at, px, colour, weight = 800 } = look
  const size = px / scale

  ctx.font = `${weight} ${size}px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(size * 0.22, 4 / scale)
  ctx.strokeStyle = ink
  ctx.strokeText(text, at.x, at.y)
  ctx.fillStyle = colour
  ctx.fillText(text, at.x, at.y)
}
