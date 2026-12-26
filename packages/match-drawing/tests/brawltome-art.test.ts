import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import type { Matrix, ObjectPose, PlayerPose, ReplayTimelineInput } from '@brawltome/replay-core'
import type { PlayerDrawing, SidekickDrawing, ViewerArt } from '../src/art-adapter'
import { arcsOf, fakeContext } from './support/fake-canvas'
import { viewerTimeline } from './support/fixture'

type Drawn<Pose> = { pose: Pose; levelToCanvas: Matrix; replay: unknown }

const drawnPlayers: Array<Drawn<PlayerPose> & { slot: string }> = []
const drawnObjects: Array<Drawn<ObjectPose>> = []
const loads: Array<{ manifestUrl: string; baseUrl: string; signal: AbortSignal | undefined }> = []

// the pack of a drawable: the animations it has, each five frames long
const packOf = (has: number[]) => ({
  has: (index: number) => has.includes(index),
  frameCount: (index: number): number => (has.includes(index) ? 5 : 0),
})

type FakeReplay = ReturnType<typeof fakeReplay>

// the rest of a match's art, settled by the test the way the loader settles it
type Rest = { promise: Promise<void>; finish: () => void; fail: (error: unknown) => void }

function restOfTheArt(): Rest {
  let finish = () => {}
  let fail = (_error: unknown) => {}

  const promise = new Promise<void>((resolve, reject) => {
    finish = resolve
    fail = reject
  })

  return { promise, finish, fail }
}

let replay: FakeReplay
let loadFails: Error | undefined
// what the match's art has loaded so far: false is replay-art saying the frame isn't there yet
let isPlayerDrawn = true
// an animation whose sheet has not arrived, while the others draw
let animationOnItsWay: number | undefined
let isObjectDrawn = true
let rest: Rest
let onProgressCalls: number
let abortOnLoad: AbortController | undefined
// players the loader marks missing as it loads, the way it reports a player whose art group or sheet failed
let missingOnLoad: Array<[string, Error]>
// the looks the adapter asked readiness for
const readyLooks: Array<string | undefined> = []

function fakeReplay() {
  return {
    manifest: {
      animations: [
        ['a__AnimationJaeyun', 'Run'],
        ['a__AnimationJaeyun', 'Idle'],
      ] as Array<[string, string]>,
      objectAnimations: [
        ['a__AnimationWeaponHammer', 'Thrown'],
        ['a__AnimationRobot', 'RespawnCarry'],
      ] as Array<[string, string]>,
      offscreenBubble: 5 as number | undefined,
      sidekickTrails: { over: 6, under: 7 } as { over: number; under: number } | undefined,
      map: { id: 1, name: 'Test', layout: 'maps/abc.json' },
      background: undefined as { asset: string; width: number; height: number } | undefined,
    },
    players: new Map([
      ['1', { slot: '1', animations: packOf([0, 1]), missing: undefined as Error | undefined }],
      ['2', { slot: '2', animations: packOf([1]), missing: new Error('no art') }],
    ]),
    objects: { animations: packOf([0, 1, 6, 7]) } as { animations: ReturnType<typeof packOf> } | undefined,
    loaded: rest.promise,
    assetUrl: (path: string) => `https://art.example/${path}`,
  }
}

// mock.module patches the player for the whole run, so the fake answers only while this file's tests do: a file that
// wants the real one, such as brawltome-stage.test.ts, gets it whichever order the two run in
// a copy, because mock.module replaces the module's own exports in place
const realPlayer = { ...(await import('@brawltome/replay-art')) }
let isFaked = false
// the loader telling of one more file, after the match has opened
let fileArrives = () => {}

await mock.module('@brawltome/replay-art', () => ({
  ...realPlayer,
  loadReplay: async (
    manifestUrl: string,
    options: {
      baseUrl: string
      signal?: AbortSignal
      onProgress?: (progress: unknown) => void
      onMissing?: (slot: string, error: Error) => void
    },
  ) => {
    if (!isFaked) {
      return realPlayer.loadReplay(manifestUrl, options)
    }

    // the loader refuses before it fetches anything, as the real one does
    options.signal?.throwIfAborted()
    loads.push({ manifestUrl, baseUrl: options.baseUrl, signal: options.signal })
    fileArrives = () => options.onProgress?.({ loaded: 1, total: 2, started: true })

    if (loadFails) {
      throw loadFails
    }

    for (let call = 0; call < onProgressCalls; call++) {
      options.onProgress?.({ loaded: call, total: onProgressCalls, started: false })
    }

    for (const [slot, error] of missingOnLoad) {
      options.onMissing?.(slot, error)
    }

    abortOnLoad?.abort()

    return replay
  },
  drawPlayer: (
    ctx: CanvasRenderingContext2D,
    from: FakeReplay,
    drawable: { slot: string },
    pose: PlayerPose,
    levelToCanvas: Matrix,
  ) => {
    if (!isFaked) {
      return realPlayer.drawPlayer(ctx, from as never, drawable as never, pose, levelToCanvas)
    }

    if (!isPlayerDrawn || pose.animationIndex === animationOnItsWay) {
      return false
    }

    drawnPlayers.push({ slot: drawable.slot, pose, levelToCanvas, replay: from })

    return true
  },
  isReady: (from: FakeReplay, drawable: unknown, animationIndex: number, look?: string) => {
    if (!isFaked) {
      return realPlayer.isReady(from as never, drawable as never, animationIndex, look)
    }

    readyLooks.push(look)

    return isObjectDrawn
  },
  drawObject: (ctx: CanvasRenderingContext2D, from: FakeReplay, pose: ObjectPose, levelToCanvas: Matrix) => {
    if (!isFaked) {
      return realPlayer.drawObject(ctx, from as never, pose, levelToCanvas)
    }

    drawnObjects.push({ pose, levelToCanvas, replay: from })

    return isObjectDrawn
  },
}))

