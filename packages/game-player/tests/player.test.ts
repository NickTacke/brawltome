import { afterAll, afterEach, beforeAll, beforeEach, expect, mock, spyOn, test } from 'bun:test'
import type { ArtAdapter, OnDemandArt } from '@brawltome/match-drawing'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { Stepped } from '../src/game/messages'
import { createSharedGame } from '../src/game/shared-game'
import { DEFAULT_KEYS } from '../src/input/buttons'
import type { GameArt } from '../src/picture/game-art'
import { createLookReader } from '../src/picture/match-of-look'
import type { PlayerEvents, PlayerSettings } from '../src/player/player'
import { Player } from '../src/player/player'
import { FakeWorker } from './support/fake-worker'
import { attack, lookAt, momentAt } from './support/look'

const names = {
  cameraBounds: { x: 0, y: 0, width: 9, height: 9 },
  animations: [],
  objectAnimations: [],
  objectLooks: [],
  bytes: {},
}

const nativeFetch = globalThis.fetch
let worker: FakeWorker
let settings: PlayerSettings
let events: { [Name in keyof PlayerEvents]: ReturnType<typeof mock> }
let loadWeapon: ReturnType<typeof mock<GameArt['loadWeapon']>>
let loadMatches: ReturnType<typeof mock<GameArt['loadMatches']>>
let loadRest: ReturnType<typeof mock<GameArt['loadRest']>>
let players: Player[]
let comeIntoView: () => void

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://site.test/' })
  Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true })

  Object.assign(globalThis, {
    IntersectionObserver: class {
      observe = () => {}
      disconnect = () => {}

      constructor(see: (entries: Array<{ isIntersecting: boolean }>) => void) {
        comeIntoView = () => see([{ isIntersecting: true }])
      }
    },
  })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
  globalThis.fetch = nativeFetch
})

const comboOf = (id: string) => ({
  id,
  weapon: 'Sword',
  damage: 0,
  inputs: [],
  moves: [],
  trueAt: [],
  presses: [],
  looks: [lookAt({ step: 1 })],
})

const serve = (answering: (id: string) => Promise<Response>) => {
  Object.assign(globalThis, { fetch: (url: string) => answering(url.replaceAll(/^.*\/|\.json$/g, '')) })
}

beforeEach(() => {
  worker = new FakeWorker()
  players = []
  loadWeapon = mock(async () => {})
  loadRest = mock(async () => {})
  loadMatches = mock(async () => {})
  settings = { keys: DEFAULT_KEYS, isNeutralFirst: true, speed: 1, weapon: 'Sword', damage: 0, opponent: 'stands' }

  events = {
    onState: mock(),
    onLoaded: mock(),
    onShown: mock(),
    onLit: mock(),
    onVerdict: mock(),
    onNextTry: mock(),
    onString: mock(),
    onError: mock(),
  }

  serve(async (id) => Response.json(comboOf(id)))
})

afterEach(() => {
  for (const player of players) {
    player.stop()
  }
})

function open(comboId?: string, preloading?: Promise<void>, isAfterAnother = false) {
  const noArt: ArtAdapter & OnDemandArt = { drawPlayer: () => true, loadAnimations: async () => {} }
  const reader = createLookReader(names, [])
  const art: GameArt = { art: noArt, reader, loadMatches, loadWeapon, loadRest }
  const leave = mock()
  const preload = mock()
  const game = createSharedGame('http://game.test/', () => worker)

  const page = {
    address: 'http://game.test/',
    game,
    art: () => Promise.resolve(art),
    preload,
    finishPreload: () => preloading ?? Promise.resolve(),
    loadedPercent: game.loadedPercent,
    leave,
  }

  const player = new Player(document.createElement('canvas'), {
    page,
    comboId,
    isAfterAnother,
    isPreloaded: () => preloading !== undefined,
    settings: () => settings,
    events,
  })

  players.push(player)

  return { player, leave, preload }
}

const lastState = () => events.onState.mock.lastCall?.[0]

async function openPlaying() {
  const { player } = open()

  player.play()
  await Bun.sleep(1)
  worker.answer({ kind: 'ready' })
  expect(lastState()).toBe('playing')

  return player
}

test('a click waits for the files that are already on their way, unless they left again', async () => {
  const files = Promise.withResolvers<void>()
  const { player, preload } = open(undefined, files.promise)

  player.play()
  await Bun.sleep(1)
  expect(preload).toHaveBeenCalledTimes(1)
  expect(worker.asked).toEqual([])

  player.leave()
  files.resolve()
  await Bun.sleep(1)
  expect(worker.asked).toEqual([])

  player.play()
  await Bun.sleep(1)
  expect(worker.kinds()).toEqual(['open'])
})

