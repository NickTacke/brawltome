import { beforeAll, expect, test } from 'bun:test'
import { isReady, loadReplay } from '..'
import {
  artUrl,
  backgroundPiece,
  backgroundSheetPath,
  manifestUrl,
  queuedSheetPath,
  restAnimation,
  startAnimation,
  startSheetPath,
  stubArtStore,
  stubImageBitmaps,
} from './art-store.ts'

beforeAll(stubImageBitmaps)

async function loadOnDemand() {
  const store = stubArtStore()

  store.release()

  const replay = await loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch, isOnDemand: true })
  const player = replay.players.get('1')

  if (!player) {
    throw new Error('expected player 1 in the replay')
  }

  await replay.loaded

  const sheetsAsked = () => store.urls.filter((url) => url.includes('/sheets/')).map((url) => url.slice(artUrl.length))

  return { replay, player, sheetsAsked }
}

test('on demand, only the sheets of the first seconds load by themselves', async () => {
  const { replay, player, sheetsAsked } = await loadOnDemand()

  expect(sheetsAsked()).toEqual([startSheetPath])
  expect(isReady(replay, player, startAnimation)).toBe(true)
  expect(isReady(replay, player, restAnimation)).toBe(false)
})

test('on demand, loadAnimations loads what the animations draw from, and nothing else', async () => {
  const { replay, player, sheetsAsked } = await loadOnDemand()

  await replay.loadAnimations([{ slot: '1', indexes: [restAnimation] }])

  expect(isReady(replay, player, restAnimation)).toBe(true)
  expect(sheetsAsked()).not.toContain(queuedSheetPath)
})

test('on demand, a sheet something wanted to draw from loads once', async () => {
  const { replay, sheetsAsked } = await loadOnDemand()

  replay.want(backgroundPiece)
  replay.want(backgroundPiece)
  await replay.loadAnimations([{ slot: '1', indexes: [restAnimation] }])

  expect(replay.isLoaded(backgroundPiece)).toBe(true)
  expect(sheetsAsked().filter((path) => path === backgroundSheetPath)).toHaveLength(1)
})

test('on demand, a sheet that failed loads at the next loadAnimations, and not each time it is drawn from', async () => {
  const store = stubArtStore()
  let isOffline = true

  store.release()

  const fetch = async (url: string) => {
    const response = await store.fetch(url)

    return isOffline && url.endsWith(backgroundSheetPath) ? new Response(null, { status: 503 }) : response
  }

  const replay = await loadReplay(manifestUrl, { baseUrl: artUrl, fetch, isOnDemand: true })
  const wanted = [{ slot: '1', indexes: [restAnimation] }]
  const timesAsked = () => store.urls.filter((url) => url.endsWith(backgroundSheetPath)).length

  await expect(replay.loadAnimations(wanted)).rejects.toThrow()

  const askedBefore = timesAsked()

  replay.want(backgroundPiece)
  await Bun.sleep(0)
  expect(timesAsked()).toBe(askedBefore)

  isOffline = false
  await replay.loadAnimations(wanted)
  expect(replay.isLoaded(backgroundPiece)).toBe(true)
})
