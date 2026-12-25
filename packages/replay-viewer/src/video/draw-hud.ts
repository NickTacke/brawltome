// what the viewer lays over the stage's top edge, drawn on a video's canvas: the players' damage and stocks, and who
// knocked out whom. one em is a portrait in the corner. the sizes are the ones in ui/styles.ts
import type { Match, Overlays } from '@brawltome/match-drawing'
import { damageColor, damageNumberColor } from '../damage-color'
import type { HudPlayer, KnockoutBanner, StockLoss } from '../hud'
import { bannerAt, hudRowsAt } from '../hud'
import type { Knockout } from '../knockouts'
import type { FaceName } from '../portraits'
import { picturesOf } from '../portraits'
import type { Face } from './draw-face'
import { drawFace, drawPicture } from './draw-face'
import type { Label } from './draw-label'
import { darkEdge, drawLabel } from './draw-label'
import type { LoadedPicture, LoadedPictures } from './pictures'

export type HudDrawing = {
  match: Match
  step: number
  overlays: Overlays
  knockouts: Knockout[]
  pictures: LoadedPictures
  fontFamily: string
}

const red = { color: '#f0141e', outline: 'rgba(70, 0, 6, 0.95)', outlineEm: 0.14 }
const centred = { align: 'center', baseline: 'middle' } as const

function drawDamageArc(ctx: CanvasRenderingContext2D, damage: number, em: number): void {
  const arc = new Path2D('M 95 52 A 45 45 0 0 1 40 94')

  ctx.save()
  ctx.scale(em / 100, em / 100)
  ctx.lineCap = 'round'
  ctx.lineWidth = 17
  ctx.strokeStyle = darkEdge
  ctx.stroke(arc)
  ctx.lineWidth = 11
  ctx.strokeStyle = damageColor(damage)
  ctx.stroke(arc)
  ctx.restore()
}

function drawLoss(ctx: CanvasRenderingContext2D, loss: StockLoss, em: number, fontFamily: string): void {
  ctx.globalAlpha = loss.alpha
  ctx.translate(em / 2, em / 2 + (1 - loss.landed) * 0.45 * em)
  ctx.rotate((loss.landed * -14 * Math.PI) / 180)
  drawLabel(ctx, fontFamily, { copy: '-1', x: 0, y: 0, sizePx: em * 0.72, ...red, ...centred })
}

function drawPlayer(ctx: CanvasRenderingContext2D, player: HudPlayer, face: Omit<Face, 'name' | 'color' | 'wanted'>) {
  const { em, fontFamily } = face
  const label = (written: Label) => drawLabel(ctx, fontFamily, written)

  drawFace(ctx, { ...face, name: player.name, color: player.color, wanted: player.pictures })
  drawDamageArc(ctx, player.damage, em)

  const count = player.stocks ?? player.points

  if (count !== undefined) {
    const place = { x: em * -0.08, y: em * 1.03, align: 'left', baseline: 'bottom' } as const

    label({ copy: String(count), sizePx: em * 0.36, color: '#fff', ...place })
  }

  const place = { x: em * 1.16, y: em * 0.14, align: 'right', baseline: 'top' } as const

  label({
    copy: String(Math.floor(player.damage)),
    sizePx: em * 0.34,
    color: damageNumberColor(player.damage),
    ...place,
  })

  if (player.loss) {
    drawLoss(ctx, player.loss, em, fontFamily)
  }
}

function drawCorner(ctx: CanvasRenderingContext2D, em: number, drawing: HudDrawing): void {
  const { match, knockouts, step, pictures, fontFamily } = drawing

  hudRowsAt(match, knockouts, step).forEach((row, rowIndex) => {
    const rowWidth = (row.length * 1.3 - 0.3) * em
    // the second row stands half a portrait to the left, as the second team in the game
    const left = ctx.canvas.width - (0.4 + rowIndex * 0.6) * em - rowWidth
    const top = (0.54 + rowIndex * 1.46) * em

    row.forEach((player, index) => {
      ctx.save()
      ctx.translate(left + index * 1.3 * em, top)
      drawPlayer(ctx, player, { pictures, em, fontFamily })
      ctx.restore()
    })
  })
}

