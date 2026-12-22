import { describe, expect, test } from 'bun:test'
import type { OlderReplay } from '../src/older-replays'
import { OlderReplays } from '../src/older-replays'

// a replay that plays until it is told to end
function heldReplay(name: string, log: string[]) {
  const { promise, resolve } = Promise.withResolvers<void>()

  const replay: OlderReplay = {
    play: async () => {
      log.push(`play ${name}`)
      await promise
    },
    giveBack: async () => {
      log.push(`give back ${name}`)
    },
  }

  return { replay, end: resolve }
}

describe('the queue of older replays', () => {
  test('plays them one at a time, in order', async () => {
    const log: string[] = []
    const queue = new OlderReplays(1, 10)
    const first = heldReplay('a', log)
    const second = heldReplay('b', log)

    await queue.add(first.replay)
    await queue.add(second.replay)
    expect(log).toEqual(['play a'])

    first.end()
    await Bun.sleep(1)
    expect(log).toEqual(['play a', 'play b'])
  })

  test('a replay past the most that may wait gets its place once another starts', async () => {
    const log: string[] = []
    const queue = new OlderReplays(1, 1)
    const [first, second, third] = ['a', 'b', 'c'].map((name) => heldReplay(name, log))
    let isTaken = false

    await queue.add(first.replay)
    await queue.add(second.replay)

    const added = queue.add(third.replay).then(() => {
      isTaken = true
    })

    await Bun.sleep(1)
    expect(isTaken).toBe(false)

    first.end()
    await added
    expect(log).toEqual(['play a', 'play b'])
  })

  test('a replay that fails doesn’t stop the ones behind it', async () => {
    const log: string[] = []
    const queue = new OlderReplays(1, 10)
    const next = heldReplay('b', log)

    await queue.add({ play: () => Promise.reject(new Error('the api is down')), giveBack: async () => undefined })
    await queue.add(next.replay)
    await Bun.sleep(1)

    expect(log).toEqual(['play b'])
  })

  test('stopping gives back what waits, also a replay that still waited for room', async () => {
    const log: string[] = []
    const queue = new OlderReplays(1, 1)
    const [first, second, third] = ['a', 'b', 'c'].map((name) => heldReplay(name, log))

    await queue.add(first.replay)
    await queue.add(second.replay)

    const added = queue.add(third.replay)
    const stopped = queue.stop()

    first.end()
    await Promise.all([added, stopped])

    expect(log.toSorted()).toEqual(['give back b', 'give back c', 'play a'])
  })
})
