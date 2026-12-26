import { describe, expect, test } from 'bun:test'
import { loadBoardFind } from '../src/server/load-board-find'
import { leaderboardForVisitor } from '../src/server/visitor-leaderboard'
import { stubFetch, useApiSettings } from './api-stub'

const standing = {
  place: 51,
  player: {
    brawlhallaId: 42,
    name: 'Ada',
    mainLegend: { id: 23, name: 'Wu Shang' },
    guild: { id: 7, name: 'Valhalla' },
  },
  region: 'EU',
  rating: 2050,
  peakRating: 2075,
  wins: 40,
  games: 60,
  oneVsOne: { rating: 2466, tier: 'Valhallan' },
  seenAt: '2026-12-24T12:00:00.000Z',
}

function boardBody(standings: unknown[], page = 2) {
  return {
    season: 43,
    seasonStartedAt: '2026-12-16T14:00:00.000Z',
    legend: { id: 14, name: 'Ada' },
    region: 'EU',
    players: 200,
    page,
    pages: 4,
    standings,
  }
}

describe("a legend's board", () => {
  useApiSettings()

  test('has the Elo on the legend, the own Elo beside it and the picture of the main legend', async () => {
    const urls = stubFetch(() => ({ status: 200, body: boardBody([standing]) }))
    const { region, board } = await leaderboardForVisitor({ mode: '1v1', legend: 'wu shang', page: 1 }, 'EU')

    expect(urls).toEqual(['/legends/wu%20shang/players?region=EU&page=1'])
    expect(region).toBe('EU')
    expect(board).toMatchObject({ totalRows: 200, pageSize: 50, highGames: 60 })

    expect(board?.entries[0]).toMatchObject({
      standing: 51,
      rating: 2050,
      ownRating: 2466,
      wins: 40,
      losses: 20,
      tier: 'Valhallan',
      identity: { player: { brawlhallaId: 42, name: 'Ada', bestLegendNameKey: 'wu shang', guild: { id: 7 } } },
    })
  })

  test('draws the bars of a later page on the scale of the first', async () => {
    const mostPlayed = [500, 300, 140, 90].map((games) => ({ ...standing, games, wins: 40 }))

    stubFetch((url) => ({
      status: 200,
      body: url.endsWith('page=1') ? boardBody(mostPlayed, 1) : boardBody([standing]),
    }))

    const { board } = await leaderboardForVisitor({ mode: '1v1', legend: 'ada', page: 2 }, 'EU')

    expect(board).toMatchObject({ highGames: 140, entries: [{ games: 60 }] })
  })

  test('names a player we only know by id', async () => {
    const unnamed = { ...standing, player: { brawlhallaId: 42, name: null, mainLegend: null, guild: null } }

    stubFetch(() => ({ status: 200, body: boardBody([unnamed]) }))

    const { board } = await leaderboardForVisitor({ mode: '1v1', legend: 'ada', page: 1 }, 'EU')

    expect(board?.entries[0]).toMatchObject({ identity: { player: { name: 'Player 42', bestLegendNameKey: null } } })
  })

  test('that fails to load is null, so the page can still show', async () => {
    stubFetch(() => ({ status: 503, body: {} }))

    expect(await leaderboardForVisitor({ mode: '1v1', legend: 'ada', page: 1 }, 'EU')).toEqual({
      region: 'EU',
      board: null,
    })
  })

  test('is what a search on it asks', async () => {
    const urls = stubFetch(() => ({ status: 200, body: [standing] }))
    const rows = await loadBoardFind({ mode: '1v1', region: 'all', legend: 'ada', text: '#51' })

    expect(urls).toEqual(['/legends/ada/players/find?region=all&text=%2351'])
    expect(rows).toMatchObject([{ standing: 51, rating: 2050 }])
  })
})
