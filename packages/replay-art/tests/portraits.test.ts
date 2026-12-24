import { beforeAll, describe, expect, test } from 'bun:test'
import type { ManifestPortrait, PlayerPortrait } from '..'
import type { AnyManifest } from '../src/format.ts'
import { portraitsOf } from '../src/portraits.ts'
import { artUrl, manifestUrl, startSheetPath, stubArtStore, stubImageBitmaps } from './art-store.ts'
import { current, readers } from './readers.ts'

const place = { x: 0.2188, y: -0.1, width: 0.5938, height: 0.9 }
const idle = { asset: 'sheets/aaaaaaaaaaaaaaaa.webp', ...place }
const ko = { asset: 'sheets/bbbbbbbbbbbbbbbb.webp', ...place, x: 0.18 }
const victory = { asset: 'sheets/cccccccccccccccc.webp', ...place, y: 0.09 }

const urlOf = (path: string) => {
  if (path.startsWith('..')) {
    throw new Error('outside the art store')
  }

  return `${artUrl}${path}`
}

const portraitsIn = (portraits?: unknown) => portraitsOf({ portraits } as AnyManifest, urlOf)

describe('portraitsOf', () => {
  test('gives each head its address and its place on the disc, with the faces it has', () => {
    const portraits: Record<string, ManifestPortrait> = { '1': { ...idle, ko, victory }, '2': idle }

    expect(portraitsIn(portraits)).toEqual(
      new Map([
        [
          '1',
          {
            url: `${artUrl}${idle.asset}`,
            ...place,
            ko: { url: `${artUrl}${ko.asset}`, ...place, x: 0.18 },
            victory: { url: `${artUrl}${victory.asset}`, ...place, y: 0.09 },
          },
        ],
        ['2', { url: `${artUrl}${idle.asset}`, ...place }],
      ]),
    )
  })

  test('has none for an export made before there were any', () => {
    expect(portraitsIn()).toEqual(new Map())
  })

  test.each([
    ['nothing', null],
    ['no file', place],
    ['a file outside the store', { ...idle, asset: '../elsewhere.webp' }],
    ['no place', { asset: idle.asset }],
    ['a place that is not in numbers', { ...idle, x: '0.2' }],
    ['no size', { ...idle, width: 0 }],
  ])('leaves out a head with %s, and keeps the others', (_, broken) => {
    expect([...portraitsIn({ '1': broken, '2': idle }).keys()]).toEqual(['2'])
  })

  test('leaves out a broken face, and keeps the head', () => {
    const [head] = portraitsIn({ '1': { ...idle, ko: { asset: ko.asset }, victory } }).values()

    expect(head).toHaveProperty('victory')
    expect(head).not.toHaveProperty('ko')
  })
})

describe('a manifest with heads', () => {
  beforeAll(stubImageBitmaps)

  test('tells them before any of the art is asked for', async () => {
    const store = stubArtStore({ portraits: { '1': { ...idle, ko } } })
    const told: Array<{ asked: number; portraits: Map<string, PlayerPortrait> }> = []

    await current.loadReplay(manifestUrl, {
      baseUrl: artUrl,
      fetch: store.fetch,
      onPortraits: (portraits) => told.push({ asked: store.urls.length, portraits }),
    })

    expect(told).toHaveLength(1)
    expect(told[0]?.asked).toBe(1)
    expect(told[0]?.portraits.get('1')?.ko?.url).toBe(`${artUrl}${ko.asset}`)
  })

  test.each(readers)('loads as one without them does, by %s', async (_, { loadReplay }) => {
    const store = stubArtStore({ portraits: { '1': { ...idle, ko, victory } } })
    const replay = await loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

    store.release()
    await replay.loaded

    expect(replay.players.get('1')?.missing).toBeFalsy()
    expect(store.urls).toContain(`${artUrl}${startSheetPath}`)
    // the page shows them itself, so the loader fetches none
    expect(store.urls.filter((url) => url.includes(idle.asset))).toEqual([])
  })
})