const { brawltomeArt, brawltomeArtOver } = await import('../src/brawltome-art/brawltome-art')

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
    tilt: undefined,
    tint: undefined,
    state: { inAir: false } as PlayerDrawing['state'],
    inBubble: false,
    step: 1,
    ...over,
  }
}

const timeline: ReplayTimelineInput = viewerTimeline()

// the frames the adapter asked for and hasn't had yet
const waitingFrames: FrameRequestCallback[] = []
let framesBefore: typeof globalThis.requestAnimationFrame

function runFrame(): void {
  const frames = waitingFrames.splice(0, waitingFrames.length)

  for (const frame of frames) {
    frame(0)
  }
}

beforeAll(() => {
  isFaked = true
  framesBefore = globalThis.requestAnimationFrame
  globalThis.requestAnimationFrame = (frame: FrameRequestCallback) => waitingFrames.push(frame)
})

afterAll(() => {
  isFaked = false
  globalThis.requestAnimationFrame = framesBefore
})

beforeEach(() => {
  drawnPlayers.length = 0
  drawnObjects.length = 0
  loads.length = 0
  waitingFrames.length = 0
  loadFails = undefined
  isPlayerDrawn = true
  animationOnItsWay = undefined
  isObjectDrawn = true
  onProgressCalls = 0
  abortOnLoad = undefined
  missingOnLoad = []
  readyLooks.length = 0
  rest = restOfTheArt()
  replay = fakeReplay()
})

async function loadedArt(fetcher = fetchOf(okMapFile)) {
  const art = brawltomeArt({ ...options, fetch: fetcher.get })

  await art.preload?.(timeline, new AbortController().signal)

  return art
}

