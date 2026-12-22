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
    const queue = new OlderReplays(1)
    const first = heldReplay('a', log)
    const second = heldReplay('b', log)

    await queue.add(first.replay)
    await queue.add(second.replay)
    expect(log).toEqual(['play a'])

    first.end()
    await Bun.sleep(1)
    expect(log).toEqual(['play a', 'play b'])
  })

  test('knows whether a replay waits, which one that plays does not', async () => {
    const queue = new OlderReplays(1)
    const [first, second] = ['a', 'b'].map((name) => heldReplay(name, []))

    await queue.add(first.replay)
    expect(queue.hasWaiting()).toBe(false)

    await queue.add(second.replay)
    expect(queue.hasWaiting()).toBe(true)
  })

  test('a replay that fails doesn’t stop the ones behind it', async () => {
    const log: string[] = []
    const queue = new OlderReplays(1)
    const next = heldReplay('b', log)

    await queue.add({ play: () => Promise.reject(new Error('the api is down')), giveBack: async () => undefined })
    await queue.add(next.replay)
    await Bun.sleep(1)

    expect(log).toEqual(['play b'])
  })

  test('stopping gives back what waits, also a replay that comes after', async () => {
    const log: string[] = []
    const queue = new OlderReplays(1)
    const [first, second, third] = ['a', 'b', 'c'].map((name) => heldReplay(name, log))

    await queue.add(first.replay)
    await queue.add(second.replay)

    const stopped = queue.stop()

    await queue.add(third.replay)
    first.end()
    await stopped

    expect(log.toSorted()).toEqual(['give back b', 'give back c', 'play a'])
  })
})
