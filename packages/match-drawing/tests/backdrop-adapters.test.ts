// the animated background as a page gets it: through the art of a match, and through what stands in before that art
import { afterAll, beforeAll, beforeEach, describe, expect, jest, test } from 'bun:test'
import type { StageDrawing, ViewerArt } from '../src/art-adapter'
import { brawltomeArt, brawltomeArtOver } from '../src/brawltome-art/brawltome-art'
import type { StandInArt } from '../src/stand-in-art/stand-in-art'
import { standInArt } from '../src/stand-in-art/stand-in-art'
import type { Drawn } from './support/fake-canvas'
import { fakeContext, imagesOf } from './support/fake-canvas'
import { viewerTimeline } from './support/fixture'

const store = 'https://art.example/store/'
const manifestUrl = `${store}matches/m/manifest.json`

// the store's files are named after their own hash
const files = {
  still: 'sheets/aaa111.webp',
  backdrop: 'sheets/bbb222.webp',
  platform: 'art/ccc333.webp',
  slow: 'art/fff666.webp',
}

const background = { asset: files.still, width: 1920, height: 1080 }

const manifest = {
  format: 3,
  replay: 'match.replay',
  patch: '9.99',
  map: { id: 1, name: 'Test', layout: 'maps/abc123.json' },
  background,
  animations: [],
  objectAnimations: [],
  start: { from: 0, to: 60 },
  sheetOrder: [],
  players: {},
  bytes: {},
}

const mapFile = {
  format: 3,
  background,
  layout: { art: [{ file: 'Plat.png', x: 0, y: 0, width: 10, height: 10, rotation: 0 }] },
  artAssets: { 'Plat.png': files.platform, 'Backdrop.0': files.backdrop },
  backdrop: {
    sheets: ['Backdrop.0'],
    pieces: [[0, 0, 0, 10, 10, 0, 0, 10, 10]],
    animations: [{ frameCount: 1, frames: [[0, [0]]] }],
    elements: [{ animation: 0, matrix: [1, 0, 0, 1, 0, 0] }],
  },
}

let isBackdropGone: boolean
let backdropArrives: Promise<void>
// the signal of each request for the backdrop, in order
let backdropSignals: Array<AbortSignal | undefined>
let slowArrives: Promise<void>
// what the store has as the map file of the art, and as the one the page names for the stand-in
let artMap: unknown
let pageMap: unknown

async function storeFetch(url: string, init?: { signal?: AbortSignal }): Promise<Response> {
  const path = url.slice(store.length)

  if (url === manifestUrl) {
    return Response.json(manifest)
  }

  if (path === 'maps/abc123.json') {
    return Response.json(artMap)
  }

  if (path === 'maps/def456.json') {
    return Response.json(pageMap)
  }

  if (path === files.slow) {
    await slowArrives
  }

  if (path === files.backdrop) {
    backdropSignals.push(init?.signal)
    await backdropArrives
    init?.signal?.throwIfAborted()

    return new Response(path, { status: isBackdropGone ? 404 : 200 })
  }

  return new Response(path)
}

type Bitmap = { source: string; isClosed: boolean; close: () => void }

let errors: Error[]
let bitmaps: Bitmap[]
const browser = { createImageBitmap: globalThis.createImageBitmap, requestFrame: globalThis.requestAnimationFrame }

beforeAll(() => {
  globalThis.createImageBitmap = (async (blob: Blob) => {
    const bitmap = { source: await blob.text(), isClosed: false, close: () => void (bitmap.isClosed = true) }

    bitmaps.push(bitmap)

    return bitmap
  }) as never

  globalThis.requestAnimationFrame = ((run: FrameRequestCallback) => setTimeout(run, 0, 0)) as never
})

afterAll(() => {
  globalThis.createImageBitmap = browser.createImageBitmap
  globalThis.requestAnimationFrame = browser.requestFrame
})

