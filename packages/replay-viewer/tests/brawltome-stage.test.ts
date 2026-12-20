// the level the match is played on, loaded and drawn through a real replay-player Replay: these tests mock nothing,
// so the store paths and the map's art lookup are the ones a partner's page runs
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { backgroundToCanvas } from '@brawltome/replay-core'
import { loadReplay } from '@brawltome/replay-player'
import type { StageDrawing } from '../src/art-adapter'
import type { StageSource } from '../src/brawltome-art/stage-art'
import { drawStageArt, isStageDrawn, loadStageArt, noStageArt } from '../src/brawltome-art/stage-art'
import type { Drawn } from './fake-canvas'
import { cornerOf, fakeContext, imagesOf } from './fake-canvas'

const store = 'https://art.example/store/'
const manifestUrl = 'https://art.example/store/matches/m/manifest.json'

// a format 3 manifest with no players and no objects: loadReplay then fetches nothing but the manifest itself
const manifest = {
  format: 3,
  replay: 'match.replay',
  patch: '9.99',
  map: { id: 1, name: 'Test', layout: 'maps/abc123.json' },
  background: { asset: 'sheets/bbb111.webp', width: 1920, height: 1080 },
  animations: [],
  objectAnimations: [],
  start: { from: 0, to: 60 },
  sheetOrder: [],
  players: {},
  bytes: {},
}

// Gone.png has an image the store answers 404 for, and Outside.png one that leaves the store altogether
const artAssets = { 'Plat.png': 'art/aaa111.webp', 'Gone.png': 'art/ccc333.webp', 'Outside.png': '../secret.webp' }

type MapPiece = { file: string; x: number; y: number; width: number; height: number; rotation: number }

const piece = (over: Partial<MapPiece> = {}): MapPiece => ({
  file: 'Plat.png',
  x: 100,
  y: 50,
  width: 200,
  height: 40,
  rotation: 0,
  ...over,
})

let mapPieces: MapPiece[]

// the art store as these tests serve it: json as itself, an image as its own path, so a drawn image says which file
// it came from
function storeFetch(url: string): Promise<Response> {
  const path = url.startsWith(store) ? url.slice(store.length) : url

  if (url === manifestUrl) {
    return Promise.resolve(Response.json(manifest))
  }

  if (path === 'maps/abc123.json') {
    return Promise.resolve(Response.json({ format: 3, layout: { art: mapPieces }, artAssets }))
  }

  if (path === 'art/ccc333.webp') {
    return Promise.resolve(new Response('', { status: 404 }))
  }

  return Promise.resolve(new Response(path, { status: 200 }))
}

const sourceOf = (image: unknown) => (image as { source: string }).source

const fileOf = (drawn: Drawn) => sourceOf(drawn.image)

let source: StageSource
let madeBitmaps: typeof globalThis.createImageBitmap

beforeAll(() => {
  madeBitmaps = globalThis.createImageBitmap
  // the bitmap a test reads back: the bytes the store answered with, which are the file's own path
  globalThis.createImageBitmap = (async (blob: Blob) => ({ source: await blob.text() })) as never
})

afterAll(() => {
  globalThis.createImageBitmap = madeBitmaps
})

beforeEach(async () => {
  mapPieces = [piece(), piece({ file: 'Gone.png' }), piece({ file: 'Outside.png' })]

  const replay = await loadReplay(manifestUrl, { baseUrl: store, fetch: storeFetch })

  source = { assetUrl: replay.assetUrl, mapPath: replay.manifest.map.layout, background: replay.manifest.background }
})

const loadStage = () => loadStageArt(source, storeFetch, new AbortController().signal)

const frame = { width: 1920, height: 1080, levelToCanvas: [1, 0, 0, 1, 0, 0] } as StageDrawing

// the stage drawn on a fresh canvas: the background first, then one entry per piece that has its art
async function drawnStage(): Promise<Drawn[]> {
  const ctx = fakeContext({ width: 1920, height: 1080 } as HTMLCanvasElement)

  drawStageArt(ctx, await loadStage(), frame)

  return imagesOf(ctx)
}

