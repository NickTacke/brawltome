import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { Matrix, ObjectPose, PlayerPose, ReplayTimelineInput } from '@brawltome/replay-core'
import type { PlayerDrawing } from '../src/art-adapter'
import { arcsOf, fakeContext } from './fake-canvas'
import { viewerTimeline } from './fixture'

type Drawn<Pose> = { pose: Pose; levelToCanvas: Matrix; replay: unknown }

const drawnPlayers: Array<Drawn<PlayerPose> & { slot: string }> = []
const drawnObjects: Array<Drawn<ObjectPose>> = []
const loads: Array<{ manifestUrl: string; baseUrl: string; signal: AbortSignal | undefined }> = []

// the pack of a drawable: the animations it has, each five frames long
const packOf = (has: number[]) => ({
  has: (index: number) => has.includes(index),
  frameCount: (index: number) => (has.includes(index) ? 5 : 0),
})

type FakeReplay = ReturnType<typeof fakeReplay>

let replay: FakeReplay
let loadFails: Error | undefined

function fakeReplay() {
  return {
    manifest: {
      animations: [
        ['a__AnimationJaeyun', 'Run'],
        ['a__AnimationJaeyun', 'Idle'],
      ] as Array<[string, string]>,
      objectAnimations: [['a__AnimationWeaponHammer', 'Thrown']] as Array<[string, string]>,
      offscreenBubble: 5 as number | undefined,
      map: { id: 1, name: 'Test', layout: 'maps/abc.json' },
      background: undefined as { asset: string; width: number; height: number } | undefined,
    },
    players: new Map([
      ['1', { slot: '1', animations: packOf([0, 1]), missing: undefined as Error | undefined }],
      ['2', { slot: '2', animations: packOf([1]), missing: new Error('no art') }],
    ]),
    objects: { animations: packOf([0]) } as { animations: ReturnType<typeof packOf> } | undefined,
    loaded: Promise.resolve(),
    assetUrl: (path: string) => `https://art.example/${path}`,
  }
}

await mock.module('@brawltome/replay-player', () => ({
  loadReplay: async (manifestUrl: string, options: { baseUrl: string; signal?: AbortSignal }) => {
    // the loader refuses before it fetches anything, as the real one does
    options.signal?.throwIfAborted()
    loads.push({ manifestUrl, baseUrl: options.baseUrl, signal: options.signal })

    if (loadFails) {
      throw loadFails
    }

    return replay
  },
  drawPlayer: (
    _ctx: CanvasRenderingContext2D,
    from: FakeReplay,
    player: { slot: string },
    pose: PlayerPose,
    levelToCanvas: Matrix,
  ) => {
    drawnPlayers.push({ slot: player.slot, pose, levelToCanvas, replay: from })

    return true
  },
  drawObject: (_ctx: CanvasRenderingContext2D, from: FakeReplay, pose: ObjectPose, levelToCanvas: Matrix) => {
    drawnObjects.push({ pose, levelToCanvas, replay: from })

    return true
  },
  mapArtUrl: () => null,
}))

const { brawltomeArt } = await import('../src/brawltome-art/brawltome-art')

const options = { manifestUrl: 'https://art.example/matches/x/manifest.json', baseUrl: 'https://art.example' }

// the map file the stage reads; a fetch that is never meant to run throws instead
const mapFile = { format: 3, layout: { art: [] }, artAssets: {} }

function fetchOf(answer: () => Response) {
  const calls: Array<{ url: string; signal: AbortSignal | undefined }> = []

  const get = (url: string, init?: { signal?: AbortSignal }) => {
    calls.push({ url, signal: init?.signal })

    return Promise.resolve(answer())
  }

  return { get, calls }
}

const okMapFile = () => new Response(JSON.stringify(mapFile), { status: 200 })

function contextAt(transform: Matrix): CanvasRenderingContext2D {
  const ctx = fakeContext({ width: 100, height: 100 } as HTMLCanvasElement)

  ctx.setTransform(...transform)

  return ctx
}

function playerDrawing(over: Partial<PlayerDrawing> = {}): PlayerDrawing {
  return {
    slot: 1,
    color: '#ff0000',
    animation: { index: 0, class: 'a__AnimationJaeyun', name: 'Run', frame: 2 },
    look: undefined,
    facingRight: true,
    weapon: 'Sword',
    x: 10,
    y: 20,
    scale: 0.5,
    tint: undefined,
    state: { inAir: false } as PlayerDrawing['state'],
    inBubble: false,
    step: 1,
    ...over,
  }
}

const timeline: ReplayTimelineInput = viewerTimeline()

beforeEach(() => {
  drawnPlayers.length = 0
  drawnObjects.length = 0
  loads.length = 0
  loadFails = undefined
  replay = fakeReplay()
})

async function loadedArt(fetcher = fetchOf(okMapFile)) {
  const art = brawltomeArt({ ...options, fetch: fetcher.get })

  await art.preload?.(timeline, new AbortController().signal)

  return art
}

