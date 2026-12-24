// the art a level animates over its background, through the stage it's put into: these tests mock nothing but the
// browser's images and the setting for less motion
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { backgroundToCanvas } from '@brawltome/replay-core'
import type { StageDrawing } from '../src/art-adapter'
import type { Backdrop } from '../src/brawltome-art/backdrop'
import type { StageArt } from '../src/brawltome-art/stage-art'
import { drawStageArt, loadStageArt } from '../src/brawltome-art/stage-art'
import type { StageBackdropOptions } from '../src/brawltome-art/stage-backdrop'
import { loadStageBackdrop } from '../src/brawltome-art/stage-backdrop'
import type { Drawn } from './support/fake-canvas'
import { cornerOf, fakeContext, imagesOf } from './support/fake-canvas'

type Bitmap = { source: string; isClosed: boolean; close: () => void }

let made: Bitmap[]
let gone: Set<string>
const madeBitmaps = globalThis.createImageBitmap
const madeMatchMedia = globalThis.matchMedia

// a bitmap says which file it came from and whether it was given back
function bitmapOf(source: string): Bitmap {
  const bitmap = { source, isClosed: false, close: () => void (bitmap.isClosed = true) }

  made.push(bitmap)

  return bitmap
}

beforeEach(() => {
  made = []
  gone = new Set()
  globalThis.createImageBitmap = (async (blob: Blob) => bitmapOf(await blob.text())) as never
})

afterEach(() => {
  globalThis.createImageBitmap = madeBitmaps
  globalThis.matchMedia = madeMatchMedia
})

// a ray that fades in over its first two frames and a smoke that is drawn as it is
const backdrop = {
  sheets: ['Backdrop.0'],
  pieces: [
    [0, 10, 20, 30, 40, -5, -6, 15, 20],
    [0, 50, 60, 70, 80, 0, 0, 70, 80],
  ],
  animations: [
    {
      frameCount: 100,
      frames: [
        [0, [0, 1, 0, 0, 1, 0, 0, 0.25]],
        [1, [0, 1, 0, 0, 1, 2, 0]],
      ],
    },
    { frameCount: 1, frames: [[0, [1]]] },
  ],
  elements: [
    { animation: 0, matrix: [2, 0, 0, 2, 100, 200] },
    { animation: 1, matrix: [1, 0, 0, 1, 300, 400] },
  ],
}

const piece = (file: string) => ({ file, x: 0, y: 0, width: 10, height: 10, rotation: 0 })

const artAssets = {
  'Plat.png': 'art/plat.webp',
  'Lit.png': 'art/lit.webp',
  'Glow.png': 'art/glow.webp',
  'Backdrop.0': 'sheets/backdrop.webp',
  'BG_Anim.jpg': 'sheets/animated.webp',
  'Outside.png': '../secret.webp',
}

// one round of a platform that slides so far right and back
const sliding = (far: number) => ({
  periodMs: 3200,
  keys: [
    [0, 0, 0, 0],
    [1600, far, 0, 0],
    [3200, 0, 0, 0],
  ],
})

function mapWith(field: unknown) {
  return {
    format: 3,
    background: { asset: 'sheets/still.webp', width: 1920, height: 1080 },
    layout: { art: [piece('Plat.png')], movements: [sliding(100)] },
    artAssets,
    backdrop: field,
  }
}

const storeWith = (field: unknown) => (url: string) => {
  if (url === 'maps/m.json') {
    return Promise.resolve(Response.json(mapWith(field)))
  }

  return Promise.resolve(new Response(url, { status: gone.has(url) ? 404 : 200 }))
}

type Setup = { field?: unknown; stepMs?: number; options?: Partial<StageBackdropOptions> }

// a level and what it animates now
type Level = { stage: StageArt; backdrop?: Backdrop }

function assetUrl(path: string): string {
  if (path.startsWith('..')) {
    throw new Error(`${path} is outside the art store`)
  }

  return path
}

async function stillStage(field: unknown, stepMs = 16): Promise<StageArt> {
  const source = { assetUrl, mapPath: 'maps/m.json', background: undefined, stepMs }

  return loadStageArt(source, storeWith(field), new AbortController().signal)
}

