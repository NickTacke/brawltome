// sheets at a half, a quarter and an eighth of their size, for a player drawn small. a browser blends only the four
// pixels nearest to each one it draws, so below about half size it skips some, and the thin black outlines break up into
// dots. imageSmoothingQuality is no way out: Firefox doesn't have it, Chrome on a Mac ignores it for a sheet composed on
// the GPU, and Safari drops frames with it. browser only
import type { Canvas } from './canvas.ts'
import { canvasOf } from './canvas.ts'
import type { PieceRow } from './format.ts'
import { shelvesOf } from './shelves.ts'

// drawn below this share of its size, a picture gives way to its half
const SMALL = 0.5
const MOST_HALVINGS = 3

// blending reaches a pixel past a piece, and up to two where the browser smooths the edge of a turned one
const GAP = 2

// a sheet and the pieces that are on its group's sheets
export type PiecedSheet = { sheet: ImageBitmap; pieces: PieceRow[] }

type Slot = { left: number; top: number; width: number; height: number }

// slots are where the picture has each piece, by keyOf
type Copy = { picture: ImageBitmap | Canvas; slots: Map<number, Slot> }

// each sheet's copies by how often they were halved, the sheet itself first. one is undefined where the browser gave no
// canvas for it. they're made when first drawn, and gone with their sheet
const copies = new WeakMap<ImageBitmap, Array<Copy | undefined>>()

// pieces don't overlap, so a piece is known by where it starts. a sheet two groups share has the same pieces in both
const keyOf = ([, sx, sy]: PieceRow) => sy * 0x10000 + sx

function wholeOf({ sheet, pieces }: PiecedSheet, sheetIndex: number): Copy {
  const own = pieces.filter((piece) => piece[0] === sheetIndex)
  const slots = new Map(own.map((piece) => [keyOf(piece), slotOf(piece)]))

  return { picture: sheet, slots }
}

const slotOf = ([, left, top, width, height]: PieceRow): Slot => ({ left, top, width, height })

// halfOf blends each four pixels of a picture's pieces into one, and gives every piece room of its own again: in a
// picture halved whole they'd come so close that a piece takes on its neighbour's edge
function halfOf({ picture, slots }: Copy, onLost: () => void): Copy | undefined {
  const halved = [...slots].map(([key, from]) => {
    return { key, from, width: Math.ceil(from.width / 2), height: Math.ceil(from.height / 2) }
  })

  const shelves = shelvesOf(halved, GAP)
  const canvas = canvasOf(shelves.width, shelves.height)
  const context = canvas.getContext('2d')

  if (!context) {
    return undefined
  }

  for (const { from, left, top, width, height } of shelves.placed) {
    context.drawImage(picture, from.left, from.top, width * 2, height * 2, left, top, width, height)
  }

  // a canvas comes back empty when the GPU restarts, so the next draw makes a new one
  canvas.addEventListener('contextlost', onLost)

  return { picture: canvas, slots: new Map(shelves.placed.map((slot) => [slot.key, slot])) }
}

function copyOf(from: PiecedSheet, sheetIndex: number, halvings: number): Copy | undefined {
  const made = copies.get(from.sheet) ?? [wholeOf(from, sheetIndex)]

  copies.set(from.sheet, made)

  for (let last = made.at(-1); last && made.length <= halvings; last = made.at(-1)) {
    made.push(halfOf(last, () => copies.delete(from.sheet)))
  }

  return made[halvings]
}

// halvingsFor is how often a picture drawn at a scale is halved first, so that no pixel of it is skipped
function halvingsFor(scale: number): number {
  let halvings = 0

  while (scale * 2 ** halvings < SMALL && halvings < MOST_HALVINGS) {
    halvings++
  }

  return halvings
}

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

// drawPiece draws a sheet's piece under the context's transform, which shows a level unit zoom canvas pixels wide
export function drawPiece(ctx: Context, from: PiecedSheet, piece: PieceRow, zoom: number) {
  const [sheetIndex, sx, sy, sw, sh, x, y, w, h] = piece
  const halvings = halvingsFor((zoom * w) / sw)
  const copy = halvings > 0 ? copyOf(from, sheetIndex, halvings) : undefined
  const slot = copy?.slots.get(keyOf(piece))

  if (!copy || !slot) {
    ctx.drawImage(from.sheet, sx, sy, sw, sh, x, y, w, h)

    return
  }

  // the slot is up to a pixel larger than the piece, so it covers as much more of the level
  const { left, top, width, height } = slot
  const drawnWidth = (width * 2 ** halvings * w) / sw
  const drawnHeight = (height * 2 ** halvings * h) / sh

  ctx.drawImage(copy.picture, left, top, width, height, x, y, drawnWidth, drawnHeight)
}
