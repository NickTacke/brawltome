// a piece drawn small is taken from a smaller copy of its sheet, and covers the same part of the level
import { afterAll, beforeEach, expect, test } from 'bun:test'
import type { Matrix } from '@brawltome/replay-core'
import { drawObject } from '../src/draw.ts'
import type { PieceRow } from '../src/format.ts'
import { drawPiece } from '../src/smaller-sheets.ts'
import { onePiecePose, onePieceReplay } from './one-piece-replay.ts'

type Pixels = { width: number; height: number; pixels: number[] }

const at = ({ width, height, pixels }: Pixels, x: number, y: number) =>
  x < 0 || y < 0 || x >= width || y >= height ? 0 : (pixels[y * width + x] ?? 0)

type Draw = { picture: Pixels; rects: number[] }

// a canvas that halves pictures as a browser does: a pixel drawn at half the size is the middle of the four under it
class HalvingCanvas extends EventTarget implements Pixels {
  readonly width: number
  readonly height: number
  readonly pixels: number[]
  readonly draws: Draw[] = []

  constructor(width: number, height: number) {
    super()
    this.width = width
    this.height = height
    this.pixels = Array.from({ length: width * height }, () => 0)
    made.push(this)
  }

  getContext(): HalvingCanvas | null {
    return this
  }

  save() {}

  restore() {}

  setTransform() {}

  drawImage(picture: Pixels, ...rects: number[]) {
    const [sx = 0, sy = 0, sw = 0, sh = 0, x = 0, y = 0, w = 0, h = 0] = rects

    this.draws.push({ picture, rects })

    if (sw !== w * 2 || sh !== h * 2) {
      return
    }

    for (let row = 0; row < h; row++) {
      for (let column = 0; column < w; column++) {
        const corner = [sx + column * 2, sy + row * 2] as const
        const four = [0, 1, 2, 3].map((n) => at(picture, corner[0] + (n % 2), corner[1] + (n >> 1)))

        this.pixels[(y + row) * this.width + x + column] = four.reduce((sum, pixel) => sum + pixel, 0) / 4
      }
    }
  }
}

class NoContextCanvas extends HalvingCanvas {
  override getContext() {
    return null
  }
}

const made: HalvingCanvas[] = []

// a piece of 40 by 20 pixels, a level unit to the pixel, and one of an odd size 4 pixels to the right of it. a third is
// under the first, and another sheet has one in the first one's place
const piece: PieceRow = [0, 8, 4, 40, 20, -20, -10, 40, 20]
const odd: PieceRow = [0, 52, 5, 11, 7, 3, 2, 11, 7]
const under: PieceRow = [0, 8, 30, 12, 12, 0, 0, 12, 12]
const elsewhere: PieceRow = [1, 8, 4, 30, 30, 0, 0, 30, 30]
const pieces = [piece, odd, under, elsewhere]

const isIn = ([, sx, sy, sw, sh]: PieceRow, x: number, y: number) => x >= sx && x < sx + sw && y >= sy && y < sy + sh

// sheetOf is a sheet with nothing on it but a piece's pixels, all 1
function sheetOf(...filled: PieceRow[]) {
  const width = 100
  const height = 60

  const pixels = Array.from({ length: width * height }, (_, index) => {
    const isFilled = filled.some((row) => isIn(row, index % width, Math.floor(index / width)))

    return isFilled ? 1 : 0
  })

  return { width, height, pixels } as unknown as ImageBitmap
}

type Target = { draws: Draw[] }

const contextOf = (canvas: Target) => canvas as unknown as CanvasRenderingContext2D

function drawn(sheet: ImageBitmap, row: PieceRow, zoom: number): Draw {
  const canvas = new HalvingCanvas(0, 0)

  made.pop()
  drawPiece(contextOf(canvas), { sheet, pieces }, row, zoom)

  const [draw] = canvas.draws

  if (!draw) {
    throw new Error('the piece was not drawn')
  }

  return draw
}

// how far past a piece a browser blends in, at most
const REACH = 2

// seenIn is what a draw takes from its picture, with the pixels around it that a browser blends in
function seenIn({ picture, rects: [left = 0, top = 0, width = 0, height = 0] }: Draw): number[][] {
  return Array.from({ length: height + 2 * REACH }, (_, row) => {
    return Array.from({ length: width + 2 * REACH }, (_, column) =>
      at(picture, left - REACH + column, top - REACH + row),
    )
  })
}

const original = globalThis.OffscreenCanvas

