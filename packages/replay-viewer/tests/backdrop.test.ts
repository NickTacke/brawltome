// the art a level animates over its background, through the stage it's put into: these tests mock nothing but the
// browser's images and the setting for less motion
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { backgroundToCanvas } from '@brawltome/replay-core'
import type { StageDrawing } from '../src/art-adapter'
import type { AnimateOptions } from '../src/brawltome-art/animate-stage'
import { animateStage } from '../src/brawltome-art/animate-stage'
import type { StageArt } from '../src/brawltome-art/stage-art'
import { drawStageArt, loadStageArt, releaseStageArt } from '../src/brawltome-art/stage-art'
import type { Drawn } from './fake-canvas'
import { cornerOf, fakeContext, imagesOf } from './fake-canvas'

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

type Setup = { field?: unknown; options?: Partial<AnimateOptions> }

function assetUrl(path: string): string {
  if (path.startsWith('..')) {
    throw new Error(`${path} is outside the art store`)
  }

  return path
}

async function stillStage(field: unknown): Promise<StageArt> {
  const source = { assetUrl, mapPath: 'maps/m.json', background: undefined, stepMs: 16 }

  return loadStageArt(source, storeWith(field), new AbortController().signal)
}

async function animatedStage({ field = backdrop, options = {} }: Setup = {}): Promise<StageArt> {
  const stage = await stillStage(field)
  const signal = new AbortController().signal

  await animateStage(stage, { playerCount: 2, stepMs: 16, get: storeWith(field), signal, ...options })

  return stage
}

function drawn(stage: StageArt, step = 0, size = { width: 1920, height: 1080 }): Drawn[] {
  const ctx = fakeContext(size as HTMLCanvasElement)

  drawStageArt(ctx, stage, { ...size, levelToCanvas: [1, 0, 0, 1, 0, 0], step } as StageDrawing)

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
    const images = drawn(await animatedStage())

    expect(filesOf(images)).toEqual(ANIMATED)
    expect(images[1].box).toEqual([10, 20, 30, 40, -5, -6, 15, 20])
    expect(images[2].box).toEqual([50, 60, 70, 80, 0, 0, 70, 80])
  })

  test('goes where its element and its frame put it, in the units of the picture', async () => {
    const stage = await animatedStage()

    const small = { width: 960, height: 540 }

    expect(cornerOf(drawn(stage, 0)[1], 0, 0)).toEqual(onCanvas(90, 188))
    // the second frame moves it 2 units, which the element doubles
    expect(cornerOf(drawn(stage, 2)[1], 0, 0)).toEqual(onCanvas(94, 188))
    expect(cornerOf(drawn(stage, 0, small)[1], 0, 0)).toEqual(onCanvas(90, 188, small))
  })

  test('shows at a frame that is not listed what the one before it does', async () => {
    const frames = [0, 3, 4, 10].map((from) => [from, [0, 1, 0, 0, 1, from, 0]])
    const animations = [{ frameCount: 12, frames }, backdrop.animations[1]]
    const stage = await animatedStage({ field: { ...backdrop, animations } })
    const leftAt = (step: number) => cornerOf(drawn(stage, step)[1], 0, 0)[0].toFixed(6)

    // steps of the frames 0, 2, 3, 4, 9, 10 and 11. each listed frame puts the piece its own number right, doubled
    expect([0, 5, 7, 10, 23, 26, 28].map(leftAt)).toEqual(
      [0, 0, 3, 4, 4, 10, 10].map((shown) => onCanvas(90 + 2 * shown, 188)[0].toFixed(6)),
    )
  })

  test('takes a frame count of any size, as only the listed frames are kept', async () => {
    const animations = [{ ...backdrop.animations[0], frameCount: 2 ** 40 }, backdrop.animations[1]]
    const stage = await animatedStage({ field: { ...backdrop, animations } })

    expect(cornerOf(drawn(stage, 100_000)[1], 0, 0)).toEqual(onCanvas(94, 188))
  })

  test('shows the frame of the step alone, so a step looks the same after a jump back', async () => {
    const stage = await animatedStage()
    const before = drawn(stage, 2)

    drawn(stage, 5000)

    expect(drawn(stage, 2)).toEqual(before)
  })

  test('counts in ticks of the game when a step is longer than one', async () => {
    const stage = await animatedStage({ options: { stepMs: 32 } })

    expect(cornerOf(drawn(stage, 1)[1], 0, 0)).toEqual(onCanvas(94, 188))
  })

  test('stands as the match starts it when the page drawing the stage gives no step', async () => {
    const stage = await animatedStage()

    expect(drawn(stage, undefined as never)).toEqual(drawn(stage, 0))
  })

  test('takes the opacity of its frame', async () => {
    const alphas: unknown[] = []
    const ctx = fakeContext({ width: 1920, height: 1080 } as HTMLCanvasElement)
    const draw = ctx.drawImage.bind(ctx)

    ctx.globalAlpha = 1

    ctx.drawImage = ((...call: Parameters<typeof draw>) => {
      alphas.push(ctx.globalAlpha)

      draw(...call)
    }) as never

    const stage = await animatedStage()

    drawStageArt(ctx, { ...stage, pieces: [] }, {
      width: 1920,
      height: 1080,
      levelToCanvas: [1, 0, 0, 1, 0, 0],
      step: 0,
    } as never)

    expect(alphas).toEqual([1, 0.25, 1])
  })

  test('brings the picture and the platform art that go with it, and gives the still ones back', async () => {
    const field = { ...backdrop, picture: 'BG_Anim.jpg', art: [piece('Lit.png')] }
    const stage = await animatedStage({ field })

    expect(filesOf(drawn(stage))).toEqual(['sheets/animated.webp', ...ANIMATED.slice(1, 3), 'art/lit.webp'])
    expect(made.filter(({ isClosed }) => isClosed).map(({ source }) => source)).toEqual(STILL)
  })

  test('moves the platforms that go with it as the level moves its own', async () => {
    const stage = await animatedStage({ field: { ...backdrop, art: [{ ...piece('Lit.png'), movement: 0 }] } })

    // 50 steps are 800 ms, half the way there
    expect(cornerOf(drawn(stage, 50)[3], 0, 0)).toEqual([50, 0])
  })

  test('moves them by its own movements where it brings those', async () => {
    const art = [{ ...piece('Lit.png'), movement: 1 }]
    const stage = await animatedStage({ field: { ...backdrop, art, movements: [sliding(100), sliding(300)] } })

    expect(cornerOf(drawn(stage, 50)[3], 0, 0)).toEqual([150, 0])
  })

  test('takes the platforms away on a level that has none with it', async () => {
    expect(filesOf(drawn(await animatedStage({ field: { ...backdrop, art: [] } })))).toEqual(ANIMATED.slice(0, 3))
  })

  test('does without a platform whose image the export left out', async () => {
    const stage = await animatedStage({ field: { ...backdrop, art: [piece('Lost.png'), piece('Lit.png')] } })

    expect(filesOf(drawn(stage))).toEqual([...ANIMATED.slice(0, 3), 'art/lit.webp'])
  })

  test('is given back with the level', async () => {
    releaseStageArt(await animatedStage())

    expect(made.map(({ isClosed }) => isClosed)).toEqual([true, true, true])
  })
})

