import { describe, expect, mock, test } from 'bun:test'
import { createReadCache } from '../read-cache'

describe('createReadCache', () => {
  const firstAnswer = ['first']
  const secondAnswer = ['second']
  const lifetimeMs = 60 * 60 * 1000

  test('reads once inside the lifetime', async () => {
    const read = mock(async () => firstAnswer)
    const cached = createReadCache(read, lifetimeMs, () => 1000)

    await cached()

    expect(await cached()).toEqual(firstAnswer)
    expect(read).toHaveBeenCalledTimes(1)
  })

  test('shares one read between callers that arrive together', async () => {
    const read = mock(async () => firstAnswer)
    const cached = createReadCache(read, lifetimeMs, () => 1000)

    const answers = await Promise.all([cached(), cached(), cached()])

    expect(answers).toEqual([firstAnswer, firstAnswer, firstAnswer])
    expect(read).toHaveBeenCalledTimes(1)
  })

  test('reads again after the lifetime', async () => {
    let nowMs = 0
    const read = mock(async () => (nowMs === 0 ? firstAnswer : secondAnswer))
    const cached = createReadCache(read, lifetimeMs, () => nowMs)

    await cached()

    nowMs = lifetimeMs

    expect(await cached()).toEqual(secondAnswer)
    expect(read).toHaveBeenCalledTimes(2)
  })

  test('keeps the last good answer when a refresh fails', async () => {
    let nowMs = 0
    let shouldFail = false

    const read = mock(async () => {
      if (shouldFail) {
        throw new Error('read failed')
      }

      return firstAnswer
    })

    const cached = createReadCache(read, lifetimeMs, () => nowMs)

    await cached()

    nowMs = lifetimeMs
    shouldFail = true

    expect(await cached()).toEqual(firstAnswer)
  })

  test('rejects when the first read fails', () => {
    const cached = createReadCache(async () => {
      throw new Error('read failed')
    }, lifetimeMs)

    expect(cached()).rejects.toThrow('read failed')
  })
})
