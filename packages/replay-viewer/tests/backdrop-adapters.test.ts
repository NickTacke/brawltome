// the animated background as a page gets it: through the art of a match, and through what stands in before that art
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { StageDrawing, ViewerArt } from '../src/art-adapter'
import { brawltomeArt, brawltomeArtOver } from '../src/brawltome-art/brawltome-art'
import { standInArt } from '../src/stand-in-art/stand-in-art'
import { fakeContext, imagesOf } from './fake-canvas'
import { viewerTimeline } from './fixture'

const store = 'https://art.example/store/'
const manifestUrl = `${store}matches/m/manifest.json`
// the store's files are named after their own hash
const files = { still: 'sheets/aaa111.webp', backdrop: 'sheets/bbb222.webp', platform: 'art/ccc333.webp' }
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
let artMap: unknown
let backdropArrives: Promise<void>

async function storeFetch(url: string): Promise<Response> {
  const path = url.slice(store.length)

  if (url === manifestUrl) {
    return Response.json(manifest)
  }

  if (path === 'maps/abc123.json') {
    return Response.json(artMap)
  }

  if (path === files.backdrop) {
    await backdropArrives

    return new Response(path, { status: isBackdropGone ? 404 : 200 })
  }

  return new Response(path)
}

let errors: Error[]
const browser = { createImageBitmap: globalThis.createImageBitmap, requestFrame: globalThis.requestAnimationFrame }

beforeAll(() => {
  globalThis.createImageBitmap = (async (blob: Blob) => ({ source: await blob.text(), close: () => {} })) as never
  globalThis.requestAnimationFrame = ((run: FrameRequestCallback) => setTimeout(run, 0, 0)) as never
})

afterAll(() => {
  globalThis.createImageBitmap = browser.createImageBitmap
  globalThis.requestAnimationFrame = browser.requestFrame
})

beforeEach(() => {
  isBackdropGone = false
  artMap = mapFile
  backdropArrives = Promise.resolve()
  errors = []
})

const settled = () => Bun.sleep(5)

// the files the level is drawn from, once all that was asked for has come or failed
async function filesOfLevel(art: ViewerArt): Promise<string[]> {
  const ctx = fakeContext({ width: 1920, height: 1080 } as HTMLCanvasElement)
  const frame = { width: 1920, height: 1080, levelToCanvas: [1, 0, 0, 1, 0, 0], scale: 1, step: 0 } as StageDrawing

  await art.preload?.(viewerTimeline(), new AbortController().signal)
  await settled()
  art.drawStage?.(ctx, frame)

  return imagesOf(ctx).map(({ image }) => (image as { source: string }).source)
}

const artOfMatch = () =>
  brawltomeArt({ manifestUrl, baseUrl: store, fetch: storeFetch, onError: (error) => errors.push(error) })

const artBefore = () => standInArt({ players: [], map: { url: 'maps/abc123.json', baseUrl: store }, fetch: storeFetch })

const animated = [files.still, files.backdrop, files.platform]
const still = [files.still, files.platform]

describe('the animated background', () => {
  test('is drawn with the art of a match', async () => {
    expect(await filesOfLevel(artOfMatch())).toEqual(animated)
    expect(errors).toEqual([])
  })

  test('is drawn before the art of a match too, from the same map file', async () => {
    expect(await filesOfLevel(artBefore())).toEqual(animated)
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

  test('is there before the art takes over from the stand-in, which animates the level already', async () => {
    const arrival = Promise.withResolvers<void>()
    const art = brawltomeArtOver({ art: artBefore() }, { manifestUrl, baseUrl: store, fetch: storeFetch })
    let isReady = false

    backdropArrives = arrival.promise

    const files = filesOfLevel(art).then((drawn) => {
      isReady = true

      return drawn
    })

    await settled()
    await settled()

    expect(isReady).toBe(false)

    arrival.resolve()

    expect(await files).toEqual(animated)
  })

  test('that fails is told to the page, and leaves the still level', async () => {
    isBackdropGone = true

    expect(await filesOfLevel(artOfMatch())).toEqual(still)
    expect(errors.map((error) => error.message)).toEqual([`load the animated background of ${manifestUrl}`])
  })

  test('that is broken is told to the page too', async () => {
    artMap = { ...mapFile, backdrop: { ...mapFile.backdrop, pieces: [[0, 1, 2]] } }

    expect(await filesOfLevel(artOfMatch())).toEqual(still)
    expect(errors.map((error) => error.message)).toEqual([`load the animated background of ${manifestUrl}`])
  })

  test('that fails before the art of a match leaves the still level', async () => {
    isBackdropGone = true

    expect(await filesOfLevel(artBefore())).toEqual(still)
  })
})
