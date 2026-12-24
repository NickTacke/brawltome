// what plays a match before its art is drawn: the level from the map's own file or its picture, and each player as
// their portrait where the timeline has them
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { ObjectDrawing, PlayerDrawing, StageDrawing } from '../src/art-adapter'
import { drawStageArt, isStageDrawn, loadStageArt } from '../src/brawltome-art/stage-art'
import { standInArt } from '../src/stand-in-art/stand-in-art'
import { loadStandInStage } from '../src/stand-in-art/stand-in-stage'
import { fakeContext, fillsOf, imagesOf, linesOf, rectsOf, strokesOf } from './support/fake-canvas'
import { viewerTimeline } from './support/fixture'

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

const weaponPictures = {
  Sword: 'https://site.example/weapons/sword.svg',
  Hammer: 'https://site.example/weapons/hammer.svg',
}

// a weapon badge is a vector picture read through an image element, which says here which file it was made from
class BadgeImage {
  src = ''

  decode(): Promise<void> {
    return Promise.resolve()
  }
}

const badgeOf = (image: unknown) => (image instanceof BadgeImage ? image.src : undefined)

function siteFetch(url: string): Promise<Response> {
  if (url.endsWith('.svg')) {
    return Promise.resolve(new Response(new Blob(['<svg/>'], { type: `image/svg+xml;from=${url}` })))
  }

  return storeFetch(url)
}

const signal = () => new AbortController().signal
const canvas = () => fakeContext({ width: 1920, height: 1080 } as HTMLCanvasElement)

let madeBitmaps: typeof globalThis.createImageBitmap
const browser = { Image: globalThis.Image, createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL }
// the pictures given back, by where they came from
const closed: string[] = []

beforeAll(() => {
  madeBitmaps = globalThis.createImageBitmap

  globalThis.createImageBitmap = (async (blob: Blob) => {
    const source = await blob.text()

    return { source, width: 256, height: 512, close: () => closed.push(source) }
  }) as never

  globalThis.Image = BadgeImage as never
  URL.createObjectURL = (blob: Blob) => blob.type.replace('image/svg+xml;from=', '')
  URL.revokeObjectURL = () => {}
})

