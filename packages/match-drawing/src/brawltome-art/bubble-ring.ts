import type { BubbleDrawing } from '../art-adapter'

const background = '#17191d'

// the bubble for an export made before the game's own bubble art was exported, or while that art hasn't arrived: a
// ring in the player's colour with a point towards where they are
export function drawBubbleRing(ctx: CanvasRenderingContext2D, bubble: BubbleDrawing): void {
  const radians = (bubble.angle * Math.PI) / 180

  const pointAt = (angle: number, distance: number) =>
    [bubble.x + Math.cos(angle) * distance, bubble.y + Math.sin(angle) * distance] as const

  ctx.globalAlpha *= bubble.alpha
  ctx.fillStyle = background
  ctx.strokeStyle = bubble.color
  ctx.lineWidth = 2 / bubble.scale
  ctx.beginPath()
  ctx.arc(bubble.x, bubble.y, bubble.radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = bubble.color
  ctx.beginPath()
  ctx.moveTo(...pointAt(radians, bubble.radius + 40))
  ctx.lineTo(...pointAt(radians - 0.3, bubble.radius))
  ctx.lineTo(...pointAt(radians + 0.3, bubble.radius))
  ctx.fill()
}
