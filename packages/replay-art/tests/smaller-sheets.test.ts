// a piece drawn small is cut from a smaller copy of its sheet, and covers the same part of the level
import { afterAll, beforeEach, expect, test } from 'bun:test'
import { drawObject } from '../src/draw.ts'
import type { PieceRow } from '../src/format.ts'
import { drawPiece } from '../src/smaller-sheets.ts'
import { onePiecePose, onePieceReplay } from './one-piece-replay.ts'

type Size = { width: number; height: number }
type Draw = { picture: Size; rects: number[] }

class RecordingContext {
  readonly draws: Draw[] = []

  save() {}

  restore() {}

  setTransform() {}

  drawImage(picture: Size, ...rects: number[]) {
    this.draws.push({ picture, rects })
  }
}

const made: CopyCanvas[] = []

class CopyCanvas extends EventTarget {
  readonly width: number
  readonly height: number
  readonly context = new RecordingContext()

  constructor(width: number, height: number) {
    super()
    this.width = width
    this.height = height
    made.push(this)
  }

  getContext() {
    return this.context
  }
}

class NoContextCanvas {
  getContext() {
    return null
  }
}

const sheetOf = (width: number, height: number) => ({ width, height }) as ImageBitmap

// a piece of 40 by 20 pixels, a level unit to the pixel
const piece: PieceRow = [0, 8, 4, 40, 20, -20, -10, 40, 20]

function drawn(sheet: ImageBitmap, row: PieceRow, zoom: number): Draw | undefined {
  const context = new RecordingContext()

  drawPiece(context as unknown as CanvasRenderingContext2D, sheet, row, zoom)

  return context.draws[0]
}

const original = globalThis.OffscreenCanvas

beforeEach(() => {
  Object.assign(globalThis, { OffscreenCanvas: CopyCanvas })
  made.length = 0
})

afterAll(() => {
  Object.assign(globalThis, { OffscreenCanvas: original })
})

test('is cut from the sheet itself down to half its size', () => {
  const sheet = sheetOf(100, 60)

  expect(drawn(sheet, piece, 0.5)).toEqual({ picture: sheet, rects: [8, 4, 40, 20, -20, -10, 40, 20] })
  expect(made).toHaveLength(0)
})

test('is cut from a half below that, and from a quarter below a quarter', () => {
  const sheet = sheetOf(101, 60)

  expect(drawn(sheet, piece, 0.4)).toMatchObject({
    picture: { width: 51, height: 30 },
    rects: [4, 2, 20, 10, -20, -10, 40, 20],
  })

  expect(made[0]?.context.draws[0]).toEqual({ picture: sheet, rects: [0, 0, 50.5, 30] })

  expect(drawn(sheet, piece, 0.2)).toMatchObject({
    picture: { width: 26, height: 15 },
    rects: [2, 1, 10, 5, -20, -10, 40, 20],
  })

  expect(drawn(sheet, piece, 0.01)?.picture.width).toBe(26)
})

test('goes by the size it is drawn at, for a sheet with more than a pixel to the level unit', () => {
  const dense: PieceRow = [0, 8, 4, 40, 20, -10, -5, 20, 10]

  expect(drawn(sheetOf(100, 60), dense, 0.8)?.picture.width).toBe(50)
})

test('goes by the size of the level on the canvas', () => {
  const sheet = sheetOf(100, 60)
  const replay = onePieceReplay(sheet, piece)

  const drawnAt = (zoom: number) => {
    const context = new RecordingContext()

    drawObject(context as unknown as CanvasRenderingContext2D, replay, onePiecePose, [zoom, 0, 0, zoom, 300, 200])

    return context.draws[0]?.picture.width
  }

  expect(drawnAt(1)).toBe(100)
  expect(drawnAt(0.4)).toBe(50)
  expect(drawnAt(0.2)).toBe(25)
})

test('is cut from the sheet itself where the browser gives no canvas', () => {
  Object.assign(globalThis, { OffscreenCanvas: NoContextCanvas })

  const sheet = sheetOf(100, 60)

  expect(drawn(sheet, piece, 0.4)).toEqual({ picture: sheet, rects: [8, 4, 40, 20, -20, -10, 40, 20] })
})

test('is cut on whole pixels, and drawn as much larger as the cut is', () => {
  // from 5 to 17 across and 3 to 11 down: 2.5 to 8.5 and 1.5 to 5.5 in the half
  const odd: PieceRow = [0, 5, 3, 12, 8, 0, 0, 12, 8]

  expect(drawn(sheetOf(100, 60), odd, 0.4)?.rects).toEqual([2, 1, 7, 5, -1, -1, 14, 10])
})

test('makes a copy once, and again after the GPU lost it', () => {
  const sheet = sheetOf(100, 60)

  drawn(sheet, piece, 0.4)
  drawn(sheet, piece, 0.4)
  expect(made).toHaveLength(1)

  made[0]?.dispatchEvent(new Event('contextlost'))
  drawn(sheet, piece, 0.4)
  expect(made).toHaveLength(2)
})