beforeEach(() => {
  isBackdropGone = false
  backdropArrives = Promise.resolve()
  backdropSignals = []
  slowArrives = never
  artMap = mapFile
  pageMap = mapFile
  errors = []
  bitmaps = []
})

const settled = () => Bun.sleep(5)
const never = new Promise<void>(() => {})
const anySignal = () => new AbortController().signal

function levelDrawn(art: ViewerArt, step = 0): Drawn[] {
  const ctx = fakeContext({ width: 1920, height: 1080 } as HTMLCanvasElement)
  const frame = { width: 1920, height: 1080, levelToCanvas: [1, 0, 0, 1, 0, 0], scale: 1, step } as StageDrawing

  art.drawBackground?.(ctx, frame)
  art.drawStage?.(ctx, frame)

  return imagesOf(ctx)
}

const levelOf = (art: ViewerArt, step?: number) =>
  levelDrawn(art, step).map(({ image }) => (image as { source: string }).source)

// the files the level is drawn from, once all that was asked for has come or failed
async function filesOfLevel(art: ViewerArt, timeline = viewerTimeline()): Promise<string[]> {
  await art.preload?.(timeline, anySignal())
  await settled()

  return levelOf(art)
}

const options = { manifestUrl, baseUrl: store, fetch: storeFetch, onError: (error: Error) => void errors.push(error) }

const artOfMatch = () => brawltomeArt(options)
const artAfter = (standIn: StandInArt) => brawltomeArtOver({ art: standIn }, options)
const artBefore = () => standInArt({ players: [], map: { url: 'maps/def456.json', baseUrl: store }, fetch: storeFetch })
const backdropsMade = () => bitmaps.filter(({ source }) => source === files.backdrop)

const animated = [files.still, files.backdrop, files.platform]
const still = [files.still, files.platform]
const lost = `load the animated background of ${manifestUrl}`
const broken = { ...mapFile, backdrop: { ...mapFile.backdrop, pieces: [[0, 1, 2]] } }

// a level that is lit in another way while it moves, in its picture and its platforms
const lit = {
  ...mapFile,
  artAssets: { ...mapFile.artAssets, 'Lit.png': 'art/ddd444.webp', 'Lit.jpg': 'sheets/eee555.webp' },
  backdrop: { ...mapFile.backdrop, picture: 'Lit.jpg', art: [{ ...mapFile.layout.art[0], file: 'Lit.png' }] },
}