// settles the rest of the art and lets the adapter hear about it
async function finishLoading(failure?: unknown) {
  if (failure === undefined) {
    rest.finish()
  } else {
    rest.fail(failure)
  }

  await rest.promise.catch(() => undefined)
  await Promise.resolve()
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

  test('gives up on the level once the signal goes between the two loads', async () => {
    const controller = new AbortController()
    const fetcher = fetchOf(okMapFile)

    abortOnLoad = controller

    const art = brawltomeArt({ ...options, fetch: fetcher.get })

    await expect(art.preload?.(timeline, controller.signal)).rejects.toThrow()
  })

  test('plays without the level when only the map file is gone, and says so through onError', async () => {
    const fetcher = fetchOf(() => new Response('', { status: 404 }))
    const failures: Error[] = []
    const art = brawltomeArt({ ...options, fetch: fetcher.get, onError: (error) => failures.push(error) })

    await art.preload?.(timeline, new AbortController().signal)

    expect(failures.map((failure) => (failure.cause instanceof Error ? failure.cause.message : ''))).toEqual([
      expect.stringContaining('HTTP 404'),
    ])

    art.drawPlayer(contextAt([1, 0, 0, 1, 0, 0]), playerDrawing())

    expect(drawnPlayers).toHaveLength(1)
  })

  test('starts a second match from nothing, rather than from the art of the first', async () => {
    const fetcher = fetchOf(okMapFile)
    const art = await loadedArt(fetcher)

    loadFails = new Error('the second match has no art')

    await expect(art.preload?.(timeline, new AbortController().signal)).rejects.toThrow('no art')

    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    art.drawPlayer(ctx, playerDrawing())

    expect(drawnPlayers).toHaveLength(0)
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

  test('leaves out a slot the match has no art for, without holding the clock', async () => {
    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    const drawn = art.drawPlayer(ctx, playerDrawing({ slot: 7 }))

    expect(drawnPlayers).toHaveLength(0)
    expect(arcsOf(ctx)).toHaveLength(0)
    expect(drawn).toBe(true)
  })

  test('leaves out a player whose art failed, rather than holding the clock', async () => {
    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    const drawn = art.drawPlayer(ctx, playerDrawing({ slot: 2 }))

    expect(drawnPlayers).toHaveLength(0)
    expect(arcsOf(ctx)).toHaveLength(0)
    expect(drawn).toBe(true)
  })

  test('holds the clock and draws nothing while the art is still loading', () => {
    const art = brawltomeArt(options)
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    expect(art.drawPlayer(ctx, playerDrawing())).toBe(false)
    expect(arcsOf(ctx)).toHaveLength(0)
  })
})

const objectDrawing = {
  index: 0,
  animation: { index: 0, class: 'a__AnimationWeaponHammer', name: 'Thrown', frame: 1 },
  file: 'Gfx_Hammer.swf',
  className: 'a__AnimationWeaponHammer',
  look: undefined,
  matrix: [1, 0, 0, 1, 0, 0] as Matrix,
  alpha: 1,
  tint: undefined,
  behind: true,
  owner: 1,
  ownerColor: '#ff0000',
  scale: 0.5,
  step: 150,
}

// a draw call says false while the art it needs is on its way, which holds the viewer's clock. once the rest of the
// art has settled nothing more is coming, and the match has to play on
describe('art that never arrives', () => {
  test('holds the clock while the rest of the art is still loading', async () => {
    const art = await loadedArt()

    isPlayerDrawn = false

    expect(art.drawPlayer(contextAt([1, 0, 0, 1, 0, 0]), playerDrawing())).toBe(false)
  })

  test('plays on without the player once the rest of the art is in', async () => {
    const art = await loadedArt()

    isPlayerDrawn = false
    await finishLoading()

    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    expect(art.drawPlayer(ctx, playerDrawing())).toBe(true)
    expect(arcsOf(ctx)).toHaveLength(0)
  })

  test('plays on without the player once the rest of the art has failed', async () => {
    const failures: Error[] = []
    const fetcher = fetchOf(okMapFile)
    const art = brawltomeArt({ ...options, fetch: fetcher.get, onError: (error) => failures.push(error) })

    await art.preload?.(timeline, new AbortController().signal)

    isPlayerDrawn = false
    await finishLoading(new Error('sheet 7 is gone'))

    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    expect(art.drawPlayer(ctx, playerDrawing())).toBe(true)
    expect(arcsOf(ctx)).toHaveLength(0)
    expect(failures.map((error) => error.message)).toEqual([`load the rest of the art at ${options.manifestUrl}`])
    expect(failures[0].cause).toBeInstanceOf(Error)
  })

  test('passes on a player whose art the loader gave up on', async () => {
    const failures: Error[] = []
    const fetcher = fetchOf(okMapFile)
    const art = brawltomeArt({ ...options, fetch: fetcher.get, onError: (error) => failures.push(error) })

    missingOnLoad = [['2', new Error('sheet 3 is gone')]]
    await art.preload?.(timeline, new AbortController().signal)

    expect(failures.map((error) => error.message)).toEqual([`load the art of player 2 at ${options.manifestUrl}`])
    expect(failures[0].cause).toBeInstanceOf(Error)
  })

  test('says nothing about a load the viewer abandoned', async () => {
    const failures: Error[] = []
    const controller = new AbortController()
    const fetcher = fetchOf(okMapFile)
    const art = brawltomeArt({ ...options, fetch: fetcher.get, onError: (error) => failures.push(error) })

    await art.preload?.(timeline, controller.signal)
    controller.abort()
    await finishLoading(new DOMException('aborted', 'AbortError'))

    expect(failures).toEqual([])
  })

  test('leaves an object out of the match rather than waiting on it', async () => {
    const art = await loadedArt()

    isObjectDrawn = false

    expect(art.drawObject?.(contextAt([1, 0, 0, 1, 0, 0]), objectDrawing)).toBe(false)

    await finishLoading()

    expect(art.drawObject?.(contextAt([1, 0, 0, 1, 0, 0]), objectDrawing)).toBe(true)
  })
})

// a match that opens with its art waits for a sheet that is late, and one the portraits played first never does
describe('over a stand-in', () => {
  let nowMs = 0

  beforeEach(() => {
    nowMs = 1000
    spyOn(performance, 'now').mockImplementation(() => nowMs)
  })

  afterEach(() => {
    mock.restore()
  })

  // what a faded picture is drawn on first, and how see-through each was when it was put on the stage
  let layer: CanvasRenderingContext2D
  let fades: number[] = []
  const page = globalThis.document

  beforeEach(() => {
    const canvas = { width: 0, height: 0, getContext: () => layer } as unknown as HTMLCanvasElement

    layer = fakeContext(canvas)
    fades = []
    globalThis.document = { createElement: () => canvas } as unknown as Document
  })

  afterEach(() => {
    globalThis.document = page
  })

  // as the portrait does, it sets how see-through its own parts are, whatever the canvas was set to
  function standIn() {
    const drawn: Array<{ slot: number; isOnLayer: boolean }> = []
    const stoodIn: number[] = []

    const art = {
      drawPlayer: (ctx: CanvasRenderingContext2D, player: PlayerDrawing) => {
        ctx.globalAlpha = 0.45
        ctx.globalAlpha = 1
        drawn.push({ slot: player.slot, isOnLayer: ctx === layer })
      },
    }

    return { drawn, stoodIn, behind: { art, onStoodIn: (slot: number) => stoodIn.push(slot) } }
  }

  async function loadedOver(behind: Parameters<typeof brawltomeArtOver>[0]) {
    const art = brawltomeArtOver(behind, { ...options, fetch: fetchOf(okMapFile).get })

    await art.preload?.(timeline, new AbortController().signal)

    return art
  }

  const ctx = () => {
    const context = contextAt([1, 0, 0, 1, 0, 0])

    context.globalAlpha = 1

    context.drawImage = (image: unknown) => {
      if (image === layer.canvas) {
        fades.push(context.globalAlpha)
      }
    }

    return context
  }

  const idle = { index: 1, class: 'a__AnimationJaeyun', name: 'Idle', frame: 0 }

  test('fades the art of a player in over the portrait a stand-in left on the canvas, once', async () => {
    const { drawn, stoodIn, behind } = standIn()
    const art = await loadedOver(behind)

    art.takeOver?.()

    expect(art.drawPlayer(ctx(), playerDrawing())).toBe(true)

    nowMs += 140
    art.drawPlayer(ctx(), playerDrawing())
    nowMs += 400
    art.drawPlayer(ctx(), playerDrawing())

    expect(drawnPlayers).toHaveLength(3)

    // the portrait as one picture, which then goes as a whole: its parts never show through each other
    expect(drawn).toEqual([
      { slot: 1, isOnLayer: true },
      { slot: 1, isOnLayer: true },
    ])

    expect(fades).toEqual([1, 0.25])
    expect(stoodIn).toEqual([])
  })

  test('a legend drawn first with no portrait on the canvas is there at once, as in a match that opens whole', async () => {
    const { drawn, behind } = standIn()
    const art = await loadedOver(behind)

    art.drawPlayer(ctx(), playerDrawing())

    expect(drawnPlayers).toHaveLength(1)
    expect(drawn).toEqual([])
    expect(fades).toEqual([])
  })

  test('fades in over the portrait it drew itself the frame before', async () => {
    const { behind } = standIn()
    const art = await loadedOver(behind)

    art.takeOver?.()
    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())
    isPlayerDrawn = true
    art.drawPlayer(ctx(), playerDrawing())

    expect(fades).toEqual([1])
  })

  test('a legend back after frames without them, as after a respawn, has no portrait to fade over', async () => {
    const { behind } = standIn()
    const art = await loadedOver(behind)

    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())
    isPlayerDrawn = true
    art.drawPlayer(ctx(), playerDrawing({ slot: 2 }))
    // a frame with the other player alone
    art.drawPlayer(ctx(), playerDrawing({ slot: 2 }))
    art.drawPlayer(ctx(), playerDrawing({ slot: 2 }))
    art.drawPlayer(ctx(), playerDrawing())

    expect(fades).toEqual([])
  })

  test('a fade asked for before the viewer listens is drawn on once it does', async () => {
    let redraws = 0
    const art = await loadedOver(standIn().behind)

    waitingFrames.length = 0
    art.takeOver?.()
    art.drawPlayer(ctx(), playerDrawing())

    expect(waitingFrames).toHaveLength(0)

    art.subscribe?.(() => {
      redraws++
    })

    runFrame()

    expect(redraws).toBe(1)
  })

  test('waits for a player whose sheet is still on its way, and shows no portrait meanwhile', async () => {
    const { drawn, stoodIn, behind } = standIn()
    const art = await loadedOver(behind)

    isPlayerDrawn = false

    expect(art.drawPlayer(ctx(), playerDrawing())).toBe(false)
    expect(drawn).toEqual([])
    expect(stoodIn).toEqual([])
  })

  test('waits in the pose it drew last, where the player is now', async () => {
    const { drawn, behind } = standIn()
    const art = await loadedOver(behind)

    art.drawPlayer(ctx(), playerDrawing())
    animationOnItsWay = 1

    expect(art.drawPlayer(ctx(), playerDrawing({ animation: idle, x: 300 }))).toBe(false)

    const held = drawnPlayers.at(-1)?.pose

    expect([held?.animationIndex, held?.x]).toEqual([0, 300])
    expect(drawn).toEqual([])
  })

  test('waits for no animation that the packs, all in, turn out not to have', async () => {
    const { drawn, behind } = standIn()
    const art = await loadedOver(behind)
    const legend = replay.players.get('1')

    if (legend) {
      Object.assign(legend, { animations: packOf([0]), hasAllAnimations: true })
    }

    isPlayerDrawn = false

    expect(art.drawPlayer(ctx(), playerDrawing({ animation: idle }))).toBe(true)
    expect(drawn).toHaveLength(1)
  })

  test('keeps the portrait of a player whose sheet is on its way once portraits played the match', async () => {
    const { drawn, stoodIn, behind } = standIn()
    const art = await loadedOver(behind)

    art.takeOver?.()
    isPlayerDrawn = false

    expect(art.drawPlayer(ctx(), playerDrawing())).toBe(true)
    expect(drawn).toEqual([{ slot: 1, isOnLayer: false }])
    expect(stoodIn).toEqual([])
  })

  test('says who keeps their portrait because their sheets never came, once the load has stopped short', async () => {
    const { drawn, stoodIn, behind } = standIn()
    const art = await loadedOver(behind)

    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())

    expect(stoodIn).toEqual([])

    await finishLoading(new Error('sheet 7 is gone'))
    art.drawPlayer(ctx(), playerDrawing())

    expect(drawn).toHaveLength(1)
    expect(stoodIn).toEqual([1])
  })

  test('says so when a sheet fails after the legend was drawn, while they hold their last pose', async () => {
    const { drawn, stoodIn, behind } = standIn()
    const art = await loadedOver(behind)

    art.takeOver?.()
    art.drawPlayer(ctx(), playerDrawing())
    nowMs += 400
    animationOnItsWay = 1
    await finishLoading(new Error('sheet 7 is gone'))
    art.drawPlayer(ctx(), playerDrawing({ animation: idle }))

    expect(drawnPlayers.at(-1)?.pose.animationIndex).toBe(0)
    expect(drawn).toHaveLength(1)
    expect(stoodIn).toEqual([1])
  })

  test('says nothing of sheets the browser took away after a whole load, which are loaded again', async () => {
    const { stoodIn, behind } = standIn()
    const art = await loadedOver(behind)

    art.drawPlayer(ctx(), playerDrawing())
    await finishLoading()
    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())

    expect(stoodIn).toEqual([])

    isPlayerDrawn = true
    art.drawPlayer(ctx(), playerDrawing())

    expect(drawnPlayers).toHaveLength(2)
    expect(stoodIn).toEqual([])
  })

  test('a match that begins with a legend waiting for their art says so at once', async () => {
    const waits: boolean[] = []
    const { behind } = standIn()
    const art = await loadedOver({ ...behind, onWaitingChange: (isWaiting) => waits.push(isWaiting) })

    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())

    expect(waits).toEqual([true])
  })

  test('says when a legend has waited long for art still on its way, and when the wait is over', async () => {
    const waits: boolean[] = []
    const { behind } = standIn()
    const art = await loadedOver({ ...behind, onWaitingChange: (isWaiting) => waits.push(isWaiting) })

    art.takeOver?.()
    // two frames with everyone drawn: the match has begun
    art.drawPlayer(ctx(), playerDrawing())
    art.drawPlayer(ctx(), playerDrawing())
    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())
    nowMs += 1000
    art.drawPlayer(ctx(), playerDrawing())

    expect(waits).toEqual([])

    nowMs += 2000
    art.drawPlayer(ctx(), playerDrawing())

    expect(waits).toEqual([true])

    isPlayerDrawn = true
    art.drawPlayer(ctx(), playerDrawing())

    expect(waits).toEqual([true, false])
  })

  // the timers art sets while the match stands still, run by hand as performance.now is
  function heldTimers() {
    const timers: Array<() => void> = []

    spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void) => timers.push(run)) as never)

    return { runAll: () => timers.splice(0).forEach((run) => run()) }
  }

  // whether the match still stands still after this long, drawn every half second as it is while it does
  function isHeldAfter(art: ViewerArt, ms: number): boolean {
    let isHeld = !art.drawPlayer(ctx(), playerDrawing())

    for (let passedMs = 0; passedMs < ms; passedMs += 500) {
      nowMs += 500
      isHeld = !art.drawPlayer(ctx(), playerDrawing())
    }

    return isHeld
  }

  test('stands still for a few seconds while nothing arrives, then plays on and never waits again', async () => {
    const { drawn, behind } = standIn()
    const art = await loadedOver(behind)

    heldTimers()
    art.drawPlayer(ctx(), playerDrawing())
    art.drawPlayer(ctx(), playerDrawing())
    isPlayerDrawn = false

    expect(isHeldAfter(art, 3500)).toBe(true)
    expect(drawn).toEqual([])

    expect(isHeldAfter(art, 500)).toBe(false)
    expect(drawn).toHaveLength(1)

    isPlayerDrawn = true
    art.drawPlayer(ctx(), playerDrawing())
    isPlayerDrawn = false

    expect(art.drawPlayer(ctx(), playerDrawing())).toBe(true)
  })

  test('gives a match that has not opened yet longer', async () => {
    const art = await loadedOver(standIn().behind)

    heldTimers()
    isPlayerDrawn = false

    expect(isHeldAfter(art, 11_500)).toBe(true)
    expect(isHeldAfter(art, 500)).toBe(false)
  })

  test('stands still longer while files keep arriving, but not for all of them', async () => {
    const art = await loadedOver(standIn().behind)

    heldTimers()
    art.drawPlayer(ctx(), playerDrawing())
    art.drawPlayer(ctx(), playerDrawing())
    isPlayerDrawn = false

    const heldAt = [3, 6, 9, 12].map(() => {
      fileArrives()

      return isHeldAfter(art, 3000)
    })

    expect(heldAt).toEqual([true, true, true, false])
  })

  test('counts no time the page was asleep', async () => {
    const art = await loadedOver(standIn().behind)

    heldTimers()
    art.drawPlayer(ctx(), playerDrawing())
    art.drawPlayer(ctx(), playerDrawing())
    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())
    nowMs += 60_000

    expect(art.drawPlayer(ctx(), playerDrawing())).toBe(false)
  })

  test('asks for the frame again while it stands still, as nothing else draws it', async () => {
    const art = await loadedOver(standIn().behind)
    const timers = heldTimers()
    let redrawCount = 0

    art.subscribe?.(() => {
      redrawCount += 1
    })

    runFrame()
    redrawCount = 0
    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())
    timers.runAll()
    runFrame()

    expect(redrawCount).toBe(1)
  })

  test('says so sooner in a match that stands still for it', async () => {
    const waits: boolean[] = []
    const { behind } = standIn()
    const art = await loadedOver({ ...behind, onWaitingChange: (isWaiting) => waits.push(isWaiting) })

    art.drawPlayer(ctx(), playerDrawing())
    art.drawPlayer(ctx(), playerDrawing())
    isPlayerDrawn = false
    art.drawPlayer(ctx(), playerDrawing())
    nowMs += 400
    art.drawPlayer(ctx(), playerDrawing())

    expect(waits).toEqual([])

    nowMs += 200
    art.drawPlayer(ctx(), playerDrawing())

    expect(waits).toEqual([true])
  })

  test('keeps saying so while a paused match draws a frame only now and then', async () => {
    const waits: boolean[] = []
    const { behind } = standIn()
    const art = await loadedOver({ ...behind, onWaitingChange: (isWaiting) => waits.push(isWaiting) })

    const drawFrame = () => {
      isPlayerDrawn = true
      art.drawPlayer(ctx(), playerDrawing({ slot: 1, animation: idle }))
      isPlayerDrawn = false
      art.drawPlayer(ctx(), playerDrawing({ slot: 3 }))
    }

    replay.players.set('3', { slot: '3', animations: packOf([0]), missing: undefined })
    drawFrame()
    nowMs += 900
    drawFrame()
    nowMs += 900
    drawFrame()

    expect(waits).toEqual([true])
  })

  test('keeps saying so when the players are drawn in another order', async () => {
    const waits: boolean[] = []
    const { behind } = standIn()
    const art = await loadedOver({ ...behind, onWaitingChange: (isWaiting) => waits.push(isWaiting) })
    const draw = (slot: number) => art.drawPlayer(ctx(), playerDrawing({ slot }))

    replay.players.set('3', { slot: '3', animations: packOf([0]), missing: undefined })

    // a frame with both, one with the second alone, and then both again with the first one's art on its way
    draw(1)
    draw(3)
    draw(3)
    draw(3)

    const drawFrame = (order: number[]) => {
      for (const slot of order) {
        isPlayerDrawn = slot === 3
        animationOnItsWay = slot === 3 ? undefined : 0
        draw(slot)
      }
    }

    drawFrame([1, 3])
    nowMs += 3000
    drawFrame([1, 3])
    drawFrame([3, 1])
    drawFrame([3, 1])

    expect(waits).toEqual([true])
  })

  test('says so when the level is gone, or some of its images are', async () => {
    const background = { asset: 'sheets/gone.webp', width: 10, height: 10 }

    const stopsWith = async (answer: (url: string) => Response) => {
      let stops = 0
      const get = (url: string) => Promise.resolve(answer(url))
      const art = brawltomeArtOver({ ...standIn().behind, onStoppedShort: () => stops++ }, { ...options, fetch: get })

      await art.preload?.(timeline, new AbortController().signal)

      return stops
    }

    const gone = () => new Response('', { status: 404 })

    expect(await stopsWith(okMapFile)).toBe(0)
    expect(await stopsWith(gone)).toBe(1)

    replay.manifest.background = background

    expect(await stopsWith((url) => (url.endsWith('.webp') ? gone() : okMapFile()))).toBe(1)
  })

  test('says when the rest of the art stopped short', async () => {
    let stops = 0

    await loadedOver({ ...standIn().behind, onStoppedShort: () => stops++ })
    await finishLoading(new Error('sheet 7 is gone'))

    expect(stops).toBe(1)
  })

  test('says nothing of a load that a match left behind', async () => {
    let stops = 0

    await loadedOver({ ...standIn().behind, onStoppedShort: () => stops++ })
    await finishLoading(new DOMException('aborted', 'AbortError'))

    expect(stops).toBe(0)
  })

  test('says nothing of a step the art was never drawn for', async () => {
    const { stoodIn, behind } = standIn()
    const art = await loadedOver(behind)
    const legend = replay.players.get('1')

    if (legend) {
      legend.animations = packOf([0])
    }

    art.drawPlayer(ctx(), playerDrawing())
    animationOnItsWay = 1
    await finishLoading()
    art.drawPlayer(ctx(), playerDrawing({ animation: idle }))

    expect(drawnPlayers.at(-1)?.pose.animationIndex).toBe(0)
    expect(stoodIn).toEqual([])
  })

  test('a picture of a moment says when a sheet is on its way, and leaves the player out meanwhile', async () => {
    const { drawn, stoodIn, behind } = standIn()
    const art = await loadedOver(behind)
    const stills = art.forStills

    isPlayerDrawn = false
    isObjectDrawn = false

    expect(stills?.drawPlayer(ctx(), playerDrawing())).toBe(false)
    expect(stills?.drawObject?.(ctx(), objectDrawing)).toBe(false)
    expect(drawn).toEqual([])

    await finishLoading()

    // art that never comes is a picture that is as whole as it gets
    expect(stills?.drawPlayer(ctx(), playerDrawing())).toBe(true)
    expect(stills?.drawObject?.(ctx(), objectDrawing)).toBe(true)
    expect(stoodIn).toEqual([])
  })

  test('a picture of a moment fades nothing and leaves the match that plays as it was', async () => {
    const { drawn, behind } = standIn()
    const art = await loadedOver(behind)

    expect(art.forStills?.drawPlayer(ctx(), playerDrawing())).toBe(true)
    expect(drawn).toEqual([])
    expect(fades).toEqual([])

    // the match itself has not shown this player's art yet, so its own fade still starts from the portrait
    nowMs += 400
    art.takeOver?.()
    art.drawPlayer(ctx(), playerDrawing())

    expect(fades).toEqual([1])
  })

  test('holds the pose it drew last for a step whose sheet is not there, where the player is now', async () => {
    const { drawn, behind } = standIn()
    const art = await loadedOver(behind)

    art.takeOver?.()
    art.drawPlayer(ctx(), playerDrawing())
    nowMs += 400
    animationOnItsWay = 1

    expect(art.drawPlayer(ctx(), playerDrawing({ animation: idle, x: 300 }))).toBe(true)

    const held = drawnPlayers.at(-1)?.pose

    expect([held?.animationIndex, held?.frame, held?.x]).toEqual([0, 2, 300])
    expect(drawn).toHaveLength(1)
  })

  test('keeps the portrait of a player whose art failed or was never drawn, and says who', async () => {
    const { drawn, stoodIn, behind } = standIn()
    const art = await loadedOver(behind)

    expect(art.drawPlayer(ctx(), playerDrawing({ slot: 2 }))).toBe(true)
    expect(art.drawPlayer(ctx(), playerDrawing({ slot: 7 }))).toBe(true)
    expect(drawn.map((portrait) => portrait.slot)).toEqual([2, 7])
    expect(stoodIn).toEqual([2, 7])
  })

  test('a second match starts with its players on their portraits again', async () => {
    const { drawn, behind } = standIn()
    const art = await loadedOver(behind)

    art.takeOver?.()
    art.drawPlayer(ctx(), playerDrawing())
    nowMs += 400
    await art.preload?.(timeline, new AbortController().signal)
    art.takeOver?.()
    animationOnItsWay = 1
    art.drawPlayer(ctx(), playerDrawing({ animation: idle }))

    expect(drawnPlayers).toHaveLength(1)
    expect(drawn).toHaveLength(2)
  })

  test('plays on past an object whose sheet is not there yet', async () => {
    const art = await loadedOver(standIn().behind)

    isObjectDrawn = false

    expect(art.drawObject?.(ctx(), objectDrawing)).toBe(true)
  })
})