describe('preload', () => {
  test('loads the match from the manifest and reads the map file beside it', async () => {
    const fetcher = fetchOf(okMapFile)

    await loadedArt(fetcher)

    expect(loads).toEqual([{ manifestUrl: options.manifestUrl, baseUrl: options.baseUrl, signal: expect.anything() }])
    expect(fetcher.calls.map((call) => call.url)).toEqual(['https://art.example/maps/abc.json'])
  })

  test('hands the viewer’s signal on and fetches nothing once it is aborted', async () => {
    const fetcher = fetchOf(okMapFile)
    const controller = new AbortController()

    controller.abort()

    const art = brawltomeArt({ ...options, fetch: fetcher.get })

    await expect(art.preload?.(timeline, controller.signal)).rejects.toThrow()

    expect(loads).toEqual([])
    expect(fetcher.calls).toEqual([])
  })

  test('fails but still draws the players when only the map file is gone', async () => {
    const fetcher = fetchOf(() => new Response('', { status: 404 }))
    const art = brawltomeArt({ ...options, fetch: fetcher.get })

    await expect(art.preload?.(timeline, new AbortController().signal)).rejects.toThrow('HTTP 404')

    art.drawPlayer(contextAt([1, 0, 0, 1, 0, 0]), playerDrawing())

    expect(drawnPlayers).toHaveLength(1)
  })
})

describe('frameCount', () => {
  test('is the count in the pack of whichever player plays the animation', async () => {
    const art = await loadedArt()

    expect(art.frameCount?.({ class: 'a__AnimationJaeyun', name: 'Idle' }, 'player')).toBe(5)
    expect(art.frameCount?.({ class: 'a__AnimationWeaponHammer', name: 'Thrown' }, 'object')).toBe(5)
  })

  test('is undefined for an animation the manifest does not name, so the frame runs on', async () => {
    const art = await loadedArt()

    expect(art.frameCount?.({ class: 'a__AnimationOrb', name: 'Spin' }, 'player')).toBeUndefined()
    expect(art.frameCount?.({ class: 'a__AnimationJaeyun', name: 'Run' }, 'object')).toBeUndefined()
  })

  test('is undefined before the art is loaded', () => {
    const art = brawltomeArt(options)

    expect(art.frameCount?.({ class: 'a__AnimationJaeyun', name: 'Run' }, 'player')).toBeUndefined()
  })
})

describe('drawPlayer', () => {
  test('draws the slot’s own art at the transform the viewer left on the canvas', async () => {
    const art = await loadedArt()
    const levelToCanvas: Matrix = [2, 0, 0, 2, 30, 40]

    art.drawPlayer(contextAt(levelToCanvas), playerDrawing())

    expect(drawnPlayers).toHaveLength(1)
    expect(drawnPlayers[0].slot).toBe('1')
    expect(drawnPlayers[0].levelToCanvas).toEqual(levelToCanvas)
    expect(drawnPlayers[0].pose.animationIndex).toBe(0)
  })

  test('falls back to a plain figure for a slot the match has no art for', async () => {
    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    const drawn = art.drawPlayer(ctx, playerDrawing({ slot: 7 }))

    expect(drawnPlayers).toHaveLength(0)
    expect(arcsOf(ctx).length).toBeGreaterThan(0)
    expect(drawn).not.toBe(false)
  })

  test('falls back for a player whose art failed, rather than holding the clock', async () => {
    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    const drawn = art.drawPlayer(ctx, playerDrawing({ slot: 2 }))

    expect(drawnPlayers).toHaveLength(0)
    expect(arcsOf(ctx).length).toBeGreaterThan(0)
    expect(drawn).not.toBe(false)
  })

  test('falls back while the art is still loading', () => {
    const art = brawltomeArt(options)
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    expect(art.drawPlayer(ctx, playerDrawing())).not.toBe(false)
    expect(arcsOf(ctx).length).toBeGreaterThan(0)
  })
})

describe('drawObject', () => {
  const objectDrawing = {
    index: 0,
    animation: { index: 0, class: 'a__AnimationWeaponHammer', name: 'Thrown', frame: 1 },
    file: 'Gfx_Hammer.swf',
    className: 'a__AnimationWeaponHammer',
    look: undefined,
    matrix: [1, 0, 0, 1, 0, 0] as Matrix,
    alpha: 1,
    behind: true,
    owner: 1,
    ownerColor: '#ff0000',
    scale: 0.5,
    step: 150,
  }

  test('draws with the look the timeline object carries, which the viewer cannot pass on', async () => {
    const withLook: ReplayTimelineInput = {
      ...timeline,
      objects: [{ ...(timeline.objects ?? [])[0], look: 3 }],
    }

    const art = brawltomeArt({ ...options, fetch: fetchOf(okMapFile).get })

    await art.preload?.(withLook, new AbortController().signal)
    art.drawObject?.(contextAt([1, 0, 0, 1, 0, 0]), objectDrawing)

    expect(drawnObjects).toHaveLength(1)
    expect(drawnObjects[0].pose.look).toBe('3')
  })

  test('falls back to the plain weapons when the match has no object art', async () => {
    replay = fakeReplay()
    replay.objects = undefined

    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    expect(art.drawObject?.(ctx, objectDrawing)).not.toBe(false)
    expect(drawnObjects).toHaveLength(0)
  })
})

describe('drawBubble', () => {
  const bubble = { slot: 1, color: '#ff0000', x: 10, y: 20, radius: 165, angle: 0, alpha: 1, scale: 0.5 }

  test('draws the game’s own bubble art over the players', async () => {
    const art = await loadedArt()

    art.drawBubble?.(contextAt([1, 0, 0, 1, 0, 0]), bubble)

    expect(drawnObjects).toHaveLength(1)
    expect(drawnObjects[0].pose.animationIndex).toBe(5)
  })

  test('draws the plain ring when the export has no bubble art', async () => {
    replay = fakeReplay()
    replay.manifest.offscreenBubble = undefined

    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    art.drawBubble?.(ctx, bubble)

    expect(drawnObjects).toHaveLength(0)
    expect(arcsOf(ctx)).toEqual([[10, 20]])
  })
})
