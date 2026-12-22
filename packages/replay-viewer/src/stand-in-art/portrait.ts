// a player before their art is drawn: their legend's portrait in their own colour, where the player's body is, with
// the few signs a fight needs to be followed: which way they face, the weapon they hold, a dodge and a hit
import type { PlayerDrawing } from '../art-adapter'
import type { Hit } from './fight-signs'

export type PortraitPictures = {
  portrait: CanvasImageSource | undefined
  // the game's own badge of the weapon held; none while unarmed
  weapon: CanvasImageSource | undefined
}

export type PortraitSigns = { hit: Hit | undefined }

// the game centres a legend's body this far above their feet, and every legend is twice that tall
const bodyMiddle = 80
const tileSize = 132
const half = tileSize / 2
const cornerShare = 0.24
const ground = '#17191d'
const outline = 'rgba(8, 9, 11, 0.9)'
const ringPx = 3
const hitRingPx = 3
const colourShare = 0.45
const outlinePx = 1.5
// a dodging player can't be hit, and the level shows through them
const dodgeAlpha = 0.45
const wedgeLength = 20
const wedgeHalfHeight = 15
const weaponSize = 58
const swingSize = 72
// how far a hit throws the tile off its place at first, and how far it leans, in radians
const knockUnits = 26
const leanRadians = 0.32

function tilePath(ctx: CanvasRenderingContext2D, grow: number): void {
  const edge = half + grow

  ctx.beginPath()
  ctx.roundRect(-edge, -edge, edge * 2, edge * 2, tileSize * cornerShare + grow)
}

function sizeOf(image: CanvasImageSource): { width: number; height: number } {
  if ('displayWidth' in image) {
    return { width: image.displayWidth, height: image.displayHeight }
  }

  return { width: Number(image.width), height: Number(image.height) }
}

// the picture's top, cut square, as the page shows a legend. portraits look to the right as they are drawn, so one
// facing left is mirrored
function drawPicture(ctx: CanvasRenderingContext2D, image: CanvasImageSource, isMirrored: boolean): void {
  const { width, height } = sizeOf(image)
  const side = Math.min(width, height)
  const left = (width - side) / 2

  ctx.save()
  tilePath(ctx, 0)
  ctx.clip()
  ctx.scale(isMirrored ? -1 : 1, 1)
  ctx.drawImage(image, left, 0, side, side, -half, -half, tileSize, tileSize)
  ctx.restore()
}

// the colour the game flashes over a player it just hit, and how strong it is, 0 to 1. the face stays as it is: the
// ring takes the colour instead
function flashOf(drawing: PlayerDrawing): { colour: string; strength: number } {
  const [red, green, blue] = drawing.tint?.add ?? [0, 0, 0]
  const strength = Math.min(1, Math.max(red, green, blue) / 255)
  const top = Math.max(red, green, blue, 1)
  const bright = [red, green, blue].map((channel) => Math.round((channel / top) * 255))

  return { colour: `rgb(${bright.join(', ')})`, strength }
}

// a hit throws the tile the way the player is sent and leans it over, both easing out as the stun runs down
function knock(ctx: CanvasRenderingContext2D, hit: Hit): void {
  const left = (1 - hit.progress) ** 2
  const side = hit.x < 0 ? -1 : 1

  ctx.translate(hit.x * knockUnits * left, hit.y * knockUnits * left)
  ctx.rotate(side * leanRadians * left)
}

// drawn as a line around the tile, so a dodging player's ring is all that stays solid of them
function drawRing(ctx: CanvasRenderingContext2D, drawing: PlayerDrawing): void {
  const flash = flashOf(drawing)
  const ring = (ringPx + hitRingPx * flash.strength) / drawing.scale

  tilePath(ctx, ring / 2)
  ctx.lineWidth = ring + (outlinePx * 2) / drawing.scale
  ctx.strokeStyle = outline
  ctx.stroke()
  ctx.lineWidth = ring
  ctx.strokeStyle = flash.strength > 0 ? flash.colour : drawing.color
  ctx.stroke()
}

// a wedge on the side the player faces, as the page's own tokens have it
function drawWedge(ctx: CanvasRenderingContext2D, drawing: PlayerDrawing): void {
  const side = drawing.facingRight ? 1 : -1
  const from = half + ringPx / drawing.scale

  ctx.beginPath()
  ctx.moveTo(side * from, -wedgeHalfHeight)
  ctx.lineTo(side * (from + wedgeLength), 0)
  ctx.lineTo(side * from, wedgeHalfHeight)
  ctx.closePath()
  ctx.fillStyle = drawing.color
  ctx.strokeStyle = outline
  ctx.lineWidth = outlinePx / drawing.scale
  ctx.fill()
  ctx.stroke()
}

// the weapon sits at the lower corner in front of the player, and comes forward while they use it
function drawWeapon(ctx: CanvasRenderingContext2D, drawing: PlayerDrawing, weapon: CanvasImageSource): void {
  const side = drawing.facingRight ? 1 : -1
  const isSwinging = drawing.state.move !== ''
  const size = isSwinging ? swingSize : weaponSize
  const middleX = side * (half + (isSwinging ? 12 : 0))
  const middleY = half - 8

  ctx.drawImage(weapon, middleX - size / 2, middleY - size / 2, size, size)
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  drawing: PlayerDrawing,
  portrait: CanvasImageSource | undefined,
): void {
  ctx.globalAlpha = drawing.state.dodging ? dodgeAlpha : 1
  tilePath(ctx, 0)
  ctx.fillStyle = ground
  ctx.fill()

  if (portrait) {
    drawPicture(ctx, portrait, !drawing.facingRight)
  } else {
    // without a portrait the tile carries the player's colour itself
    ctx.globalAlpha *= colourShare
    ctx.fillStyle = drawing.color
    ctx.fill()
  }

  ctx.globalAlpha = 1
}

export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  drawing: PlayerDrawing,
  pictures: PortraitPictures,
  signs: PortraitSigns,
): void {
  ctx.translate(drawing.x, drawing.y - bodyMiddle)

  if (signs.hit) {
    knock(ctx, signs.hit)
  }

  drawRing(ctx, drawing)
  drawWedge(ctx, drawing)
  drawFace(ctx, drawing, pictures.portrait)

  if (pictures.weapon) {
    drawWeapon(ctx, drawing, pictures.weapon)
  }
}