// the game sets a head a little lower in the line than in the corner
function drawLowered(ctx: CanvasRenderingContext2D, picture: LoadedPicture, em: number): void {
  ctx.save()

  if (picture.place) {
    ctx.translate(em * -0.023, em * 0.063)
  }

  drawPicture(ctx, picture, em)
  ctx.restore()
}

const greys = new WeakMap<ImageBitmap, ImageBitmap>()

// the picture without its colour and a little darker. a canvas filter would do it in one line, but Safari has none
function greyOf(image: ImageBitmap): ImageBitmap {
  const known = greys.get(image)

  if (known) {
    return known
  }

  const canvas = new OffscreenCanvas(image.width, image.height)
  const ctx = canvas.getContext('2d')

  if (!ctx) {
    return image
  }

  const paint = (operation: GlobalCompositeOperation, color: string) => {
    ctx.globalCompositeOperation = operation
    ctx.fillStyle = color
    ctx.fillRect(0, 0, image.width, image.height)
  }

  ctx.drawImage(image, 0, 0)
  paint('saturation', '#808080')
  paint('multiply', '#d9d9d9')
  // the fills also colour what was empty round the head
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(image, 0, 0)

  const grey = canvas.transferToImageBitmap()

  greys.set(image, grey)

  return grey
}

function drawKnockedOut(ctx: CanvasRenderingContext2D, picture: LoadedPicture, em: number): void {
  drawLowered(ctx, { ...picture, image: greyOf(picture.image) }, em)
}

function drawKnockoutLine(
  ctx: CanvasRenderingContext2D,
  { killer, victim, landed, alpha }: KnockoutBanner,
  cornerEm: number,
  { match, pictures, fontFamily }: HudDrawing,
): void {
  // larger than the corner, as in the game
  const em = cornerEm * 1.25
  const wordPx = em * 0.5

  const faceOf = (slot: number, face: FaceName): Face => ({
    name: match.names.get(slot) ?? '',
    color: match.colors.get(slot) ?? '#888888',
    wanted: picturesOf(match, slot, face),
    pictures,
    em,
    fontFamily,
  })

  ctx.save()
  ctx.font = `italic 800 ${wordPx}px ${fontFamily}`

  const wordWidth = ctx.measureText('KO').width
  const lineWidth = em * 2.32 + wordWidth

  ctx.globalAlpha = alpha
  ctx.translate((ctx.canvas.width - lineWidth) / 2, cornerEm * 0.2 + em * 0.34)
  drawFace(ctx, faceOf(killer, 'victory'), drawLowered)

  ctx.save()
  ctx.translate(em * 1.13 + wordWidth / 2, em / 2)
  ctx.rotate((-8 * Math.PI) / 180)
  // the word comes down onto the line from a third larger
  ctx.scale(1 + (1 - landed) / 3, 1 + (1 - landed) / 3)
  drawLabel(ctx, fontFamily, { copy: 'KO', x: 0, y: 0, sizePx: wordPx, ...red, ...centred })
  ctx.restore()

  ctx.translate(lineWidth - em, 0)
  drawFace(ctx, faceOf(victim, 'ko'), drawKnockedOut)
  ctx.restore()
}

export function drawHud(ctx: CanvasRenderingContext2D, drawing: HudDrawing): void {
  const { match, step, overlays, knockouts } = drawing
  const em = ctx.canvas.width * 0.0367
  const banner = overlays.knockouts ? bannerAt(match, knockouts, step) : undefined

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)

  if (banner) {
    drawKnockoutLine(ctx, banner, em, drawing)
  }

  if (overlays.hud) {
    drawCorner(ctx, em, drawing)
  }

  ctx.restore()
}
