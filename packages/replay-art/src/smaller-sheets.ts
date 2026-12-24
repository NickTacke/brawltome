// sheets at a half and a quarter of their size, for a player drawn small. a browser blends only the four pixels nearest
// to each one it draws, so below about half size it skips some, and the thin black outlines break up into dots.
// imageSmoothingQuality is no way out: Firefox doesn't have it, Chrome on a Mac ignores it for a sheet composed on the
// GPU, and Safari drops frames with it. browser only
import type { Canvas } from './canvas.ts'
import { canvasOf } from './canvas.ts'
import type { PieceRow } from './format.ts'

// drawn below this share of its size, a picture gives way to its half
const SMALL = 0.5
const SMALLEST_SHARE = 1 / 4

type Picture = ImageBitmap | Canvas

// made when first drawn, and gone with the picture they were made from
const halves = new WeakMap<Picture, Picture>()

// halfOf blends each four pixels of a picture into one, or is undefined where the browser gives no canvas for it
function halfOf(picture: Picture): Picture | undefined {
  const known = halves.get(picture)

  if (known) {
    return known
  }

  const { width, height } = picture
  const canvas = canvasOf(Math.ceil(width / 2), Math.ceil(height / 2))
  const context = canvas.getContext('2d')

  if (!context) {
    return undefined
  }

  context.drawImage(picture, 0, 0, width / 2, height / 2)
  // a canvas comes back empty when the GPU restarts, so the next draw makes a new one
  canvas.addEventListener('contextlost', () => halves.delete(picture))
  halves.set(picture, canvas)

  return canvas
}

// share is the picture's size as a part of the sheet's
type SizedSheet = { picture: Picture; share: number }

function sizedFor(sheet: ImageBitmap, scale: number): SizedSheet {
  let picture: Picture = sheet
  let share = 1

  while (scale / share < SMALL && share > SMALLEST_SHARE) {
    const half = halfOf(picture)

    if (!half) {
      break
    }

    picture = half
    share /= 2
  }

  return { picture, share }
}

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

// drawPiece draws a sheet's piece under the context's transform, which shows a level unit zoom canvas pixels wide
export function drawPiece(ctx: Context, sheet: ImageBitmap, piece: PieceRow, zoom: number) {
  const [, sx, sy, sw, sh, x, y, w, h] = piece
  const { picture, share } = sizedFor(sheet, (zoom * w) / sw)

  if (share === 1) {
    ctx.drawImage(sheet, sx, sy, sw, sh, x, y, w, h)

    return
  }

  // cut out on whole pixels, as Safari is slow at anything else: a little more than the piece, but less than the 4
  // pixels between two pieces of a sheet
  const left = Math.floor(sx * share)
  const top = Math.floor(sy * share)
  const width = Math.ceil((sx + sw) * share) - left
  const height = Math.ceil((sy + sh) * share) - top
  const unitsX = w / sw / share
  const unitsY = h / sh / share
  const drawnX = x + (left - sx * share) * unitsX
  const drawnY = y + (top - sy * share) * unitsY

  ctx.drawImage(picture, left, top, width, height, drawnX, drawnY, width * unitsX, height * unitsY)
}
