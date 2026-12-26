import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import type { StringSoFar } from '@brawltome/game-core'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { Tried } from '../src/combo/attempt'
import type { Stepped } from '../src/game/messages'
import { createSharedGame } from '../src/game/shared-game'
import { DEFAULT_KEYS } from '../src/input/buttons'
import { createLookReader } from '../src/picture/match-of-look'
import type { LivePlay } from '../src/player/live-play'
import { startLivePlay } from '../src/player/live-play'
import { FakeWorker } from './support/fake-worker'
import { attack, knockedOut, momentAt } from './support/look'

const names = {
  cameraBounds: { x: 0, y: 0, width: 9, height: 9 },
  animations: [],
  objectAnimations: [],
  objectLooks: [],
  bytes: {},
}

const reader = createLookReader(names, [
  { slot: 1, name: 'One' },
  { slot: 2, name: 'Two' },
])

const dlight = { at: 9, lastAt: 9, move: 'dlight', isTrue: true, freeSteps: 0 }
const landed: StringSoFar = { hits: [dlight], damage: 9, totalDamage: 9 }
let worker: FakeWorker
let live: LivePlay

const events = {
  onReady: mock(),
  onString: mock(),
  onDone: mock(),
  onVerdict: mock(),
  onStartOver: mock(),
  onStarted: mock(),
  onLeft: mock(),
}

const errors = { onCrashed: mock(), onFailed: mock() }

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://site.test/' })
  Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

const answerWith = (at: number | null, strings: StringSoFar[] = [], moment = momentAt(9)): Stepped => ({
  kind: 'stepped',
  moment,
  strings,
  events: [],
  presses: [],
  turn: worker.turn(),
  at,
  owed: 0,
})

function begin(tried: Tried, exercise?: { stillMs: number }): LivePlay {
  const begun = startLivePlay({
    game: createSharedGame('http://game.test/', () => worker),
    reader,
    setup: { weapon: 'Sword', damage: 0, opponent: 'stands' },
    tried,
    exercise,
    input: () => ({ keys: DEFAULT_KEYS, isNeutralFirst: true }),
    ...events,
    ...errors,
  })

  worker.answer({ kind: 'ready' })
  worker.answer(answerWith(null))

  return begun
}

beforeEach(() => {
  for (const event of Object.values({ ...events, ...errors })) {
    event.mockClear()
  }

  worker = new FakeWorker()

  live = begin({ inputs: ['dlight'], moves: ['dlight'] })
})

afterEach(() => live.leave())

const tap = (code: string) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}

test('a press goes along with the next picture, also when the game has not answered the one before', () => {
  live.picture(100, 1)
  tap('KeyJ')
  live.picture(116, 1)
  expect(worker.asked.at(-1)).toMatchObject({ at: 116, held: { tapped: ['light'] } })
})

test('a game that is slower still gets everything pressed meanwhile once it answers', () => {
  live.picture(84, 1)
  live.picture(100, 1)
  tap('KeyJ')
  live.picture(116, 1)
  tap('Space')
  live.picture(132, 1)
  expect(worker.kinds().filter((kind) => kind === 'picture')).toHaveLength(2)

  worker.answer(answerWith(100))
  live.picture(148, 1)
  expect(worker.asked.at(-1)).toMatchObject({ at: 148, held: { buttons: [], tapped: ['light', 'jump'] } })
})

test('what was hit before a start over is no part of the next try', () => {
  live.picture(100, 1)

  const late = answerWith(100, [landed])

  live.startOver()
  worker.answer(late)
  expect(events.onVerdict).not.toHaveBeenCalled()

  worker.answer(answerWith(null))
  live.picture(116, 1)
  worker.answer(answerWith(116, [landed]))
  expect(events.onVerdict).toHaveBeenCalledWith({ kind: 'landed', text: 'Landed' })
})

test('the presses the game had are judged by the windows of the combo', () => {
  live.leave()
  worker = new FakeWorker()

  live = begin({
    inputs: ['dlight', 'jump', 'sair'],
    moves: ['dlight', 'sair'],
    windows: [[{ after: [], first: 4, last: 6 }], [{ after: [4], first: 4, last: 8 }]],
  })

  live.picture(100, 1)

  worker.answer({
    ...answerWith(100, [landed], momentAt(10)),
    events: [attack(2, 'SwordDown')],
    presses: [
      { step: 2, buttons: ['light'], held: ['down', 'light'] },
      { step: 10, buttons: ['jump'], held: ['right', 'jump'] },
    ],
  })

  expect(events.onVerdict).not.toHaveBeenCalled()

  // they have been free for long enough
  live.picture(116, 1)
  worker.answer(answerWith(116, [], momentAt(40)))
  expect(events.onVerdict).toHaveBeenCalledWith({ kind: 'dropped', text: 'Jump 3 frames early' })
})

test('what they did of the combo counts from every start over', () => {
  live.picture(100, 1)
  worker.answer({ ...answerWith(100), events: [attack(9, 'SwordDown')] })
  expect(events.onDone).toHaveBeenLastCalledWith(1)

  live.startOver()
  worker.answer(answerWith(null))
  expect(events.onDone).toHaveBeenLastCalledWith(0)
})

test('a knockout ends a try at a combo, but not free play', () => {
  const knockOut = (play: LivePlay) => {
    const now = performance.now()

    play.picture(now, 1)
    worker.answer(answerWith(now, [], momentAt(10, knockedOut)))
    play.picture(now + 5000, 1)
  }

  knockOut(live)
  expect(events.onStartOver).toHaveBeenCalledTimes(1)
  expect(worker.kinds().at(-1)).toBe('reset')

  live.leave()
  worker = new FakeWorker()
  live = begin({ inputs: [], moves: [] })
  events.onStartOver.mockClear()

  knockOut(live)
  expect(events.onStartOver).not.toHaveBeenCalled()
  expect(worker.kinds().at(-1)).toBe('picture')
})