afterAll(() => {
  globalThis.createImageBitmap = madeBitmaps
  globalThis.Image = browser.Image
  URL.createObjectURL = browser.createObjectURL
  URL.revokeObjectURL = browser.revokeObjectURL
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
    ({
      slot: 1,
      color: '#4c9aff',
      x: 400,
      y: 600,
      scale: 1,
      facingRight: true,
      weapon: 'Unarmed',
      state: { move: '', dodging: false, hitstun: false },
      step: 0,
      ...over,
    }) as PlayerDrawing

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
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], fetch: storeFetch })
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
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], fetch: storeFetch })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(ctx, player({ facingRight: false }))

    expect(imagesOf(ctx)[0]?.transform).toEqual([-1, 0, 0, 1, 400, 520])
  })

  test('keeps a player whose portrait fails as a tile in their colour', async () => {
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], fetch: gone })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(ctx, player())

    expect(imagesOf(ctx)).toEqual([])
    expect(rectsOf(ctx).map((rect) => rect.color)).toContain('#4c9aff')
  })

  test('points a wedge of their colour the way the player faces', async () => {
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], fetch: storeFetch })
    const right = canvas()
    const left = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(right, player())
    art.drawPlayer(left, player({ facingRight: false }))

    expect(linesOf(right)).toContainEqual([89, 0])
    expect(linesOf(left)).toContainEqual([-89, 0])
    expect(fillsOf(right)).toContainEqual({ color: '#4c9aff', alpha: 1 })
  })

  test('lets the level show through a player who dodges, all but their ring', async () => {
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], fetch: storeFetch })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(ctx, player({ state: { move: '', dodging: true, hitstun: false } } as Partial<PlayerDrawing>))

    expect(fillsOf(ctx)).toContainEqual({ color: '#17191d', alpha: 0.45 })
    expect(strokesOf(ctx)).toContainEqual({ color: '#4c9aff', alpha: 1 })
  })

  test("shows a hit in the ring, in the game's own flash colour, and leaves the face as it is", async () => {
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], fetch: storeFetch })
    const ctx = canvas()
    const flash = { multiply: [1, 1, 1], add: [255, 255, 0] }

    await art.preload?.(timeline, signal())
    art.drawPlayer(ctx, player({ tint: flash } as Partial<PlayerDrawing>))

    expect(strokesOf(ctx)).toContainEqual({ color: 'rgb(255, 255, 0)', alpha: 1 })
    expect(strokesOf(ctx).map((stroke) => stroke.color)).not.toContain('#4c9aff')
    expect(fillsOf(ctx).map((fill) => fill.color)).not.toContain('rgb(255, 255, 0)')
    expect(imagesOf(ctx).map((drawn) => sourceOf(drawn.image))).toEqual([portraitUrl])
  })

  test('throws a player who was hit the way they are sent, and brings them back as the stun runs out', async () => {
    const launch = { step: 100, attacker: 2, victim: 1, move: 'SwordSide', strength: 40, angle: 0, stunMs: 320 }
    const hitTimeline = { ...timeline, launches: [{ ...launch, di: '', angleBeforeDi: null }] }
    const both = [1, 2].map((slot) => ({ slot, pictureUrl: portraitUrl }))
    const art = standInArt({ players: both, fetch: storeFetch })
    const atHit = canvas()
    const atEnd = canvas()
    const other = canvas()

    await art.preload?.(hitTimeline, signal())
    art.drawPlayer(atHit, player({ step: 100 }))
    art.drawPlayer(atEnd, player({ step: 120 }))
    art.drawPlayer(other, player({ slot: 2, step: 100 }))

    const [, lean, , , x, y] = imagesOf(atHit)[0]?.transform ?? []

    expect([x, y]).toEqual([426, 520])
    expect(lean).toBeCloseTo(Math.sin(0.32))
    expect(imagesOf(atEnd)[0]?.transform).toEqual([1, 0, 0, 1, 400, 520])
    expect(imagesOf(other)[0]?.transform).toEqual([1, 0, 0, 1, 400, 520])
  })

  test("holds the game's badge of the weapon a player carries, larger and further out while they use it", async () => {
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], weaponPictures, fetch: siteFetch })
    const carrying = canvas()
    const swinging = canvas()
    const unarmed = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(carrying, player({ weapon: 'Sword' }))
    art.drawPlayer(swinging, player({ weapon: 'Sword', state: { move: 'SwordSide' } } as Partial<PlayerDrawing>))
    art.drawPlayer(unarmed, player())

    const badge = imagesOf(carrying)[1]

    expect(badgeOf(badge?.image)).toBe(weaponPictures.Sword)
    expect(badge?.box).toEqual([37, 29, 58, 58])
    expect(imagesOf(swinging)[1]?.box).toEqual([42, 22, 72, 72])
    expect(imagesOf(unarmed)).toHaveLength(1)
  })

  test('shows a weapon on the level as its badge, a crate as a sword, and no other object', async () => {
    const art = standInArt({ players: [], weaponPictures, fetch: siteFetch })
    const ctx = canvas()

    const object = (className: string) =>
      ({ className, matrix: [1, 0, 0, 1, 250, -100], alpha: 1, behind: true }) as ObjectDrawing

    await art.preload?.(timeline, signal())
    art.drawObject?.(ctx, object('a__AnimationWeaponHammer'))
    art.drawObject?.(ctx, object('a__AnimationWeaponCrate'))
    art.drawObject?.(ctx, object('a__AnimationHitSpark'))

    expect(imagesOf(ctx).map((drawn) => badgeOf(drawn.image))).toEqual([weaponPictures.Hammer, weaponPictures.Sword])
    expect(imagesOf(ctx)[0]?.box).toEqual([218, -164, 64, 64])
  })

  test('plays on without a badge that fails to load', async () => {
    const noBadges = (url: string) => (url.endsWith('.svg') ? gone() : storeFetch(url))
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], weaponPictures, fetch: noBadges })
    const ctx = canvas()

    await art.preload?.(timeline, signal())
    art.drawPlayer(ctx, player({ weapon: 'Sword' }))

    expect(imagesOf(ctx).map((drawn) => sourceOf(drawn.image))).toEqual([portraitUrl])
  })

  test('starts without a picture that is slow, and says so when it has come', async () => {
    let answerPortrait: (response: Response) => void = () => {}

    const slow = () =>
      new Promise<Response>((resolve) => {
        answerPortrait = resolve
      })

    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], fetch: slow, waitForPicturesMs: 5 })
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

  test('says when its level is drawn, for a match that starts before a slow map', async () => {
    let answerMap: (response: Response) => void = () => {}

    const slowMap = (url: string) =>
      url === pictureUrl
        ? new Promise<Response>((resolve) => {
            answerMap = resolve
          })
        : storeFetch(url)

    const art = standInArt({ players: [], pictureUrl, fetch: slowMap, waitForPicturesMs: 5 })

    await art.preload?.(timeline, signal())

    expect(art.hasStage?.()).toBe(false)
    expect(art.arePicturesComing?.()).toBe(true)

    answerMap(new Response(pictureUrl))
    await Bun.sleep(5)

    expect(art.hasStage?.()).toBe(true)
    expect(art.arePicturesComing?.()).toBe(false)
  })

  test('waits for no picture once each has come or failed', async () => {
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], pictureUrl, fetch: gone })

    await art.preload?.(timeline, signal())

    expect(art.arePicturesComing?.()).toBe(false)
  })

  test('gives its pictures back when the viewer leaves the match, and draws none of them after', async () => {
    const leaving = new AbortController()
    const art = standInArt({ players: [{ slot: 1, pictureUrl: portraitUrl }], map, weaponPictures, fetch: siteFetch })
    const ctx = canvas()

    closed.length = 0
    await art.preload?.(timeline, leaving.signal)
    leaving.abort()
    art.drawStage?.(ctx, stageFrame as StageDrawing)
    art.drawPlayer(ctx, player({ weapon: 'Sword' }))

    expect(new Set(closed)).toEqual(new Set([portraitUrl, `${store}art/aaa111.webp`, `${store}sheets/bbb111.webp`]))
    expect(imagesOf(ctx)).toEqual([])
  })
})