test('the combo stands still while the game loads, and goes on when they leave', async () => {
  const lit = () => events.onLit.mock.lastCall?.[0]
  const { player } = open('pressed')

  // of one step, so its input is lit whenever it moves
  serve(async (id) => Response.json({ ...comboOf(id), presses: [{ at: 0, until: 2, buttons: 1 }] }))
  comeIntoView()
  await Bun.sleep(60)
  expect(lit()).toEqual([0])

  player.play()
  await Bun.sleep(60)
  expect(lit()).toEqual([])

  worker.answer({ kind: 'loading', percent: 40 })
  await Bun.sleep(60)
  worker.answer({ kind: 'loading', percent: 70 })
  await Bun.sleep(60)
  expect(events.onLoaded.mock.calls).toEqual([[40], [70]])
  expect(lit()).toEqual([])

  player.leave()
  await Bun.sleep(60)
  expect(lit()).toEqual([0])
})

test('the recording and its lit keys follow the speed, also when it changes', async () => {
  const lit = () => events.onLit.mock.lastCall?.[0]
  const stepMs = 16
  // the next picture is drawn when the test says so
  let draw: FrameRequestCallback = () => {}

  const nextPicture = spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    draw = callback

    return 0
  })

  const looks = Array.from({ length: 60 }, (_, step) => lookAt({ step }))

  serve(async (id) => Response.json({ ...comboOf(id), looks, presses: [{ at: 10, until: 13, buttons: 1 }] }))
  settings = { ...settings, speed: 0.5 }
  open('pressed')
  comeIntoView()
  await Bun.sleep(1)

  draw(0)
  draw(18 * stepMs)
  expect(lit()).toEqual([])

  draw(21 * stepMs)
  expect(lit()).toEqual([0])

  settings = { ...settings, speed: 1 }
  draw(31 * stepMs)
  expect(lit()).toEqual([])
  nextPicture.mockRestore()
})

test('the combo after another is only shown once its art is in, and the first one at once', async () => {
  const art = Promise.withResolvers<void>()

  loadMatches.mockReturnValue(art.promise)
  open('first')
  comeIntoView()
  await Bun.sleep(1)
  expect(events.onShown).toHaveBeenCalledTimes(1)

  open('next', undefined, true)
  comeIntoView()
  const { player: skipped } = open('skipped', undefined, true)

  comeIntoView()
  await Bun.sleep(1)
  expect(events.onShown).toHaveBeenCalledTimes(1)

  skipped.stop()
  players = players.filter((player) => player !== skipped)
  art.resolve()
  await Bun.sleep(1)
  expect(events.onShown).toHaveBeenCalledTimes(2)
  expect(events.onShown.mock.lastCall?.[0]).toMatchObject({ id: 'next' })
})

test('what they did of the combo is lit, until they leave', async () => {
  const { player } = open('inputs')

  serve(async (id) => Response.json({ ...comboOf(id), inputs: ['dlight', 'jump', 'sair'], moves: ['dlight', 'sair'] }))
  player.play()
  await Bun.sleep(1)
  worker.answer({ kind: 'ready' })

  worker.answer({
    kind: 'stepped',
    moment: momentAt(1),
    strings: [],
    events: [attack(1, 'SwordDown'), { step: 2, type: 'jump', player: 1 }],
    presses: [],
    turn: worker.turn(),
    at: null,
    owed: 0,
  })

  expect(events.onLit).toHaveBeenLastCalledWith([0, 1])

  player.leave()
  expect(events.onLit).toHaveBeenLastCalledWith([])
})

test("a miss is judged by the windows of the combo's file", async () => {
  const { player } = open('measured')

  serve(async (id) =>
    Response.json({
      ...comboOf(id),
      inputs: ['dlight', 'jump', 'sair'],
      moves: ['dlight', 'sair'],
      windows: [[{ after: [], first: 4, last: 6 }], [{ after: [4], first: 4, last: 8 }]],
    }),
  )

  player.play()
  await Bun.sleep(1)
  worker.answer({ kind: 'ready' })

  const dlight = { at: 9, lastAt: 9, move: 'dlight', isTrue: true, freeSteps: 0 }

  const stepped: Stepped = {
    kind: 'stepped',
    moment: momentAt(9),
    strings: [{ hits: [dlight], damage: 9, totalDamage: 9 }],
    events: [attack(2, 'SwordDown')],
    presses: [{ step: 8, buttons: ['jump'], held: ['jump'] }],
    turn: worker.turn(),
    at: null,
    owed: 0,
  }

  worker.answer(stepped)
  worker.answer({ ...stepped, moment: momentAt(40), strings: [], events: [], presses: [] })
  expect(events.onVerdict).toHaveBeenLastCalledWith({ kind: 'dropped', text: 'Jump 5 frames early' })
})

test('says how much of the game is in from the click on, also what came in before it', async () => {
  const { player } = open()

  player.play()
  await Bun.sleep(1)
  worker.answer({ kind: 'loading', percent: 40 })
  player.leave()
  expect(events.onLoaded).not.toHaveBeenCalled()

  player.play()
  expect(events.onLoaded.mock.calls).toEqual([[40]])
})