describe('at half the speed', () => {
  let clock: ReturnType<typeof spyOn<Performance, 'now'>>

  beforeEach(() => {
    clock = spyOn(performance, 'now')
  })

  afterEach(() => clock.mockRestore())

  // the page's next picture, and the answer of the game to it
  const pictureAt = (nowMs: number, answer: Partial<Stepped> = {}) => {
    clock.mockReturnValue(nowMs)
    live.picture(nowMs, 0.5)

    if (worker.kinds().at(-1) === 'picture') {
      worker.answer({ ...answerWith(nowMs), ...answer })
    }
  }

  test('what went wrong stays as long as at the whole speed', () => {
    live.leave()
    worker = new FakeWorker()
    live = begin({ inputs: ['dlight', 'jump', 'sair'], moves: ['dlight', 'sair'] })

    tap('KeyJ')
    pictureAt(1000, { strings: [landed] })
    pictureAt(3400, { moment: momentAt(40) })
    expect(events.onVerdict).toHaveBeenCalledTimes(1)

    pictureAt(4290)
    expect(events.onStartOver).not.toHaveBeenCalled()

    pictureAt(4310)
    expect(events.onStartOver).toHaveBeenCalledTimes(1)
  })

  test('nothing pressed takes twice as long to start over', () => {
    tap('KeyJ')
    pictureAt(1000)
    pictureAt(5990)
    expect(events.onStartOver).not.toHaveBeenCalled()

    pictureAt(6010)
    expect(events.onStartOver).toHaveBeenCalledTimes(1)
  })
})

test('weapons on the ground show in free play, not in a try at a combo', () => {
  const matchOf = spyOn(reader, 'matchOf')

  live.picture(100, 1)
  worker.answer(answerWith(100))
  expect(matchOf.mock.lastCall?.[1]).toMatchObject({ hasCrates: false })

  live.leave()
  worker = new FakeWorker()
  live = begin({ inputs: [], moves: [] })
  expect(matchOf.mock.lastCall?.[1]).toMatchObject({ hasCrates: true })
  matchOf.mockRestore()
})

test('another weapon starts over, and another damage or opponent does not', () => {
  live.change({ weapon: 'Sword', damage: 50, opponent: 'dodges out' })
  expect(worker.asked.at(-1)).toMatchObject({ kind: 'change', setup: { damage: 50, opponent: 'dodges out' } })
  expect(events.onStartOver).not.toHaveBeenCalled()

  live.picture(100, 1)
  expect(worker.kinds().at(-1)).toBe('picture')
  worker.answer(answerWith(100, [landed]))
  expect(events.onString).toHaveBeenCalledTimes(1)

  live.change({ weapon: 'Hammer', damage: 50, opponent: 'dodges out' })
  expect(worker.asked.at(-1)).toMatchObject({ kind: 'setup', setup: { weapon: 'Hammer' } })
  expect(events.onStartOver).toHaveBeenCalledTimes(1)
})

test('the next try has started once its first moment is in, not when it is asked for', () => {
  const now = performance.now()

  live.picture(now, 1)
  worker.answer(answerWith(now, [], momentAt(10, knockedOut)))
  events.onStarted.mockClear()

  live.picture(now + 5000, 1)
  expect(events.onStartOver).toHaveBeenCalledTimes(1)
  expect(events.onStarted).not.toHaveBeenCalled()

  worker.answer(answerWith(null))
  expect(events.onStarted).toHaveBeenCalledTimes(1)
})

describe('at an exercise', () => {
  const back = { kind: 'landed', text: 'Back' } as const

  const beginExercise = (stillMs: number) => {
    live.leave()
    worker = new FakeWorker()
    live = begin({ inputs: ['jump'], moves: [] }, { stillMs })
  }

  test('says how a try went, but not one that nobody touched', () => {
    beginExercise(0)
    live.picture(100, 1)
    worker.answer({ ...answerWith(100), verdict: back })
    expect(events.onVerdict).not.toHaveBeenCalled()

    tap('Space')
    live.picture(116, 1)
    worker.answer({ ...answerWith(116), verdict: back })
    expect(events.onVerdict).toHaveBeenCalledWith(back)
  })

  test('a start in mid-air asks for nothing until a press', () => {
    beginExercise(60_000)
    live.picture(performance.now(), 1)
    expect(worker.kinds()).not.toContain('picture')

    tap('Space')
    live.picture(performance.now(), 1)
    expect(worker.asked.at(-1)).toMatchObject({ kind: 'picture', held: { tapped: ['jump'] } })
  })
})

test('a move that has hold of someone is no knockout', () => {
  const now = performance.now()

  live.picture(now, 1)
  worker.answer(answerWith(now, [], momentAt(10, { status: 'held' })))
  live.picture(now + 5000, 1)

  expect(events.onStartOver).not.toHaveBeenCalled()
})

test('a crash is told of, and the try starts over', () => {
  live.picture(100, 1)
  worker.answer({ kind: 'crashed', error: 'unreachable', turn: worker.turn() })

  expect(errors.onCrashed).toHaveBeenCalledTimes(1)
  expect(events.onStartOver).toHaveBeenCalledTimes(1)
  expect(events.onLeft).not.toHaveBeenCalled()
})

test('a player who left hears nothing more and gives the keys back', () => {
  live.leave()
  worker.answer(answerWith(100, [landed]))

  const event = new KeyboardEvent('keydown', { code: 'KeyJ', cancelable: true })

  window.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(false)
  expect(events.onLeft).toHaveBeenCalledTimes(1)
  expect(events.onString).not.toHaveBeenCalled()
})
