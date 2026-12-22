// a player before their art is drawn: their legend's portrait in their own colour, where the player's body is
import type { PlayerDrawing } from '../art-adapter'

// the game centres a legend's body this far above their feet, and every legend is twice that tall
const bodyMiddle = 80
const tileSize = 132
const cornerShare = 0.24
const ground = '#17191d'
const outline = 'rgba(8, 9, 11, 0.9)'
const ringPx = 3
const colourShare = 0.45
const outlinePx = 1.5

function tilePath(ctx: CanvasRenderingContext2D, grow: number): void {
  const half = tileSize / 2 + grow

  ctx.beginPath()
  ctx.roundRect(-half, -half, half * 2, half * 2, tileSize * cornerShare + grow)
}

// the picture's top, cut square, as the page shows a legend
function drawPicture(ctx: CanvasRenderingContext2D, image: ImageBitmap, isMirrored: boolean): void {
  const side = Math.min(image.width, image.height)
  const left = (image.width - side) / 2

  ctx.save()
  tilePath(ctx, 0)
  ctx.clip()
  ctx.scale(isMirrored ? -1 : 1, 1)
  ctx.drawImage(image, left, 0, side, side, -tileSize / 2, -tileSize / 2, tileSize, tileSize)
  ctx.restore()
}

// the game flashes a player it just hit; the tile takes the colour it adds
function drawFlash(ctx: CanvasRenderingContext2D, drawing: PlayerDrawing): void {
  const [red, green, blue] = drawing.tint?.add ?? [0, 0, 0]
  const strength = Math.max(red, green, blue) / 255

  if (strength <= 0) {
    return
  }

  tilePath(ctx, 0)
  ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${Math.min(0.7, strength)})`
  ctx.fill()
}

// portraits look to the right as they are drawn, so one facing left is mirrored
export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  drawing: PlayerDrawing,
  image: ImageBitmap | undefined,
): void {
  ctx.translate(drawing.x, drawing.y - bodyMiddle)

  tilePath(ctx, (ringPx + outlinePx) / drawing.scale)
  ctx.fillStyle = outline
  ctx.fill()
  tilePath(ctx, ringPx / drawing.scale)
  ctx.fillStyle = drawing.color
  ctx.fill()
  tilePath(ctx, 0)
  ctx.fillStyle = ground
  ctx.fill()

  if (image) {
    drawPicture(ctx, image, !drawing.facingRight)
  } else {
    // without a portrait the tile carries the player's colour itself
    ctx.globalAlpha = colourShare
    ctx.fillStyle = drawing.color
    ctx.fill()
    ctx.globalAlpha = 1
  }

  drawFlash(ctx, drawing)
}
