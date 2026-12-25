import { beforeAll, expect, test } from 'bun:test'
import { isReady, loadReplay } from '..'
import type { Progress } from '../src/load.ts'
import {
  artUrl,
  backgroundSheetPath,
  manifestUrl,
  restAnimation,
  startAnimation,
  stubArtStore,
  stubImageBitmaps,
} from './art-store.ts'

beforeAll(stubImageBitmaps)

const ahead = () => [{ slot: '1', indexes: [restAnimation] }]

test('the animations ahead are ready once loadReplay resolves, which waits for their sheets', async () => {
  const store = stubArtStore()
  const loading = loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch, ahead })

  await Bun.sleep(5)
  expect(Bun.peek.status(loading)).toBe('pending')

  store.release()

  const replay = await loading
  const player = replay.players.get('1')

  expect(player && isReady(replay, player, startAnimation)).toBe(true)
  expect(player && isReady(replay, player, restAnimation)).toBe(true)
  expect(player?.hasAllAnimations).toBe(true)
})

test('without animations ahead it resolves with the first seconds, and says the other animations are not in', async () => {
  const store = stubArtStore()
  const replay = await loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

  expect(replay.players.get('1')?.hasAllAnimations).toBe(false)

  store.release()
  await replay.loaded

  expect(replay.players.get('1')?.hasAllAnimations).toBe(true)
})

test('what is ahead of the players waits for no pack of the objects', async () => {
  const store = stubArtStore({ hasLateObjects: true })

  store.release()

  const replay = await loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch, ahead })

  expect(replay.players.get('1')?.hasAllAnimations).toBe(true)
  expect(replay.objects?.hasAllAnimations).toBe(false)
})

test('a sheet ahead that fails leaves the match playing, and fails the rest of the load', async () => {
  const store = stubArtStore()

  store.release()

  const fetch = async (url: string) => {
    const response = await store.fetch(url)

    return url.endsWith(backgroundSheetPath) ? new Response(null, { status: 503 }) : response
  }

  const replay = await loadReplay(manifestUrl, { baseUrl: artUrl, fetch, ahead })

  await expect(replay.loaded).rejects.toThrow('HTTP 503')
})

test('leaving before what is ahead has loaded rejects loadReplay with the abort', async () => {
  const store = stubArtStore()
  const controller = new AbortController()
  const { signal } = controller
  const loading = loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch, signal, ahead })

  await Bun.sleep(5)
  controller.abort()
  store.release()

  await expect(loading).rejects.toMatchObject({ name: 'AbortError' })
})

test('tells how much of the start is there, which only goes up and is whole once it can be drawn', async () => {
  const store = stubArtStore()
  const told: Progress[] = []

  store.release()

  const replay = await loadReplay(manifestUrl, {
    baseUrl: artUrl,
    fetch: store.fetch,
    ahead,
    onProgress: (progress) => told.push(progress),
  })

  await replay.loaded

  const shares = told.map(({ startShare }) => startShare)

  expect(shares).toEqual(shares.toSorted((left, right) => left - right))
  expect(shares[0]).toBeGreaterThan(0)
  expect(shares[0]).toBeLessThan(1)
  expect(told.find(({ started }) => started)?.startShare).toBe(1)
})
