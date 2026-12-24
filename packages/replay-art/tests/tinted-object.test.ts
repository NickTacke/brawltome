// an object in the level's colour, as a companion and a waiting sidekick are drawn: the game's own numbers come out of
// the canvas calls, worked out here on a canvas of one pixel
import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Matrix, Tint } from '@brawltome/replay-core'
import { levelTintOf } from '@brawltome/replay-core'
import { drawObject } from '../src/draw.ts'
import { onePiecePose, onePieceReplay } from './one-piece-replay.ts'

// red, green, blue and alpha, the colours already times the alpha
type Pixel = [number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]
const CLEAR: Pixel = [0, 0, 0, 0]

const blends: Record<string, (source: Pixel, under: Pixel) => Pixel> = {
  'source-over': (source, under) => mix(source, under, 1, 1 - source[3]),
  'source-atop': (source, under) => mix(source, under, under[3], 1 - source[3]),
  'source-in': (source, under) => mix(source, under, under[3], 0),
  lighter: (source, under) => mix(source, under, 1, 1),
}

function mix(source: Pixel, under: Pixel, ofSource: number, ofUnder: number): Pixel {
  const channel = (index: 0 | 1 | 2 | 3) => source[index] * ofSource + under[index] * ofUnder

  return [channel(0), channel(1), channel(2), Math.min(1, channel(3))]
}

class PixelCanvas {
  readonly width = 1
  readonly height = 1
  pixel: Pixel = CLEAR
  globalAlpha = 1
  globalCompositeOperation = 'source-over'
  fillStyle = ''
  readonly canvas = this

  getContext() {
    return this
  }

  save() {}

  restore() {
    this.globalAlpha = 1
    this.globalCompositeOperation = 'source-over'
  }

  setTransform() {}

  clearRect() {
    this.pixel = CLEAR
  }

  drawImage({ pixel }: { pixel: Pixel }) {
    this.paint(pixel)
  }

  fillRect() {
    const [red = 0, green = 0, blue = 0] = (this.fillStyle.match(/[\d.]+/g) ?? []).map(Number)

    this.paint([red, green, blue, 1])
  }

  private paint(source: Pixel) {
    const seen = source.map((channel) => channel * this.globalAlpha) as Pixel

    this.pixel = blends[this.globalCompositeOperation]?.(seen, this.pixel) ?? this.pixel
  }
}

beforeAll(() => {
  Object.assign(globalThis, { OffscreenCanvas: PixelCanvas })
})

afterAll(() => {
  Reflect.deleteProperty(globalThis, 'OffscreenCanvas')
})

function drawnOver(under: Pixel, colour: Pixel, tint: Tint | undefined, alpha = 1): number[] {
  const canvas = new PixelCanvas()

  const replay = onePieceReplay({ pixel: colour }, [0, 0, 0, 1, 1, 0, 0, 1, 1])
  const pose = { ...onePiecePose, alpha, tint }

  canvas.pixel = under
  drawObject(canvas as unknown as CanvasRenderingContext2D, replay, pose, IDENTITY)

  return canvas.pixel.slice(0, 3).map(Math.round)
}

const night: Pixel = [10, 20, 40, 1]
const orange: Pixel = [254, 203, 107, 1]

test('is its own colour without one', () => {
  expect(drawnOver(night, orange, undefined)).toEqual([254, 203, 107])
})

test("takes on the level's share of its colour", () => {
  expect(drawnOver(night, orange, levelTintOf([0, 0x543544, 0.24]))).toEqual([213, 166, 97])
})

test('fades with its own alpha as well', () => {
  expect(drawnOver(night, orange, levelTintOf([0, 0x543544, 0.24]), 0.5)).toEqual([112, 93, 69])
})

test('adds the colour of a level that darkens nothing', () => {
  expect(drawnOver(night, [100, 100, 100, 1], levelTintOf([0xffffff, 0x204060, 0.5]))).toEqual([116, 132, 148])
})
