// the shadow on the ground, as the game's own: one flat black ellipse (`a_GameplayShadow` in UI_1.swf)
import type { ShadowDrawing } from '../art-adapter'

// the ellipse's top lies this far above the ground, in level units
const LIFT = 2

export function drawGroundShadow(ctx: CanvasRenderingContext2D, shadow: ShadowDrawing): void {
  const { fromX, fromY, toX, toY, height, alpha } = shadow
  const width = Math.hypot(toX - fromX, toY - fromY)

  ctx.translate(fromX, fromY - LIFT)
  ctx.rotate(Math.atan2(toY - fromY, toX - fromX))

  ctx.globalAlpha = alpha
  ctx.fillStyle = '#000000'
  ctx.beginPath()
  ctx.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2)
  ctx.fill()
}
