import { describe, expect, test } from 'bun:test'
import { FileCache } from '../src/file-cache'

describe('the file cache', () => {
  // reads each path through the cache and returns the ones it had to load
  async function loadedOf(cache: FileCache, paths: string[], size = 4): Promise<string[]> {
    const loaded: string[] = []

    for (const path of paths) {
      const bytes = await cache.read(path, async () => {
        loaded.push(path)

        return new Uint8Array(size).fill(path.charCodeAt(0))
      })

      expect(bytes[0]).toBe(path.charCodeAt(0))
    }

    return loaded
  }

  test('loads a file once', async () => {
    expect(await loadedOf(new FileCache(100), ['a', 'b', 'a', 'b'])).toEqual(['a', 'b'])
  })

  test('drops the file used longest ago once the files pass the limit', async () => {
    const cache = new FileCache(8)

    // a is used again before c pushes one out, so b goes
    expect(await loadedOf(cache, ['a', 'b', 'a', 'c'])).toEqual(['a', 'b', 'c'])
    expect(await loadedOf(cache, ['a', 'c', 'b'])).toEqual(['b'])
  })

  test('does not keep a file over the limit, nor drop others for it', async () => {
    const cache = new FileCache(8)

    await loadedOf(cache, ['a'])

    expect(await loadedOf(cache, ['b', 'b'], 9)).toEqual(['b', 'b'])
    expect(await loadedOf(cache, ['a'])).toEqual([])
  })

  test('counts a file two reads load at once only once', async () => {
    const cache = new FileCache(8)

    const load = async () => {
      await Bun.sleep(5)

      return new Uint8Array(4)
    }

    await Promise.all([cache.read('a', load), cache.read('a', load)])
    await loadedOf(cache, ['b'])

    expect(await loadedOf(cache, ['b'])).toEqual([])
    expect(await cache.read('a', () => Promise.reject(new Error('loaded again')))).toHaveLength(4)
  })

  test('loads a forgotten file again, and has its room back', async () => {
    const cache = new FileCache(8)

    await loadedOf(cache, ['a', 'b'])
    cache.forget('a')
    cache.forget('never read')

    expect(await loadedOf(cache, ['c', 'b', 'a'])).toEqual(['c', 'a'])
  })

  test('keeps nothing of a load that fails', async () => {
    const cache = new FileCache(8)

    await expect(cache.read('a', () => Promise.reject(new Error('no answer')))).rejects.toThrow('no answer')
    expect(await loadedOf(cache, ['a'])).toEqual(['a'])
  })
})