async function animated({ field = backdrop, stepMs, options = {} }: Setup = {}): Promise<Level> {
  const stage = await stillStage(field, stepMs)
  const signal = new AbortController().signal
  const wanted = { playerCount: 2, get: storeWith(field), signal, ...options }

  return { stage, backdrop: await loadStageBackdrop(stage, wanted) }
}

function drawn({ stage, backdrop: shown }: Level, step = 0, size = { width: 1920, height: 1080 }): Drawn[] {
  const ctx = fakeContext(size as HTMLCanvasElement)

  drawStageArt(ctx, stage, { ...size, levelToCanvas: [1, 0, 0, 1, 0, 0], step } as StageDrawing, shown)

  return imagesOf(ctx)
}

// where a point of the picture lands on the canvas
function onCanvas(x: number, y: number, { width, height } = { width: 1920, height: 1080 }): [number, number] {
  const [a, b, c, d, tx, ty] = backgroundToCanvas({ width: 1920, height: 1080 }, width, height)

  return [a * x + c * y + tx, b * x + d * y + ty]
}

const filesOf = (images: Drawn[]) => images.map(({ image }) => (image as Bitmap).source)

const STILL = ['sheets/still.webp', 'art/plat.webp']
const ANIMATED = ['sheets/still.webp', 'sheets/backdrop.webp', 'sheets/backdrop.webp', 'art/plat.webp']