describe('the animated background', () => {
  test('is drawn with the art of a match', async () => {
    expect(await filesOfLevel(artOfMatch())).toEqual(animated)
    expect(errors).toEqual([])
  })

  test('is drawn before the art of a match too', async () => {
    expect(await filesOfLevel(artBefore())).toEqual(animated)
  })

  test('is not drawn with five players, whichever draws the match', async () => {
    const two = viewerTimeline()
    const [slot] = two.positions.slots
    const five = { ...two, positions: { ...two.positions, slots: [1, 2, 3, 4, 5].map((n) => ({ ...slot, slot: n })) } }

    for (const art of [artOfMatch(), artBefore()]) {
      expect(await filesOfLevel(art, five)).toEqual(still)
    }
  })

  test('goes by the length of the steps the match has, whichever draws it', async () => {
    const slides = [0, 1, 2].map((frame) => [frame, [0, 1, 0, 0, 1, frame * 100, 0]])
    const animations = [{ frameCount: 100, frames: slides }]

    artMap = { ...mapFile, backdrop: { ...mapFile.backdrop, animations } }
    pageMap = artMap

    // the second step of 40 ms is at the second frame. one of 16 ms would still be at the first
    for (const art of [artOfMatch(), artBefore()]) {
      await filesOfLevel(art, { ...viewerTimeline(), stepMs: 40 })

      const [first, second] = [0, 1].map((step) => levelDrawn(art, step)[1].transform)

      expect(second[4] - first[4]).toBeCloseTo(100 * first[0])
    }
  })

  test('asks for another frame once it is there, for a match that is paused', async () => {
    for (const art of [artOfMatch(), artBefore()]) {
      const arrival = Promise.withResolvers<void>()
      let redraws = 0

      backdropArrives = arrival.promise
      art.subscribe?.(() => redraws++)

      expect(await filesOfLevel(art)).toEqual(still)

      redraws = 0
      arrival.resolve()
      await settled()

      expect(redraws).toBe(1)
    }
  })

  test('keeps a picture of a moment from being whole until it is there or has failed', async () => {
    for (const isGone of [false, true]) {
      const arts: ViewerArt[] = [artOfMatch(), artBefore()]

      for (const art of arts) {
        const arrival = Promise.withResolvers<void>()

        isBackdropGone = isGone
        backdropArrives = arrival.promise
        await filesOfLevel(art)

        expect(art.arePicturesComing?.()).toBe(true)

        arrival.resolve()
        await settled()

        expect(art.arePicturesComing?.()).toBe(false)
      }
    }
  })

  test('that fails is told to the page, and leaves the still level', async () => {
    isBackdropGone = true

    expect(await filesOfLevel(artOfMatch())).toEqual(still)
    expect(errors.map((error) => error.message)).toEqual([lost])
  })

  test('that is broken is told to the page too', async () => {
    artMap = broken

    expect(await filesOfLevel(artOfMatch())).toEqual(still)
    expect(errors.map((error) => error.message)).toEqual([lost])
  })

  test('gives back the picture and the platforms that came with it', async () => {
    artMap = lit
    pageMap = lit

    for (const art of [artOfMatch(), artBefore()]) {
      const match = new AbortController()

      await art.preload?.(viewerTimeline(), match.signal)
      await settled()

      expect(levelOf(art)).toEqual(['sheets/eee555.webp', files.backdrop, 'art/ddd444.webp'])

      match.abort()

      expect(bitmaps.every(({ isClosed }) => isClosed)).toBe(true)
    }
  })

  test('says nothing of a match the viewer has left, and gives its images back', async () => {
    for (const art of [artOfMatch(), artBefore()]) {
      const arrival = Promise.withResolvers<void>()
      const left = new AbortController()

      backdropArrives = arrival.promise
      await art.preload?.(viewerTimeline(), left.signal)
      left.abort()
      arrival.resolve()
      await settled()

      expect(errors).toEqual([])
      expect(bitmaps.every(({ isClosed }) => isClosed)).toBe(true)
      expect(levelOf(art)).toEqual([])
    }
  })
})