describe('the still picture is kept', () => {
  test('until the art is there', async () => {
    expect(filesOf(drawn(await stillStage(backdrop)))).toEqual(STILL)
  })

  test('with more than four players, as in the game, and nothing is loaded for it', async () => {
    expect(filesOf(drawn(await animatedStage({ options: { playerCount: 4 } })))).toEqual(ANIMATED)

    made = []

    expect(filesOf(drawn(await animatedStage({ options: { playerCount: 5 } })))).toEqual(STILL)
    expect(made).toHaveLength(2)
  })

  test('for whoever asked their system for less motion', async () => {
    globalThis.matchMedia = ((query: string) => ({ matches: query.includes('reduce') })) as never

    expect(filesOf(drawn(await animatedStage()))).toEqual(STILL)
  })

  test('when any of its images fails, and the ones that came are given back', async () => {
    const field = { ...backdrop, picture: 'BG_Anim.jpg', art: [piece('Lit.png')] }

    for (const lost of ['sheets/backdrop.webp', 'sheets/animated.webp', 'art/lit.webp']) {
      made = []
      gone = new Set([lost])

      const stage = await stillStage(field)
      const options = { playerCount: 2, stepMs: 16, get: storeWith(field), signal: new AbortController().signal }

      await expect(animateStage(stage, options)).rejects.toThrow()
      expect(filesOf(drawn(stage))).toEqual(STILL)
      expect(made.filter(({ isClosed }) => !isClosed).map(({ source }) => source)).toEqual(STILL)
    }
  })

  test('when the viewer has left the match meanwhile', async () => {
    const left = new AbortController()
    const stage = await stillStage(backdrop)

    const animating = animateStage(stage, { playerCount: 2, stepMs: 16, get: storeWith(backdrop), signal: left.signal })

    left.abort()

    await expect(animating).rejects.toThrow()
    expect(stage.backdrop).toBeUndefined()
    expect(made.filter(({ source }) => source === 'sheets/backdrop.webp').every(({ isClosed }) => isClosed)).toBe(true)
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
    ['an element that starts past its end', { ...backdrop, elements: [{ ...backdrop.elements[0], startFrame: 100 }] }],
  ]

  test.each(broken)('for a map file with %s, which is told', async (_, field) => {
    await expect(animatedStage({ field })).rejects.toThrow()
    expect(made.map(({ source }) => source)).toEqual(STILL)
  })

  test('for a map file with none in its place', async () => {
    expect(filesOf(drawn(await animatedStage({ field: null })))).toEqual(STILL)
  })
})