describe('the art a level animates over its background', () => {
  test('is drawn over the picture and under the level, bottom first', async () => {
    const images = drawn(await animated())

    expect(filesOf(images)).toEqual(ANIMATED)
    expect(images[1].box).toEqual([10, 20, 30, 40, -5, -6, 15, 20])
    expect(images[2].box).toEqual([50, 60, 70, 80, 0, 0, 70, 80])
  })

  test('goes where its element and its frame put it, in the units of the picture', async () => {
    const level = await animated()

    const small = { width: 960, height: 540 }

    expect(cornerOf(drawn(level, 0)[1], 0, 0)).toEqual(onCanvas(90, 188))
    // the second frame moves it 2 units, which the element doubles
    expect(cornerOf(drawn(level, 2)[1], 0, 0)).toEqual(onCanvas(94, 188))
    expect(cornerOf(drawn(level, 0, small)[1], 0, 0)).toEqual(onCanvas(90, 188, small))
  })

  test('shows at a frame that is not listed what the one before it does', async () => {
    const frames = [0, 3, 4, 10].map((from) => [from, [0, 1, 0, 0, 1, from, 0]])
    const animations = [{ frameCount: 12, frames }, backdrop.animations[1]]
    const level = await animated({ field: { ...backdrop, animations } })
    const leftAt = (step: number) => cornerOf(drawn(level, step)[1], 0, 0)[0].toFixed(6)

    // steps of the frames 0, 2, 3, 4, 9, 10 and 11. each listed frame puts the piece its own number right, doubled
    expect([0, 5, 7, 10, 23, 26, 28].map(leftAt)).toEqual(
      [0, 0, 3, 4, 4, 10, 10].map((shown) => onCanvas(90 + 2 * shown, 188)[0].toFixed(6)),
    )
  })

  test('takes a frame count of any size, as only the listed frames are kept', async () => {
    const animations = [{ ...backdrop.animations[0], frameCount: 2 ** 40 }, backdrop.animations[1]]
    const level = await animated({ field: { ...backdrop, animations } })

    expect(cornerOf(drawn(level, 100_000)[1], 0, 0)).toEqual(onCanvas(94, 188))
  })

  test('shows the frame of the step alone, so a step looks the same after a jump back', async () => {
    const level = await animated()
    const before = drawn(level, 2)

    drawn(level, 5000)

    expect(drawn(level, 2)).toEqual(before)
  })

  test('counts in ticks of the game when a step is longer than one', async () => {
    const level = await animated({ stepMs: 32 })

    expect(cornerOf(drawn(level, 1)[1], 0, 0)).toEqual(onCanvas(94, 188))
  })

  test('stands as the match starts it when the page drawing the stage gives no step', async () => {
    const level = await animated()

    expect(drawn(level, undefined as never)).toEqual(drawn(level, 0))
  })

  test('takes the opacity of its frame, and the platforms drawn after it are solid again', async () => {
    const faint = { ...backdrop, elements: [backdrop.elements[1], backdrop.elements[0]] }

    expect(drawn(await animated({ field: faint })).map(({ alpha }) => alpha)).toEqual([1, 1, 0.25, 1])
  })

  test('starts at the frame its element says, and is gone after the rounds it plays', async () => {
    const [ray, smoke] = backdrop.elements
    const late = await animated({ field: { ...backdrop, elements: [{ ...ray, startFrame: 1 }, smoke] } })
    const once = await animated({ field: { ...backdrop, elements: [{ ...ray, plays: 1 }, smoke] } })

    expect(cornerOf(drawn(late)[1], 0, 0)).toEqual(onCanvas(94, 188))
    // its 100 frames are 261 steps
    expect(filesOf(drawn(once, 260))).toEqual(ANIMATED)
    expect(filesOf(drawn(once, 261))).toEqual([STILL[0], 'sheets/backdrop.webp', STILL[1]])
  })

  test('brings the picture and the platform art that go with it', async () => {
    const field = { ...backdrop, picture: 'BG_Anim.jpg', art: [piece('Lit.png')] }

    expect(filesOf(drawn(await animated({ field })))).toEqual([
      'sheets/animated.webp',
      ...ANIMATED.slice(1, 3),
      'art/lit.webp',
    ])
  })

  test('moves the platforms that go with it as the level moves its own', async () => {
    const level = await animated({ field: { ...backdrop, art: [{ ...piece('Lit.png'), movement: 0 }] } })

    // 50 steps are 800 ms, half the way there
    expect(cornerOf(drawn(level, 50)[3], 0, 0)).toEqual([50, 0])
  })

  test('moves them by the length of the steps the match has', async () => {
    const field = { ...backdrop, art: [{ ...piece('Lit.png'), movement: 0 }] }

    expect(cornerOf(drawn(await animated({ field, stepMs: 32 }), 25)[3], 0, 0)).toEqual([50, 0])
  })

  test('moves them by its own movements where it brings those', async () => {
    const art = [{ ...piece('Lit.png'), movement: 1 }]
    const level = await animated({ field: { ...backdrop, art, movements: [sliding(100), sliding(300)] } })

    expect(cornerOf(drawn(level, 50)[3], 0, 0)).toEqual([150, 0])
  })

  test('takes the platforms away on a level that has none with it', async () => {
    expect(filesOf(drawn(await animated({ field: { ...backdrop, art: [] } })))).toEqual(ANIMATED.slice(0, 3))
  })

  test('does without a platform whose image the export left out', async () => {
    const level = await animated({ field: { ...backdrop, art: [piece('Lost.png'), piece('Lit.png')] } })

    expect(filesOf(drawn(level))).toEqual([...ANIMATED.slice(0, 3), 'art/lit.webp'])
  })
})