// a match that already plays with a stand-in, whose level moves by the time the art is there
describe('the animated background as the art takes over', () => {
  test('is never waited for', async () => {
    const standIn = artBefore()
    const art = artAfter(standIn)

    backdropArrives = never
    await standIn.preload?.(viewerTimeline(), anySignal())
    await art.preload?.(viewerTimeline(), anySignal())

    expect(levelOf(art)).toEqual(still)
    expect(art.arePicturesComing?.()).toBe(true)
  })

  test('is the one the stand-in has, from the first frame on', async () => {
    const standIn = artBefore()
    const art = artAfter(standIn)

    await filesOfLevel(standIn)
    await art.preload?.(viewerTimeline(), anySignal())

    expect(levelOf(art)).toEqual(animated)
    expect(levelDrawn(art)[1]?.image).toBe(levelDrawn(standIn)[1]?.image)

    await settled()

    expect(backdropsMade()).toHaveLength(1)
  })

  test('comes to both at once when it is late, and asks for another frame', async () => {
    const arrival = Promise.withResolvers<void>()
    const standIn = artBefore()
    const art = artAfter(standIn)
    let redraws = 0

    backdropArrives = arrival.promise
    art.subscribe?.(() => redraws++)

    expect(await filesOfLevel(standIn)).toEqual(still)
    expect(await filesOfLevel(art)).toEqual(still)

    redraws = 0
    arrival.resolve()
    await settled()

    expect([levelOf(standIn), levelOf(art)]).toEqual([animated, animated])
    expect(redraws).toBe(1)
    expect(backdropsMade()).toHaveLength(1)
  })

  test('goes on for a match drawn before map files had one', async () => {
    const { backdrop: _, ...before } = mapFile
    const standIn = artBefore()
    const art = artAfter(standIn)

    artMap = before
    await filesOfLevel(standIn)

    expect(await filesOfLevel(art)).toEqual(animated)
  })

  test('is loaded by the art when the stand-in has none', async () => {
    const standIn = artBefore()
    const art = artAfter(standIn)

    pageMap = broken

    expect(await filesOfLevel(standIn)).toEqual(still)
    expect(await filesOfLevel(art)).toEqual(animated)
    expect(errors).toEqual([])
  })

  // the stand-in's level has a platform whose image doesn't come, and by now it has been waited for long enough
  async function heldUp(standIn: StandInArt, art: ViewerArt): Promise<void> {
    pageMap = { ...mapFile, artAssets: { ...mapFile.artAssets, 'Plat.png': files.slow } }
    jest.useFakeTimers()

    const loading = [standIn, art].map((each) => each.preload?.(viewerTimeline(), anySignal()))

    for (let turn = 0; turn < 50; turn++) {
      await Promise.resolve()
    }

    jest.advanceTimersByTime(2500)
    jest.useRealTimers()
    await Promise.all(loading)
    await settled()
  }

  test('is loaded by the art when a picture of the stand-in never comes', async () => {
    const standIn = artBefore()
    const art = artAfter(standIn)

    await heldUp(standIn, art)

    expect(levelOf(art)).toEqual(animated)
    expect(art.arePicturesComing?.()).toBe(false)
  })

  test('is no longer loaded by the art once the stand-in has it after all', async () => {
    const arrival = Promise.withResolvers<void>()
    const standIn = artBefore()
    const art = artAfter(standIn)

    slowArrives = arrival.promise
    backdropArrives = never
    await heldUp(standIn, art)

    expect(levelOf(art)).toEqual(still)

    backdropArrives = Promise.resolve()
    arrival.resolve()
    await settled()

    expect(levelOf(art)).toEqual(animated)
    expect(backdropSignals.map((signal) => signal?.aborted)).toEqual([true, false])
    expect(errors).toEqual([])
  })

  test('that fails for both is told once', async () => {
    const standIn = artBefore()
    const art = artAfter(standIn)

    isBackdropGone = true

    expect(await filesOfLevel(standIn)).toEqual(still)
    expect(await filesOfLevel(art)).toEqual(still)
    expect(errors.map((error) => error.message)).toEqual([lost])
  })

  test('stays when the art is loaded again, and goes when the match is left', async () => {
    const standIn = artBefore()
    const art = artAfter(standIn)
    const match = new AbortController()
    const firstTry = new AbortController()

    await standIn.preload?.(viewerTimeline(), match.signal)
    await settled()
    await art.preload?.(viewerTimeline(), firstTry.signal)
    firstTry.abort()

    expect(levelOf(standIn)).toEqual(animated)
    expect(backdropsMade().map(({ isClosed }) => isClosed)).toEqual([false])

    await art.preload?.(viewerTimeline(), match.signal)

    expect(levelOf(art)).toEqual(animated)

    match.abort()

    expect(bitmaps.every(({ isClosed }) => isClosed)).toBe(true)
    expect([levelOf(standIn), levelOf(art)]).toEqual([[], []])
  })

  test('is not kept when the match is left while both wait for it', async () => {
    const arrival = Promise.withResolvers<void>()
    const standIn = artBefore()
    const art = artAfter(standIn)
    const match = new AbortController()

    backdropArrives = arrival.promise
    await standIn.preload?.(viewerTimeline(), match.signal)
    await art.preload?.(viewerTimeline(), match.signal)
    match.abort()
    arrival.resolve()
    await settled()

    expect(errors).toEqual([])
    expect(bitmaps.every(({ isClosed }) => isClosed)).toBe(true)
  })
})
