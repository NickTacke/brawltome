import { describe, expect, test } from 'bun:test'
import type { LegendLook } from '@brawltome/player'
import { findLegend } from '../api/find-legend'
import { boardPage, findOnBoard, legendBoards, placesOfPlayer } from '../domain/legend-boards'
import { newestLooks } from '../domain/newest-looks'

const ada = 14

type Seen = { region?: LegendLook['region']; peakRating?: number; legendId?: number; observedAt?: string }

function lookAt(brawlhallaId: number, rating: number, seen: Seen = {}): LegendLook {
  const { region = 'EU', peakRating = rating, legendId = ada, observedAt = '2026-12-24T12:00:00.000Z' } = seen

  return {
    brawlhallaId,
    region,
    rating,
    mostPlayedLegendId: legendId,
    observedAt: new Date(observedAt),
    legends: [{ legendId, rating, peakRating, wins: 6, games: 10 }],
  }
}

function placesOn(looks: LegendLook[], input: Partial<Parameters<typeof boardPage>[1]> = {}) {
  const board = legendBoards(looks).get(ada) ?? []
  const { standings, ...counts } = boardPage(board, { region: 'all', page: 1, pageSize: 2, ...input })

  return { ...counts, places: standings.map(({ place, look }) => [place, look.brawlhallaId]) }
}

describe('a legend board', () => {
  test('has the best rating first, then the best peak, then the oldest account', () => {
    const tied = [
      lookAt(4, 1900),
      lookAt(3, 1900),
      lookAt(2, 1900, { peakRating: 1950 }),
      lookAt(1, 1850),
      lookAt(5, 2000),
    ]

    expect(placesOn(tied, { pageSize: 5 }).places).toEqual([
      [1, 5],
      [2, 2],
      [3, 3],
      [4, 4],
      [5, 1],
    ])
  })

  test('has a player once on the board of each of their legends', () => {
    const look = lookAt(1, 1900)
    const both = { ...look, legends: [...look.legends, { ...look.legends[0], legendId: 15 }] }
    const boards = legendBoards([both])

    expect([...boards].map(([legendId, board]) => [legendId, board.length])).toEqual([
      [ada, 1],
      [15, 1],
    ])
  })

  test('goes on counting on the next page, and is empty past the last', () => {
    const ratings = [lookAt(1, 2000), lookAt(2, 1950), lookAt(3, 1900)]

    expect(placesOn(ratings, { page: 2 })).toEqual({ players: 3, pages: 2, places: [[3, 3]] })
    expect(placesOn(ratings, { page: 3 })).toEqual({ players: 3, pages: 2, places: [] })
    expect(placesOn([])).toEqual({ players: 0, pages: 0, places: [] })
  })

  test('counts places within the region', () => {
    const ratings = [lookAt(1, 2000, { region: 'US-E' }), lookAt(2, 1950), lookAt(3, 1900)]

    expect(placesOn(ratings, { region: 'EU' })).toEqual({
      players: 2,
      pages: 1,
      places: [
        [1, 2],
        [2, 3],
      ],
    })
  })
})

test("a player's places are in their region and over all, best first", () => {
  const sentinel = 15
  const own = lookAt(1, 1900)

  const looks = [
    { ...own, legends: [...own.legends, { ...own.legends[0], legendId: sentinel, rating: 1850 }] },
    lookAt(2, 2000, { region: 'US-E' }),
    lookAt(3, 1950),
  ]

  const places = placesOfPlayer(legendBoards(looks), 1).map(({ legendId, rank }) => ({ legendId, rank }))

  expect(places).toEqual([
    { legendId: sentinel, rank: { region: 1, global: 1 } },
    { legendId: ada, rank: { region: 2, global: 3 } },
  ])

  expect(placesOfPlayer(legendBoards(looks), 4)).toEqual([])
})

describe('a search on a legend board', () => {
  const board = legendBoards([lookAt(1, 2000, { region: 'US-E' }), lookAt(2, 1950), lookAt(3, 1900)]).get(ada) ?? []

  function found(find: Partial<Parameters<typeof findOnBoard>[1]['find']>, names: number[] = [], region = 'all') {
    const search = {
      region,
      find: { name: '', place: null, rating: null, ...find },
      namedIds: new Set(names),
      limit: 2,
    }

    return findOnBoard(board, search).map(({ place, look }) => [place, look.brawlhallaId])
  }

  test('finds a place, and a rating or the first one below it', () => {
    expect(found({ place: 2 })).toEqual([[2, 2]])
    expect(found({ rating: 1950 })).toEqual([[2, 2]])
    expect(found({ rating: 1940 })).toEqual([[3, 3]])
    expect(found({ rating: 1800 })).toEqual([])
    expect(found({ place: 4 })).toEqual([])
  })

  test('has the row of the number before the names, each once and no more than asked for', () => {
    expect(found({ place: 3 }, [1, 2, 3])).toEqual([
      [3, 3],
      [1, 1],
    ])
  })

  test('counts places within the region', () => {
    expect(found({}, [1, 2], 'EU')).toEqual([[1, 2]])
  })
})

test('only the newest look at a player counts, wherever it is from', () => {
  const older = lookAt(1, 2100, { observedAt: '2026-12-23T12:00:00.000Z' })
  const newer = lookAt(1, 1900)

  expect(newestLooks([older], [newer])).toEqual([newer])
  expect(newestLooks([newer], [older])).toEqual([newer])
})

describe('finding a legend', () => {
  test.each([
    ['14', 14],
    ['ada', 14],
    ['ADA', 14],
    ['Wu Shang', 29],
    ['wu-shang', 29],
    ['Bödvar', 3],
    ['bodvar', 3],
    ['redraptor', 17],
    ['Red Raptor', 17],
    ['qinghua & baobao', 72],
  ])('knows %s', (text, legendId) => {
    expect(findLegend(text)?.id).toBe(legendId)
  })

  test.each(['random', '2', '9999', '-14', '1.4', 'ada2', '&', ''])('knows no legend by %p', (text) => {
    expect(findLegend(text)).toBeNull()
  })
})