beforeEach(() => {
  Object.assign(globalThis, { OffscreenCanvas: HalvingCanvas })
  made.length = 0
})

afterAll(() => {
  Object.assign(globalThis, { OffscreenCanvas: original })
})

test('is taken from the sheet itself down to half its size', () => {
  const sheet = sheetOf(piece)

  expect(drawn(sheet, piece, 0.5)).toEqual({ picture: sheet as never, rects: [8, 4, 40, 20, -20, -10, 40, 20] })
  expect(made).toHaveLength(0)
})

test('is taken from a half below that, then a quarter, and an eighth at the smallest', () => {
  const sheet = sheetOf(piece)
  const sizeAt = (zoom: number) => drawn(sheet, piece, zoom).rects.slice(2, 4)

  expect(sizeAt(0.49)).toEqual([20, 10])
  expect(sizeAt(0.25)).toEqual([20, 10])
  expect(sizeAt(0.24)).toEqual([10, 5])
  expect(sizeAt(0.12)).toEqual([5, 3])
  expect(sizeAt(0.01)).toEqual([5, 3])
})

test('covers the same part of the level from every copy, and what an odd size takes in past it', () => {
  const sheet = sheetOf(piece, odd)

  expect(drawn(sheet, piece, 0.4).rects.slice(4)).toEqual([-20, -10, 40, 20])
  expect(drawn(sheet, piece, 0.1).rects.slice(4)).toEqual([-20, -10, 40, 24])
  expect(drawn(sheet, odd, 0.4).rects.slice(2)).toEqual([6, 4, 3, 2, 12, 8])
})

test('goes by the size it is drawn at, for a sheet with more than a pixel to the level unit', () => {
  const dense: PieceRow = [0, 8, 4, 40, 20, -10, -5, 20, 5]
  const { rects } = drawn(sheetOf(piece), dense, 0.8)

  expect(rects.slice(2)).toEqual([20, 10, -10, -5, 20, 5])
})

test('has all of its own pixels and none of its neighbour', () => {
  for (const zoom of [0.4, 0.2, 0.1]) {
    const draw = drawn(sheetOf(odd), odd, zoom)
    const beside = drawn(sheetOf(piece, odd), odd, zoom)
    const [, , width = 0, , , , levelWidth = 0] = draw.rects
    const seen = seenIn(draw).flat()
    const total = seen.reduce((sum, pixel) => sum + pixel, 0)

    expect(total * (levelWidth / width) ** 2).toBeCloseTo(11 * 7)
    expect(seenIn(beside).flat()).toEqual(seen)
  }
})

test('goes by the size of the level on the canvas, and of a bone that is turned and scaled', () => {
  const sizeAt = (levelToCanvas: Matrix, bone?: Matrix) => {
    const canvas = new HalvingCanvas(0, 0)

    drawObject(contextOf(canvas), onePieceReplay(sheetOf(piece), piece, bone), onePiecePose, levelToCanvas)

    return canvas.draws[0]?.rects[2]
  }

  expect(sizeAt([1, 0, 0, 1, 300, 200])).toBe(40)
  expect(sizeAt([0.4, 0, 0, 0.4, 300, 200])).toBe(20)
  expect(sizeAt([0.2, 0, 0, 0.2, 300, 200])).toBe(10)
  expect(sizeAt([0.4, 0, 0, 0.4, 300, 200], [0, 2, -2, 0, 0, 0])).toBe(40)
})

test('is drawn from the sheet itself where the browser gives no canvas, and does not ask again', () => {
  Object.assign(globalThis, { OffscreenCanvas: NoContextCanvas })

  const sheet = sheetOf(piece)

  for (let time = 0; time < 3; time++) {
    expect(drawn(sheet, piece, 0.1).rects).toEqual([8, 4, 40, 20, -20, -10, 40, 20])
  }

  expect(made).toHaveLength(1)
})

test('is drawn from the sheet itself when the copies were made without it', () => {
  const sheet = sheetOf(piece)
  const other: PieceRow = [0, 70, 30, 10, 10, 0, 0, 10, 10]

  expect(drawn(sheet, other, 0.4).rects).toEqual([70, 30, 10, 10, 0, 0, 10, 10])
})

test('makes a copy once, and again after the GPU lost it', () => {
  const sheet = sheetOf(piece)

  drawn(sheet, piece, 0.4)
  drawn(sheet, odd, 0.4)
  expect(made).toHaveLength(1)

  made[0]?.dispatchEvent(new Event('contextlost'))
  drawn(sheet, piece, 0.4)
  expect(made).toHaveLength(2)
})
