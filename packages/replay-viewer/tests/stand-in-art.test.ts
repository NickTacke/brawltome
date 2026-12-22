// what plays a match before its art is drawn: the level from the map's own file or its picture, and each player as
// their portrait where the timeline has them
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { PlayerDrawing, StageDrawing } from '../src/art-adapter'
import { drawStageArt, isStageDrawn, loadStageArt } from '../src/brawltome-art/stage-art'
import { standInArt } from '../src/stand-in-art/stand-in-art'
import { loadStandInStage } from '../src/stand-in-art/stand-in-stage'
import { fakeContext, imagesOf, linesOf, rectsOf } from './fake-canvas'
import { viewerTimeline } from './fixture'

const store = 'https://art.example/store/'
const map = { url: 'maps/abc123.json', baseUrl: store }
const pictureUrl = 'https://art.example/pictures/level.webp'
const portraitUrl = 'https://site.example/legends/kor.webp'
const gone = () => Promise.resolve(new Response('', { status: 404 }))

const mapFile = {
  format: 3,
  layout: { art: [{ file: 'Plat.png', x: 100, y: 50, width: 200, height: 40, rotation: 0 }] },
  artAssets: { 'Plat.png': 'art/aaa111.webp' },
  background: { asset: 'sheets/bbb111.webp', width: 1920, height: 1080 },
}

// json as itself, an image as its own address, so a drawn image says which file it came from
function storeFetch(url: string): Promise<Response> {
  if (url === `${store}maps/abc123.json`) {
    return Promise.resolve(Response.json(mapFile))
  }

  return Promise.resolve(new Response(url, { status: 200 }))
}

const sourceOf = (image: unknown) => (image as { source: string }).source
const signal = () => new AbortController().signal
const canvas = () => fakeContext({ width: 1920, height: 1080 } as HTMLCanvasElement)

let madeBitmaps: typeof globalThis.createImageBitmap
// the pictures given back, by where they came from
const closed: string[] = []

beforeAll(() => {
  madeBitmaps = globalThis.createImageBitmap

  globalThis.createImageBitmap = (async (blob: Blob) => {
    const source = await blob.text()

    return { source, width: 256, height: 512, close: () => closed.push(source) }
  }) as never
})

afterAll(() => {
  globalThis.createImageBitmap = madeBitmaps
})

describe('the level before the art', () => {
  test('is drawn from the map file, background and platforms, as the art will draw it', async () => {
    const stage = await loadStandInStage({ map, pictureUrl, stepMs: 16 }, storeFetch, signal())

    expect(sourceOf(stage.background?.image)).toBe(`${store}sheets/bbb111.webp`)
    expect(stage.pieces.map((part) => sourceOf(part.image))).toEqual([`${store}art/aaa111.webp`])
  })

  test('falls back on the map picture when the map file does not load', async () => {
    const noMapFile = (url: string) => (url.endsWith('.json') ? gone() : storeFetch(url))
    const stage = await loadStandInStage({ map, pictureUrl, stepMs: 16 }, noMapFile, signal())

    expect(sourceOf(stage.background?.image)).toBe(pictureUrl)
    expect(stage.pieces).toEqual([])
  })

  test('finds the map file in the manifest of art that is stored, when the answer names none', async () => {
    const art = { manifestUrl: `${store}matches/m/manifest.json`, baseUrl: 'https://art.example/store' }

    const withManifest = (url: string) =>
      url === art.manifestUrl ? Promise.resolve(Response.json({ map: { layout: map.url } })) : storeFetch(url)

    const stage = await loadStandInStage({ map: null, art, pictureUrl: null, stepMs: 16 }, withManifest, signal())
    const unread = await loadStandInStage({ map: null, art, pictureUrl, stepMs: 16 }, gone, signal())

    expect(stage.pieces.map((part) => sourceOf(part.image))).toEqual([`${store}art/aaa111.webp`])
    expect(isStageDrawn(unread)).toBe(false)
  })

  test('is nothing, and no error, when no file loads or none is known', async () => {
    expect(isStageDrawn(await loadStandInStage({ map, pictureUrl, stepMs: 16 }, gone, signal()))).toBe(false)

    expect(
      isStageDrawn(await loadStandInStage({ map: null, pictureUrl: null, stepMs: 16 }, storeFetch, signal())),
    ).toBe(false)
  })

  test('reads no file outside the art store', async () => {
    const asked: string[] = []

    const outside = (url: string) => {
      asked.push(url)

      return url.endsWith('.json')
        ? Promise.resolve(
            Response.json({ ...mapFile, artAssets: { 'Plat.png': '../secret.webp' }, background: undefined }),
          )
        : storeFetch(url)
    }

    await loadStandInStage({ map, pictureUrl: null, stepMs: 16 }, outside, signal())

    expect(asked).toEqual([`${store}maps/abc123.json`])
  })
})

