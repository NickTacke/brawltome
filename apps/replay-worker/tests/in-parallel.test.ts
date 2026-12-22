import { describe, expect, test } from 'bun:test'
import { inParallel } from '../src/in-parallel'

describe('inParallel', () => {
  test('runs every item once, in order, at most the limit at a time', async () => {
    const started: number[] = []
    let running = 0
    let most = 0

    await inParallel([1, 2, 3, 4, 5, 6, 7], 3, async (item) => {
      started.push(item)
      running += 1
      most = Math.max(most, running)
      await Bun.sleep(5)
      running -= 1
    })

    expect(started).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(most).toBe(3)
  })

  test('does nothing for no items', async () => {
    await inParallel([], 3, () => Promise.reject(new Error('ran')))
  })

  test('after a failure it starts nothing more, and throws the first one once the running items ended', async () => {
    const started: number[] = []
    const ended: number[] = []

    const run = inParallel([1, 2, 3, 4], 2, async (item) => {
      started.push(item)

      if (item === 1) {
        throw new Error('first')
      }

      await Bun.sleep(20)
      ended.push(item)
      throw new Error('second')
    })

    await expect(run).rejects.toThrow('first')
    expect(started).toEqual([1, 2])
    expect(ended).toEqual([2])
  })
})