describe('the still picture is kept', () => {
  test('until the art is there', async () => {
    expect(filesOf(drawn({ stage: await stillStage(backdrop) }))).toEqual(STILL)
  })

  test('with more than four players, as in the game, and nothing is loaded for it', async () => {
    expect(filesOf(drawn(await animated({ options: { playerCount: 4 } })))).toEqual(ANIMATED)

    made = []

    expect(filesOf(drawn(await animated({ options: { playerCount: 5 } })))).toEqual(STILL)
    expect(made).toHaveLength(2)
  })

  test('for whoever asked their system for less motion', async () => {
    globalThis.matchMedia = ((query: string) => ({ matches: query.includes('reduce') })) as never

    expect(filesOf(drawn(await animated()))).toEqual(STILL)
  })

  test('by a level whose own background is gone, which has nothing to animate it over', async () => {
    const field = { ...backdrop, art: [piece('Lit.png')] }
    const { backdrop: loaded } = await animated({ field })

    gone = new Set(['sheets/still.webp'])

    const level = await animated({ field })

    expect(level.backdrop).toBeUndefined()
    // nor is one that something else loaded drawn there, or the platforms that go with it
    expect(filesOf(drawn({ stage: level.stage, backdrop: loaded }))).toEqual(['art/plat.webp'])
  })

  test('when any of its images fails, and the ones that came are given back', async () => {
    const field = { ...backdrop, picture: 'BG_Anim.jpg', art: [piece('Lit.png'), piece('Glow.png')] }

    for (const lost of ['sheets/backdrop.webp', 'sheets/animated.webp', 'art/lit.webp', 'art/glow.webp']) {
      made = []
      gone = new Set([lost])

      await expect(animated({ field })).rejects.toThrow()
      expect(made.filter(({ isClosed }) => !isClosed).map(({ source }) => source)).toEqual(STILL)
    }
  })

  test('when the viewer has left the match meanwhile', async () => {
    const left = new AbortController()
    const animating = animated({ options: { signal: left.signal } })

    left.abort()

    await expect(animating).rejects.toThrow()
    expect(made.filter(({ source }) => source === 'sheets/backdrop.webp').every(({ isClosed }) => isClosed)).toBe(true)
  })

  test('by a map file with none in its place', async () => {
    expect(filesOf(drawn(await animated({ field: null })))).toEqual(STILL)
  })

  const broken: Array<[string, unknown]> = [
    ['one that is no object', 'smoke'],
    ['a sheet the file has no path for', { ...backdrop, sheets: ['Backdrop.9'] }],
    [
      'a piece of a sheet that is not there',
      { ...backdrop, pieces: [[1, ...backdrop.pieces[0].slice(1)], backdrop.pieces[1]] },
    ],
    ['a piece short of a number', { ...backdrop, pieces: [[0, 1, 2], backdrop.pieces[1]] }],
    [
      'a draw of a piece that is not there',
      { ...backdrop, animations: [{ frameCount: 1, frames: [[0, [7]]] }, backdrop.animations[1]] },
    ],
    ...[-0.1, 1.5].map((opacity): [string, unknown] => [
      `an opacity of ${opacity}`,
      {
        ...backdrop,
        animations: [{ frameCount: 1, frames: [[0, [0, 1, 0, 0, 1, 0, 0, opacity]]] }, backdrop.animations[1]],
      },
    ]),
    [
      'an animation without a first frame',
      { ...backdrop, animations: [{ frameCount: 2, frames: [[1, [0]]] }, backdrop.animations[1]] },
    ],
    [
      'frames out of order',
      { ...backdrop, animations: [{ frameCount: 9, frames: [[0], [5], [2]] }, backdrop.animations[1]] },
    ],
    [
      'a frame past the end',
      { ...backdrop, animations: [{ frameCount: 2, frames: [[0], [2]] }, backdrop.animations[1]] },
    ],
    [
      'an animation without frames',
      { ...backdrop, animations: [{ frameCount: 0, frames: [[0, [0]]] }, backdrop.animations[1]] },
    ],
    [
      'an element of an animation that is not there',
      { ...backdrop, elements: [{ animation: 5, matrix: [1, 0, 0, 1, 0, 0] }] },
    ],
    ['platform art that is no list', { ...backdrop, art: 'Lit.png' }],
    ['a broken piece of platform art', { ...backdrop, art: [piece('Lit.png'), { file: 'Lit.png', x: 0 }] }],
    ['platform art outside the store', { ...backdrop, art: [piece('Lit.png'), piece('Outside.png')] }],
    ['a platform whose movement is not there', { ...backdrop, art: [{ ...piece('Lit.png'), movement: 7 }] }],
    ['an element without a place', { ...backdrop, elements: [{ animation: 0 }] }],
    ...[-1, 1.5, '1'].map((plays): [string, unknown] => [
      `an element that plays ${JSON.stringify(plays)} rounds`,
      { ...backdrop, elements: [{ ...backdrop.elements[0], plays }] },
    ]),
    ['an element that starts past its end', { ...backdrop, elements: [{ ...backdrop.elements[0], startFrame: 100 }] }],
  ]

  test.each(broken)('by a map file with %s, which is told', async (_, field) => {
    await expect(animated({ field })).rejects.toThrow()
    expect(made.map(({ source }) => source)).toEqual(STILL)
  })
})