describe('a match played before its art', () => {
  const timeline = viewerTimeline()
  const ground = { fromX: 0, fromY: 800, toX: 1920, toY: 800, isSoft: false }
  const level = { cameraBounds: { x: 0, y: 0, width: 1920, height: 1080 }, platforms: [ground] }

  const stageFrame = { width: 1920, height: 1080, levelToCanvas: [1, 0, 0, 1, 0, 0], scale: 1, step: 0, stage: level }

  const player = (over: Partial<PlayerDrawing> = {}) =>
    ({ slot: 1, color: '#4c9aff', x: 400, y: 600, scale: 1, facingRight: true, ...over }) as PlayerDrawing

  test('shows the ground as lines over a level that has only its picture', async () => {
    const art = standInArt({ players: [], pictureUrl, fetch: storeFetch })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawStage?.(ctx, stageFrame as StageDrawing)

    expect(imagesOf(ctx).map((drawn) => sourceOf(drawn.image))).toEqual([pictureUrl])
    expect(linesOf(ctx)).toEqual([[1920, 800]])
  })

  test('leaves the lines out once the platforms are drawn', async () => {
    const art = standInArt({ players: [], map, fetch: storeFetch })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawStage?.(ctx, stageFrame as StageDrawing)

    expect(imagesOf(ctx)).toHaveLength(2)
    expect(linesOf(ctx)).toEqual([])
  })

  test('moves a platform as the art does, so it is in one place when the art takes over', async () => {
    const slide = {
      periodMs: 4000,
      keys: [
        [0, 90, 40, 0],
        [1600, 170, 40, 0],
        [4000, 90, 40, 0],
      ],
    }

    const moving = {
      ...mapFile,
      layout: { art: [{ ...mapFile.layout.art[0], movement: 0 }], movements: [slide] },
    }

    const movingFetch = (url: string) =>
      url.endsWith('.json') ? Promise.resolve(Response.json(moving)) : storeFetch(url)

    const art = standInArt({ players: [], map, fetch: movingFetch })

    const source = {
      assetUrl: (path: string) => `${store}${path}`,
      mapPath: map.url,
      background: undefined,
      stepMs: 16,
    }

    const drawnByArt = canvas()
    const drawnBefore = canvas()
    const atStep = { ...stageFrame, step: 50.5 } as StageDrawing

    await art.preload?.(timeline, signal())
    art.drawStage?.(drawnBefore, atStep)
    drawStageArt(drawnByArt, await loadStageArt(source, movingFetch, signal()), atStep)

    const [, platform] = imagesOf(drawnBefore)

    expect(platform?.transform).toEqual([1, 0, 0, 1, 140.4, 50])

    expect(imagesOf(drawnBefore).map((drawn) => drawn.transform)).toEqual(
      imagesOf(drawnByArt).map((drawn) => drawn.transform),
    )
  })

  test('draws a player as their portrait in a ring of their colour, at their body', async () => {
    const art = standInArt({ players: [{ slot: 1, portraitUrl }], fetch: storeFetch })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(ctx, player())

    const [portrait] = imagesOf(ctx)

    expect(sourceOf(portrait?.image)).toBe(portraitUrl)
    // the top of the picture, cut square, centred on the body above the feet
    expect(portrait?.box).toEqual([0, 0, 256, 256, -66, -66, 132, 132])
    expect(portrait?.transform).toEqual([1, 0, 0, 1, 400, 520])
    expect(rectsOf(ctx).map((rect) => rect.color)).toContain('#4c9aff')
  })

  test('mirrors the portrait of a player who faces left', async () => {
    const art = standInArt({ players: [{ slot: 1, portraitUrl }], fetch: storeFetch })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(ctx, player({ facingRight: false }))

    expect(imagesOf(ctx)[0]?.transform).toEqual([-1, 0, 0, 1, 400, 520])
  })

  test('keeps a player whose portrait fails as a tile in their colour', async () => {
    const art = standInArt({ players: [{ slot: 1, portraitUrl }], fetch: gone })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(ctx, player())

    expect(imagesOf(ctx)).toEqual([])
    expect(rectsOf(ctx).map((rect) => rect.color)).toContain('#4c9aff')
  })

  test('starts without a picture that is slow, and says so when it has come', async () => {
    let answerPortrait: (response: Response) => void = () => {}

    const slow = () =>
      new Promise<Response>((resolve) => {
        answerPortrait = resolve
      })

    const art = standInArt({ players: [{ slot: 1, portraitUrl }], fetch: slow, waitForPicturesMs: 5 })
    let redraws = 0

    art.subscribe?.(() => redraws++)
    await art.preload?.(timeline, signal())

    const redrawsAtStart = redraws

    answerPortrait(new Response(portraitUrl))
    await Bun.sleep(5)

    const ctx = canvas()

    art.drawPlayer(ctx, player())

    expect(redraws).toBe(redrawsAtStart + 1)
    expect(imagesOf(ctx)).toHaveLength(1)
  })

  test('gives its pictures back when the viewer leaves the match, and draws none of them after', async () => {
    const leaving = new AbortController()
    const art = standInArt({ players: [{ slot: 1, portraitUrl }], map, fetch: storeFetch })
    const ctx = canvas()

    closed.length = 0
    await art.preload?.(timeline, leaving.signal)
    leaving.abort()
    art.drawStage?.(ctx, stageFrame as StageDrawing)
    art.drawPlayer(ctx, player())

    expect(new Set(closed)).toEqual(new Set([portraitUrl, `${store}art/aaa111.webp`, `${store}sheets/bbb111.webp`]))
    expect(imagesOf(ctx)).toEqual([])
  })
})