describe('loading the level', () => {
  test('reads the map file and keeps only the pieces whose image arrived', async () => {
    const stage = await loadStage()

    expect(stage.pieces.map((part) => sourceOf(part.image))).toEqual(['art/aaa111.webp'])
    expect(isStageDrawn(stage)).toBe(true)
  })

  test('keeps the pieces when only the background fails', async () => {
    const noBackground = (url: string) =>
      url.endsWith('sheets/bbb111.webp') ? Promise.resolve(new Response('', { status: 404 })) : storeFetch(url)

    const stage = await loadStageArt(source, noBackground, new AbortController().signal)

    expect(stage.background).toBeUndefined()
    expect(stage.pieces.map((part) => sourceOf(part.image))).toEqual(['art/aaa111.webp'])
  })

  test('leaves out a piece whose art would be fetched from outside the store', async () => {
    const asked: string[] = []

    const watched = (url: string) => {
      asked.push(url)

      return storeFetch(url)
    }

    await loadStageArt(source, watched, new AbortController().signal)

    expect(asked.some((url) => url.includes('secret'))).toBe(false)
  })

  test('gives up on a map file the store has no answer for', async () => {
    const missing = { ...source, mapPath: 'maps/fff999.json' }
    const gone = () => Promise.resolve(new Response('', { status: 404 }))

    await expect(loadStageArt(missing, gone, new AbortController().signal)).rejects.toThrow('HTTP 404')
  })

  // a piece's image is allowed to fail on its own, so an abort while the last one loads is swallowed with it: a
  // level without a background has nothing else left to carry the abort out
  test('stops once the signal is aborted, however its images ended', async () => {
    const controller = new AbortController()
    const bare = { ...source, background: undefined }

    const abortingFetch = (url: string) => {
      if (url.endsWith('.webp')) {
        controller.abort()
      }

      return storeFetch(url)
    }

    await expect(loadStageArt(bare, abortingFetch, controller.signal)).rejects.toThrow()
  })

  test('has nothing to draw before the level is loaded', () => {
    expect(isStageDrawn(noStageArt)).toBe(false)
  })
})

describe('drawing a piece', () => {
  test('puts its top left where the map says, at the size the map gives it', async () => {
    const [, platform] = await drawnStage()

    expect(fileOf(platform)).toBe('art/aaa111.webp')
    expect(cornerOf(platform, 0, 0)).toEqual([100, 50])
    expect(cornerOf(platform, 1, 1)).toEqual([300, 90])
  })

  test('turns it about that same corner', async () => {
    mapPieces = [piece({ rotation: 90 })]

    const [, platform] = await drawnStage()
    const far = cornerOf(platform, 1, 0).map(Math.round)

    expect(cornerOf(platform, 0, 0).map(Math.round)).toEqual([100, 50])
    expect(far).toEqual([100, 250])
  })

  test('mirrors it for a negative width, which a negative drawing size would not', async () => {
    mapPieces = [piece({ width: -200 })]

    const [, platform] = await drawnStage()

    expect(platform.box).toEqual([0, 0, 200, 40])
    expect(cornerOf(platform, 0, 0)).toEqual([100, 50])
    expect(cornerOf(platform, 1, 1)).toEqual([-100, 90])
  })

  test('mirrors it upwards for a negative height', async () => {
    mapPieces = [piece({ height: -40 })]

    const [, platform] = await drawnStage()

    expect(platform.box).toEqual([0, 0, 200, 40])
    expect(cornerOf(platform, 1, 1)).toEqual([300, 10])
  })
})

describe('the background', () => {
  test('is drawn at the size the manifest gives it, not the image’s own', async () => {
    const [background] = await drawnStage()

    expect(fileOf(background)).toBe('sheets/bbb111.webp')
    expect(background.box).toEqual([0, 0, 1920, 1080])
  })

  test('sits in the canvas’s own pixels, covering it from the top left', async () => {
    const [background] = await drawnStage()
    const [right, bottom] = cornerOf(background, 1, 1)

    expect(background.transform).toEqual(backgroundToCanvas(manifest.background, 1920, 1080))
    expect(cornerOf(background, 0, 0)).toEqual([-1, -1])
    expect(right).toBeGreaterThanOrEqual(1920)
    expect(bottom).toBeGreaterThanOrEqual(1080)
  })
})
