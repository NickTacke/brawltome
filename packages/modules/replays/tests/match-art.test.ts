import { describe, expect, test } from 'bun:test'
import { artAddressesOf } from '../domain/art/art-addresses'
import { artPackKey, manifestKey } from '../domain/keys'
import { createMatchArt } from '../match-art'
import { fakePackedExport } from './fixtures/art'
import { createMemoryObjectStore } from './testing'

const matchId = '4a6d0c55-2b0e-4f7e-9d1a-3c5b7e9f1a2b'
const leases = ['9d3c1f0e-0a51-4f6c-9a43-5d1e2f3a4b5c', '1b2f7508-8e9c-4b1a-950f-d60fabe27176']
const hosts = { files: 'https://art.brawltome.app', packs: 'https://api.brawltome.app/match-art' }

// a store that says which keys it was asked for
function countedStore() {
  const store = createMemoryObjectStore()
  const asked: string[] = []

  return {
    store: {
      ...store,
      get: async (key: string) => {
        asked.push(key)
        await Bun.sleep(1)

        return store.get(key)
      },
    },
    asked,
  }
}

describe('the art of a match', () => {
  const art = fakePackedExport()
  const [ownPath, ownBytes] = [...art.own][0]
  const attempt = `main-394e4ac-pgo-${leases[0]}`

  async function matchArt(cacheBytes = 1_000_000) {
    const { store, asked } = countedStore()

    for (const lease of leases) {
      await store.put(artPackKey(matchId, 'main-394e4ac-pgo', lease), art.pack, 'application/octet-stream')
    }

    return { matchArt: createMatchArt({ artStore: store, cacheBytes }), asked, store }
  }

  test('hands out the files in its pack as they lie in it, gzipped', async () => {
    const { matchArt: served } = await matchArt()
    const own = await served.read(matchId, attempt, ownPath)
    const manifest = await served.read(matchId, attempt, 'manifest.json')

    expect(own).toMatchObject({ status: 'packed', contentType: 'application/json' })
    expect(own.status === 'packed' && Bun.gunzipSync(new Uint8Array(own.gzipped))).toEqual(new Uint8Array(ownBytes))
    expect(manifest).toMatchObject({ status: 'packed', contentType: 'application/json' })
  })

  test('a page asking for many files at once reads the pack once', async () => {
    const { matchArt: served, asked } = await matchArt()

    await Promise.all([...art.own.keys(), 'manifest.json'].map((path) => served.read(matchId, attempt, path)))
    await served.read(matchId, attempt, ownPath)

    expect(asked).toHaveLength(1)
  })

  test('a file other matches share is shared, and a sheet or map file is without reading the pack', async () => {
    const { matchArt: served, asked } = await matchArt()

    expect(await served.read(matchId, attempt, 'sheets/5555555555555555.webp')).toEqual({ status: 'shared' })
    expect(await served.read(matchId, attempt, art.mapPath)).toEqual({ status: 'shared' })
    expect(asked).toEqual([])
    expect(await served.read(matchId, attempt, `art/${'f'.repeat(32)}.json`)).toEqual({ status: 'shared' })
  })

  test('nothing is found for a pack that is gone or an address that names none', async () => {
    const { matchArt: served, asked, store } = await matchArt()
    const notFound = { status: 'not-found' as const }

    await store.delete(artPackKey(matchId, 'main-394e4ac-pgo', leases[0]))

    expect(await served.read(matchId, attempt, 'manifest.json')).toEqual(notFound)
    expect(asked).toHaveLength(1)
    expect(await served.read('..', attempt, 'manifest.json')).toEqual(notFound)
    expect(await served.read(matchId, '../../replays', 'manifest.json')).toEqual(notFound)
    expect(await served.read(matchId, attempt, '../secret.json')).toEqual(notFound)
    expect(await served.read(matchId, attempt, `sets/${'a'.repeat(32)}.json/x`)).toEqual(notFound)
    expect(asked).toHaveLength(1)
  })

  test('a pack that failed to read is read again', async () => {
    const { store } = countedStore()
    let isDown = true

    const flaky = {
      ...store,
      get: async (key: string) => {
        if (isDown) {
          throw new Error('bucket down')
        }

        return store.get(key)
      },
    }

    await store.put(artPackKey(matchId, 'main-394e4ac-pgo', leases[0]), art.pack, '')

    const served = createMatchArt({ artStore: flaky, cacheBytes: 1_000_000 })

    await expect(served.read(matchId, attempt, 'manifest.json')).rejects.toThrow('bucket down')
    isDown = false
    expect((await served.read(matchId, attempt, 'manifest.json')).status).toBe('packed')
  })

  test('only a few packs are read at once, and every one is answered', async () => {
    let reading = 0
    let mostReading = 0

    const slow = {
      ...createMemoryObjectStore(),
      get: async () => {
        reading += 1
        mostReading = Math.max(mostReading, reading)
        await Bun.sleep(2)
        reading -= 1

        return null
      },
    }

    const served = createMatchArt({ artStore: slow, cacheBytes: 1_000_000 })
    const attempts = Array.from({ length: 30 }, (_, index) => `dev-${index}`)
    const answers = await Promise.all(attempts.map((name) => served.read(matchId, name, 'manifest.json')))

    expect(answers.every((answer) => answer.status === 'not-found')).toBe(true)
    expect(mostReading).toBe(8)
  })

  test('the pack read longest ago leaves memory first', async () => {
    const { matchArt: served, asked } = await matchArt(art.pack.byteLength)
    const read = (lease: string | undefined) => served.read(matchId, `main-394e4ac-pgo-${lease}`, 'manifest.json')

    await read(leases[0])
    await read(leases[1])
    await read(leases[1])
    expect(asked).toHaveLength(2)
    await read(leases[0])
    expect(asked).toHaveLength(3)
  })
})

describe('where a match art is loaded from', () => {
  test('a pack is at the api, under its match and attempt', () => {
    const key = artPackKey(matchId, 'dev-1', leases[0])
    const baseUrl = `${hosts.packs}/${matchId}/dev-1-${leases[0]}/`

    expect(artAddressesOf(key, hosts)).toEqual({ manifestUrl: `${baseUrl}manifest.json`, baseUrl })
  })

  test('a manifest stored by itself is at the art host, as before', () => {
    const key = manifestKey(matchId, 'dev-1', leases[0])

    expect(artAddressesOf(key, hosts)).toEqual({ manifestUrl: `${hosts.files}/${key}`, baseUrl: hosts.files })
    expect(artAddressesOf(null, hosts)).toEqual({ manifestUrl: null, baseUrl: hosts.files })
  })
})