test('a combo that fails says so at once, and leaves the next click alone', async () => {
  const files = Promise.withResolvers<void>()
  const { player } = open('gone', files.promise)

  serve(async () => new Response(null, { status: 503 }))
  player.play()
  await Bun.sleep(1)
  expect(lastState()).toBe('failed')

  serve(async (id) => Response.json(comboOf(id)))
  player.play()
  await Bun.sleep(1)
  files.resolve()
  await Bun.sleep(1)
  expect(lastState()).toBe('loading')
  expect(worker.kinds()).toEqual(['open'])
})

test('a player that is gone preloads nothing', async () => {
  const { player, preload } = open(undefined, Promise.resolve())

  player.play()
  player.stop()
  await Bun.sleep(1)
  expect(preload).not.toHaveBeenCalled()
})

test("a weapon whose art doesn't load is told of, and the game goes on", async () => {
  const player = await openPlaying()

  loadWeapon.mockRejectedValueOnce(new Error('load hammer: 503'))
  settings = { ...settings, weapon: 'Hammer' }
  player.applySettings()
  await Bun.sleep(1)

  expect(events.onError.mock.calls).toEqual([[new Error('load hammer: 503')]])
  expect(lastState()).toBe('playing')
  expect(worker.kinds()).toEqual(['open', 'setup'])

  player.applySettings()
  await Bun.sleep(1)
  expect(worker.asked.at(-1)).toMatchObject({ kind: 'setup', setup: { weapon: 'Hammer' } })
})

test('the rest of the art comes in once they play, and play goes on without it', async () => {
  const { player } = open()

  loadRest.mockRejectedValueOnce(new Error('load effect: 503'))
  player.play()
  await Bun.sleep(1)
  expect(loadRest).not.toHaveBeenCalled()

  worker.answer({ kind: 'ready' })
  await Bun.sleep(1)
  expect(events.onError.mock.calls).toEqual([[new Error('load effect: 503')]])
  expect(lastState()).toBe('playing')
})

test('a weapon picked while the game loads that fails is told of too', async () => {
  const { player } = open()

  loadWeapon.mockImplementationOnce(async () => {
    settings = { ...settings, weapon: 'Hammer' }
  })

  loadWeapon.mockRejectedValueOnce(new Error('load hammer: 503'))
  player.play()
  await Bun.sleep(1)
  worker.answer({ kind: 'ready' })

  expect(events.onError).toHaveBeenCalledTimes(1)
  expect(lastState()).toBe('playing')
})

test('a combo that does not load is told of once, and the next click tries again', async () => {
  const { player } = open('gone')

  serve(async () => new Response(null, { status: 404 }))
  player.play()
  await Bun.sleep(1)

  expect(events.onError).toHaveBeenCalledTimes(1)
  expect(lastState()).toBe('failed')

  serve(async (id) => Response.json(comboOf(id)))
  player.play()
  await Bun.sleep(1)
  worker.answer({ kind: 'ready' })
  expect(lastState()).toBe('playing')
})

test('a watched combo that does not load says so, and shows once it did', async () => {
  const { player } = open('gone', undefined, true)

  serve(async () => new Response(null, { status: 503 }))
  comeIntoView()
  await Bun.sleep(1)
  expect(events.onError).toHaveBeenCalledTimes(1)
  expect(lastState()).toBe('failed')

  // without a click to play, as on a phone
  serve(async (id) => Response.json(comboOf(id)))
  player.lookAgain()
  await Bun.sleep(1)
  expect(events.onShown).toHaveBeenCalledTimes(1)
  expect(lastState()).toBe('watching')
  expect(worker.asked).toEqual([])
})

test('a watched combo that did not load is tried again when it comes back into view', async () => {
  open('gone')
  serve(async () => new Response(null, { status: 503 }))
  comeIntoView()
  await Bun.sleep(1)

  serve(async (id) => Response.json(comboOf(id)))
  comeIntoView()
  await Bun.sleep(1)
  expect(lastState()).toBe('watching')
})

test('a player that stopped leaves the page and says nothing of what comes in late', async () => {
  const late = Promise.withResolvers<Response>()
  const { player, leave } = open('slow')

  serve(() => late.promise)
  player.play()
  player.stop()
  players = []
  late.resolve(Response.json(comboOf('slow')))
  await Bun.sleep(1)

  expect(leave).toHaveBeenCalledTimes(1)
  expect(events.onShown).not.toHaveBeenCalled()
  expect(events.onError).not.toHaveBeenCalled()
  expect(lastState()).toBe('watching')
})

test('a crash of the game is told of, and it goes on', async () => {
  await openPlaying()

  worker.answer({ kind: 'crashed', error: 'the game crashed: unreachable', turn: worker.turn() })

  expect(events.onError).toHaveBeenCalledTimes(1)
  expect(lastState()).toBe('playing')
})
