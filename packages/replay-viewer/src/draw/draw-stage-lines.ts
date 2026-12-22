// the level as the game tests it: its collision lines and where a player is knocked out. line widths are screen
// pixels divided by the scale
import type { BlastZones, StageGeometry } from '@brawltome/replay-core'
import { segmentAt } from '@brawltome/replay-core'
import type { HitboxPart } from '../hitbox-runs'

const lineColor = 'rgba(255, 255, 255, 0.85)'
const blastColor = '#e5484d'
const unknownPlayerColor = '#888888'

// a trigger line only starts events, so it isn't drawn
function isDrawn(kind: string | undefined): boolean {
  return !kind?.includes('Trigger')
}

// hard lines solid, platforms a player drops through dashed
export function drawCollisions(ctx: CanvasRenderingContext2D, stage: StageGeometry, step: number, scale: number): void {
  ctx.strokeStyle = lineColor
  ctx.lineWidth = 2 / scale
  ctx.lineCap = 'round'

  for (const segment of stage.platforms ?? []) {
    const line = isDrawn(segment.kind) ? segmentAt(segment, step) : undefined

    if (!line) {
      continue
    }

    ctx.setLineDash(segment.isSoft ? [8 / scale, 6 / scale] : [])
    ctx.beginPath()
    ctx.moveTo(line.fromX, line.fromY)
    ctx.lineTo(line.toX, line.toY)
    ctx.stroke()
  }

  ctx.setLineDash([])
}

// the knockout lines for a player in hitstun, and faintly the further ones for a player who isn't
export function drawBlastZones(ctx: CanvasRenderingContext2D, zones: BlastZones, scale: number): void {
  const extra = zones.extra ?? 0
  const left = zones.hardLeft ? 0 : extra
  const right = zones.hardRight ? 0 : extra
  const top = zones.softTop ? extra : 0

  ctx.strokeStyle = blastColor
  ctx.lineWidth = 2 / scale
  ctx.strokeRect(zones.x, zones.y, zones.width, zones.height)

  if (left + right + top === 0) {
    return
  }

  ctx.globalAlpha = 0.4
  ctx.setLineDash([10 / scale, 8 / scale])
  ctx.strokeRect(zones.x - left, zones.y - top, zones.width + left + right, zones.height + top)
  ctx.setLineDash([])
}

// the game tests the capsule that fits each part's box, its radius the smaller half
export function drawHitboxParts(
  ctx: CanvasRenderingContext2D,
  parts: HitboxPart[],
  colors: Map<number, string>,
  scale: number,
  fillAlpha = 0.25,
): void {
  ctx.lineWidth = 2 / scale

  for (const part of parts) {
    // a part with no size has nothing to test, and the canvas refuses a negative corner
    if (part.radiusX <= 0 || part.radiusY <= 0) {
      continue
    }

    const color = colors.get(part.slot) ?? unknownPlayerColor
    const radius = Math.min(part.radiusX, part.radiusY)

    ctx.fillStyle = color
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.roundRect(part.x - part.radiusX, part.y - part.radiusY, part.radiusX * 2, part.radiusY * 2, radius)
    ctx.globalAlpha = fillAlpha
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.stroke()
  }
}
