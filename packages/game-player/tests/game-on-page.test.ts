import { afterAll, beforeAll, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createGamesOnPage } from '../src/player/game-on-page'

// the page's own of a test have no bodies that come in pieces
const natives = { AbortController, Response, WritableStream }

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://site.test/learn' })
  Object.assign(globalThis, natives)
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

function openPage() {
  const opened: string[] = []
  const close = mock()
  const signals: AbortSignal[] = []
  const loadedPercent = mock(() => 0)

  const games = createGamesOnPage({
    closeAfterMs: 5,
    openShared: (address) => {
      opened.push(address)

      return { load: mock(), take: mock(), close, loadedPercent }
    },
    loadArt: (_address, signal) => {
      signals.push(signal)

      return new Promise(() => {})
    },
  })

  return { games, opened, close, signals, loadedPercent }
}

test('one address is one game, however it is written', () => {
  const { games, opened } = openPage()

  games.join('/games/11.00')
  games.join('http://site.test/games/11.00/')

  expect(opened).toEqual(['http://site.test/games/11.00/'])
})

test('the files of the game come in once, and one that fails is left to the game', async () => {
  const { games } = openPage()
  const asked: string[] = []
  const nativeFetch = globalThis.fetch

  Object.assign(globalThis, {
    fetch: async (url: string) => {
      asked.push(url)

      return new Response(null, { status: url.endsWith('.wasm') ? 503 : 200 })
    },
  })

  // nor after somebody wanted to play
  const early = games.join('/11.01')

  await early.finishPreload()
  early.preload()

  const [first, second] = [games.join('/11.00'), games.join('/11.00')]

  first.preload()
  second.preload()
  await second.finishPreload()
  globalThis.fetch = nativeFetch

  expect(asked).toEqual(['http://site.test/11.00/game.json', 'http://site.test/11.00/game.wasm'])
})

test('says how much of the game is in, wherever it came in', async () => {
  const { games, loadedPercent } = openPage()
  const nativeFetch = globalThis.fetch
  const page = games.join('/11.00')
  // no runs, so the header is the whole of it
  const save = new Uint8Array(new Uint32Array([1, 0]).buffer)

  Object.assign(globalThis, { fetch: async (url: string) => new Response(url.endsWith('save.bin') ? save : 'x') })
  page.preload()
  expect(page.loadedPercent()).toBe(0)

  await page.finishPreload()
  globalThis.fetch = nativeFetch

  // the game reads the same files again
  loadedPercent.mockReturnValue(30)
  expect(page.loadedPercent()).toBe(100)

  const other = games.join('/11.01')

  expect(other.loadedPercent()).toBe(30)
})

test('art still on its way stops with the game', async () => {
  const { games, signals } = openPage()
  const page = games.join('/11.00')

  void page.art()
  page.leave()
  expect(signals[0].aborted).toBe(false)

  await Bun.sleep(15)
  expect(signals[0].aborted).toBe(true)
})

test('the game goes a while after its last player, and not when another came', async () => {
  const { games, opened, close } = openPage()
  const [first, second] = [games.join('/11.00'), games.join('/11.00')]

  first.leave()
  await Bun.sleep(15)
  expect(close).not.toHaveBeenCalled()

  second.leave()

  const third = games.join('/11.00')

  await Bun.sleep(15)
  expect(close).not.toHaveBeenCalled()

  third.leave()
  await Bun.sleep(15)
  expect(close).toHaveBeenCalledTimes(1)

  games.join('/11.00')
  expect(opened).toHaveLength(2)
})
