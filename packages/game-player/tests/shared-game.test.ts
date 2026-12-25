import { expect, mock, test } from 'bun:test'
import type { Answer, Setup } from '../src/game/messages'
import type { Holder } from '../src/game/shared-game'
import { createSharedGame } from '../src/game/shared-game'
import { FakeWorker } from './support/fake-worker'
import { momentAt } from './support/look'

const setup: Setup = { weapon: 'Sword', damage: 0, opponent: 'stands' }
const nothingHeld = { buttons: [], tapped: [], isNeutralFirst: true }

function open() {
  const workers: FakeWorker[] = []

  const game = createSharedGame('http://game.test/11.00/', () => {
    const worker = new FakeWorker()

    workers.push(worker)

    return worker
  })

  return { game, workers }
}

const holder = () =>
  ({ setup, onReady: mock(), onStep: mock(), onCrashed: mock(), onLeft: mock(), onFailed: mock() }) satisfies Holder

const stepped = (turn: number, at: number | null = 0): Answer => ({
  kind: 'stepped',
  moment: momentAt(1),
  strings: [],
  events: [],
  presses: [],
  turn,
  at,
  owed: 0,
})

test('two players take turns with one game', () => {
  const { game, workers } = open()
  const [first, second] = [holder(), holder()]
  const firstSession = game.take(first)

  workers[0].answer({ kind: 'ready' })
  expect(first.onReady).toHaveBeenCalledTimes(1)

  const turnOfFirst = workers[0].turn()

  game.take(second)
  expect(first.onLeft).toHaveBeenCalledTimes(1)
  expect(second.onReady).toHaveBeenCalledTimes(1)
  expect(workers).toHaveLength(1)

  // what the first one asked for, or still asks for, is nobody's any more
  const askedBefore = workers[0].asked.length

  firstSession.picture(0, nothingHeld, 1)
  firstSession.reset()
  firstSession.leave()
  workers[0].answer(stepped(turnOfFirst))
  workers[0].answer(stepped(workers[0].turn()))

  expect(workers[0].asked).toHaveLength(askedBefore)
  expect(first.onStep).not.toHaveBeenCalled()
  expect(first.onLeft).toHaveBeenCalledTimes(1)
  expect(second.onStep).toHaveBeenCalledTimes(1)
})

test('a game takes one more picture while it is busy, and no third', () => {
  const { game, workers } = open()
  const session = game.take(holder())
  const [worker] = workers

  expect(session.isFree()).toBe(false)
  worker.answer({ kind: 'ready' })
  worker.answer(stepped(worker.turn(), null))

  session.picture(0, nothingHeld, 1)
  expect(session.isFree()).toBe(true)
  session.picture(16, nothingHeld, 1)
  expect(session.isFree()).toBe(false)

  // also when no step was due
  worker.answer({ kind: 'waited', turn: worker.turn() })
  expect(session.isFree()).toBe(true)

  // an answer makes room for one
  session.picture(32, nothingHeld, 1)
  expect(session.isFree()).toBe(false)
})

test('another damage gets no answer, so the game stays free after any number of them', () => {
  const { game, workers } = open()
  const session = game.take(holder())
  const [worker] = workers

  worker.answer({ kind: 'ready' })
  worker.answer(stepped(worker.turn(), null))

  for (const damage of [50, 100, 150]) {
    session.change({ ...setup, damage })
  }

  expect(session.isFree()).toBe(true)
})

test('what comes in from before a start over is dropped', () => {
  const { game, workers } = open()
  const player = holder()
  const session = game.take(player)
  const [worker] = workers

  worker.answer({ kind: 'ready' })
  worker.answer(stepped(worker.turn(), null))
  session.picture(5, nothingHeld, 1)

  const before = worker.turn()

  session.reset()
  session.picture(21, nothingHeld, 1)
  worker.answer(stepped(before, 5))
  expect(player.onStep).toHaveBeenCalledTimes(1)
  // nor does it make room for another picture
  expect(session.isFree()).toBe(false)

  worker.answer(stepped(worker.turn(), null))
  expect(player.onStep).toHaveBeenCalledTimes(2)
})

test('a game that is still loading starts with the last setup asked for', () => {
  const { game, workers } = open()
  const session = game.take(holder())

  session.change({ ...setup, damage: 60 })
  session.picture(0, nothingHeld, 1)
  workers[0].answer({ kind: 'ready' })

  expect(workers[0].kinds()).toEqual(['open', 'setup'])
  expect(workers[0].asked[1]).toMatchObject({ setup: { damage: 60 } })
})

test('a game says how much of it is in, from nothing again after it failed', () => {
  const { game, workers } = open()

  game.load()
  workers[0].answer({ kind: 'loading', percent: 40 })
  expect(game.loadedPercent()).toBe(40)

  workers[0].answer({ kind: 'stopped', error: 'load save.bin: 404' })
  expect(game.loadedPercent()).toBe(0)
})

test('a game that fails tells its player, and the next one loads it again', () => {
  const { game, workers } = open()
  const player = holder()

  game.take(player)
  workers[0].answer({ kind: 'stopped', error: 'load save.bin: 404' })

  expect(player.onFailed).toHaveBeenCalledWith(
    new Error('play the game of http://game.test/11.00/: load save.bin: 404'),
  )

  expect(workers[0].terminate).toHaveBeenCalled()

  game.take(holder())
  expect(workers).toHaveLength(2)
})

test('a game that crashed says so and keeps its player', () => {
  const { game, workers } = open()
  const player = holder()

  game.take(player)
  workers[0].answer({ kind: 'ready' })
  workers[0].answer({ kind: 'crashed', error: 'the game crashed: unreachable', turn: workers[0].turn() })

  expect(player.onCrashed).toHaveBeenCalledWith(
    new Error('play the game of http://game.test/11.00/: the game crashed: unreachable'),
  )

  expect(player.onFailed).not.toHaveBeenCalled()
})

test('a crash is told of when the player started over meanwhile', () => {
  const { game, workers } = open()
  const player = holder()
  const session = game.take(player)

  workers[0].answer({ kind: 'ready' })

  const before = workers[0].turn()

  session.reset()
  session.picture(16, nothingHeld, 1)
  workers[0].answer({ kind: 'crashed', error: 'the game crashed: unreachable', turn: before })

  expect(player.onCrashed).toHaveBeenCalledTimes(1)
  expect(session.isFree()).toBe(false)
})
