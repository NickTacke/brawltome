import { expect, mock, test } from 'bun:test'
import type { Answer, Ask, Setup } from '../src/game/messages'
import type { Holder } from '../src/game/shared-game'
import { createSharedGame } from '../src/game/shared-game'
import { momentAt } from './support/look'

const setup: Setup = { weapon: 'Sword', damage: 0, opponent: 'stands' }

// a worker that writes down what it is asked and answers when a test says so
class FakeWorker extends EventTarget implements Worker {
  onmessage = null
  onmessageerror = null
  onerror = null
  asked: Ask[] = []
  terminate = mock(() => {})

  postMessage(ask: Ask): void {
    this.asked.push(ask)
  }

  answer(data: Answer): void {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}

function open() {
  const workers: FakeWorker[] = []

  const game = createSharedGame('http://game.test/11.00/', () => {
    const worker = new FakeWorker()

    workers.push(worker)

    return worker
  })

  return { game, workers }
}

const holder = () => ({ setup, onReady: mock(), onStep: mock(), onLeft: mock(), onFailed: mock() }) satisfies Holder

const stepped = (turn: number): Answer => ({
  kind: 'stepped',
  moment: momentAt(1),
  strings: [],
  turn,
  at: 0,
  owed: 0,
})

test('two players take turns with one game', () => {
  const { game, workers } = open()
  const [first, second] = [holder(), holder()]
  const firstSession = game.take(first)

  workers[0].answer({ kind: 'ready' })
  expect(first.onReady).toHaveBeenCalledTimes(1)

  game.take(second)
  expect(first.onLeft).toHaveBeenCalledTimes(1)
  expect(second.onReady).toHaveBeenCalledTimes(1)
  expect(workers).toHaveLength(1)

  // what the first one asked for, or still asks for, is nobody's any more
  const askedBefore = workers[0].asked.length

  firstSession.picture(0, { buttons: [], isNeutralFirst: true }, 1)
  firstSession.leave()
  workers[0].answer(stepped(1))
  workers[0].answer(stepped(2))

  expect(workers[0].asked).toHaveLength(askedBefore)
  expect(first.onStep).not.toHaveBeenCalled()
  expect(first.onLeft).toHaveBeenCalledTimes(1)
  expect(second.onStep).toHaveBeenCalledTimes(1)
})

test('a game that is still loading starts with the last setup asked for', () => {
  const { game, workers } = open()
  const session = game.take(holder())

  session.change({ ...setup, damage: 60 })
  session.picture(0, { buttons: [], isNeutralFirst: true }, 1)
  workers[0].answer({ kind: 'ready' })

  expect(workers[0].asked.map(({ kind }) => kind)).toEqual(['open', 'setup'])
  expect(workers[0].asked[1]).toMatchObject({ setup: { damage: 60 } })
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