describe('drawObject', () => {
  test("draws a companion in the level's colour", async () => {
    const art = await loadedArt()
    const tint = { multiply: [0.5, 0.5, 0.5] as [number, number, number], add: [1, 2, 3] as [number, number, number] }

    art.drawObject?.(contextAt([1, 0, 0, 1, 0, 0]), { ...objectDrawing, tint })

    expect(drawnObjects[0]?.pose.tint).toEqual(tint)
  })

  test('draws with the look the timeline object carries, where the timeline has no objectLooks', async () => {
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

  test('leaves out objects when the match has no object art', async () => {
    replay = fakeReplay()
    replay.objects = undefined

    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    expect(art.drawObject?.(ctx, objectDrawing)).not.toBe(false)
    expect(drawnObjects).toHaveLength(0)
  })
})

describe('drawSidekick', () => {
  const sidekick = (over: Partial<SidekickDrawing> = {}): SidekickDrawing => ({
    slot: 1,
    color: '#ff0000',
    state: 'carrying',
    stepsInState: 0,
    animation: { index: 9, class: 'a__AnimationRobot', name: 'RespawnCarry', frame: 3 },
    file: 'Animation_Robot.swf',
    className: 'a__AnimationRobot',
    look: { index: 4, look: { customArt: [], colorSwaps: [] } },
    matrix: [-1, 0, 0, 1, 100, 50],
    tint: undefined,
    scale: 0.5,
    step: 10,
    ...over,
  })

  const ctx = () => contextAt([1, 0, 0, 1, 0, 0])
  const posesDrawn = () => drawnObjects.map(({ pose }) => pose)

  test('draws it in its skin and in the colour of the level', async () => {
    const art = await loadedArt()
    const tint = { multiply: [0.5, 0.5, 0.5] as [number, number, number], add: [1, 2, 3] as [number, number, number] }

    expect(art.drawSidekick?.(ctx(), sidekick({ state: 'waiting', tint }))).toBe(true)

    expect(posesDrawn()).toMatchObject([
      { animationIndex: 1, look: '4', frame: 3, matrix: [-1, 0, 0, 1, 100, 50], tint, alpha: 1 },
    ])
  })

  test('hangs a trail over and one under the one that flies across, from its second step', async () => {
    const art = await loadedArt()

    art.drawSidekick?.(ctx(), sidekick({ state: 'passing', stepsInState: 0 }))
    expect(posesDrawn().map((pose) => pose.animationIndex)).toEqual([1])

    drawnObjects.length = 0
    art.drawSidekick?.(ctx(), sidekick({ state: 'passing', stepsInState: 7 }))

    expect(posesDrawn().map((pose) => pose.animationIndex)).toEqual([7, 1, 6])
    // six steps of 0.384 frames in, and turned with the sidekick
    expect(posesDrawn()[0]).toMatchObject({ frame: 2, look: '-', matrix: [-1, 0, 0, 1, 102.2, -158.3] })
  })

  test('has no trails while it does anything else', async () => {
    const art = await loadedArt()

    for (const state of ['waiting', 'coming', 'carrying', 'dropping'] as const) {
      art.drawSidekick?.(ctx(), sidekick({ state, stepsInState: 7 }))
    }

    expect(posesDrawn().map((pose) => pose.animationIndex)).toEqual([1, 1, 1, 1])
  })

  // measured in the game: twelve frames in 32 steps, then from the first again
  test('starts the trails over as the game does', async () => {
    replay.objects = { ...replay.objects, animations: { ...packOf([1, 6, 7]), frameCount: () => 12 } }

    const art = await loadedArt()

    for (const stepsInState of [1, 32, 33]) {
      art.drawSidekick?.(ctx(), sidekick({ state: 'passing', stepsInState }))
    }

    const trails = posesDrawn().filter((pose) => pose.animationIndex === 6)

    expect(trails.map((pose) => pose.frame)).toEqual([0, 11, 0])
  })

  test('asks for the first frame of a trail that is still on its way', async () => {
    replay.objects = { ...replay.objects, animations: packOf([1]) }

    const art = await loadedArt()

    art.drawSidekick?.(ctx(), sidekick({ state: 'passing', stepsInState: 7 }))

    expect(posesDrawn().map((pose) => pose.frame)).toEqual([0, 3, 0])
  })

  test('flies without its trails in a match drawn before they were', async () => {
    replay.manifest.sidekickTrails = undefined

    const art = await loadedArt()

    art.drawSidekick?.(ctx(), sidekick({ state: 'passing', stepsInState: 7 }))

    expect(posesDrawn().map((pose) => pose.animationIndex)).toEqual([1])
  })

  test('is left out of a match drawn before its art was, and holds no clock', async () => {
    replay.manifest.objectAnimations = [['a__AnimationWeaponHammer', 'Thrown']]

    const art = await loadedArt()

    expect(art.drawSidekick?.(ctx(), sidekick())).toBe(true)
    expect(drawnObjects).toHaveLength(0)
  })

  test('never holds the clock of a match that plays over a stand-in', async () => {
    const behind = { art: { drawPlayer: () => {} }, onStoodIn: () => {} }
    const art = brawltomeArtOver(behind, { ...options, fetch: fetchOf(okMapFile).get })

    await art.preload?.(timeline, new AbortController().signal)
    isObjectDrawn = false

    expect(art.drawSidekick?.(ctx(), sidekick())).toBe(true)
  })

  test('holds the clock while its art is on its way, and is left out once it can no longer come', async () => {
    const art = await loadedArt()

    isObjectDrawn = false
    expect(art.drawSidekick?.(ctx(), sidekick())).toBe(false)

    await finishLoading()
    expect(art.drawSidekick?.(ctx(), sidekick())).toBe(true)
  })
})

describe('the bubble', () => {
  const bubble = { slot: 1, color: '#ff0000', x: 10, y: 20, radius: 165, angle: 0, alpha: 1, scale: 0.5 }

  test('draws the game’s own bubble art over the player, and nothing under them', async () => {
    const art = await loadedArt()
    const under = contextAt([1, 0, 0, 1, 0, 0])

    art.drawBubble?.(under, bubble)
    art.drawBubbleCover?.(contextAt([1, 0, 0, 1, 0, 0]), bubble)

    expect(arcsOf(under)).toEqual([])
    expect(drawnObjects).toHaveLength(1)
    expect(drawnObjects[0].pose.animationIndex).toBe(5)
    expect(new Set(readyLooks)).toEqual(new Set([drawnObjects[0].pose.look]))
  })

  test('draws a ring under the player when the export has no bubble art', async () => {
    replay = fakeReplay()
    replay.manifest.offscreenBubble = undefined

    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    art.drawBubble?.(ctx, bubble)
    art.drawBubbleCover?.(ctx, bubble)

    expect(drawnObjects).toHaveLength(0)
    expect(arcsOf(ctx)).toEqual([[10, 20]])
  })

  test('draws a ring under the player while the bubble’s own art has not arrived', async () => {
    const art = await loadedArt()
    const ctx = contextAt([1, 0, 0, 1, 0, 0])

    isObjectDrawn = false
    art.drawBubble?.(ctx, bubble)
    art.drawBubbleCover?.(ctx, bubble)

    expect(drawnObjects).toHaveLength(0)
    expect(arcsOf(ctx)).toEqual([[10, 20]])
  })
})

describe('subscribe', () => {
  test('asks for one redraw a frame, however many files arrive in it', async () => {
    let redraws = 0
    const fetcher = fetchOf(okMapFile)
    const art = brawltomeArt({ ...options, fetch: fetcher.get })

    art.subscribe?.(() => {
      redraws++
    })

    onProgressCalls = 6
    await art.preload?.(timeline, new AbortController().signal)

    expect(waitingFrames).toHaveLength(1)

    runFrame()

    expect(redraws).toBe(1)
  })

  test('asks again on the next frame, and stops once the viewer unsubscribes', async () => {
    let redraws = 0
    const fetcher = fetchOf(okMapFile)
    const art = brawltomeArt({ ...options, fetch: fetcher.get })

    const stop = art.subscribe?.(() => {
      redraws++
    })

    onProgressCalls = 2
    await art.preload?.(timeline, new AbortController().signal)
    runFrame()

    await finishLoading()
    runFrame()

    expect(redraws).toBe(2)

    stop?.()
    await finishLoading()
    runFrame()

    expect(redraws).toBe(2)
  })

  test('reports the loader’s progress to the page as it comes', async () => {
    const seen: number[] = []
    const fetcher = fetchOf(okMapFile)
    const art = brawltomeArt({ ...options, fetch: fetcher.get, onProgress: (step) => seen.push(step.loaded) })

    onProgressCalls = 3
    await art.preload?.(timeline, new AbortController().signal)

    expect(seen).toEqual([0, 1, 2])
  })
})
