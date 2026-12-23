import { describe, expect, test } from 'bun:test'
import type { MatchSummaryContract } from '@brawltome/contracts'
import type { Ladder } from '../src/components/player/chart-lines'
import { linesByMode } from '../src/components/player/chart-lines'
import { recentEntries } from '../src/components/player/recent-matches'

type Point = Ladder['points'][number]

function point(at: string, games: number, wins: number, rating: number): Point {
  return { at, region: 'EU', rating, peakRating: rating, tier: 'Gold 1', wins, games }
}

function teamWith(brawlhallaId: number, name: string | null, points: Point[]): Ladder {
  return { mode: '2v2', partner: { brawlhallaId, name }, before: null, points, sessions: null }
}

const oneVsOne: Ladder = {
  mode: '1v1',
  partner: null,
  before: null,
  points: [point('2026-12-22T18:00:00.000Z', 10, 5, 1500), point('2026-12-22T20:00:00.000Z', 16, 9, 1560)],
  sessions: [
    {
      startedAt: '2026-12-22T18:15:00.000Z',
      endedAt: '2026-12-22T20:00:00.000Z',
      games: 6,
      wins: 4,
      ratingChange: 60,
    },
  ],
}

function matchReadAt(id: string, parsedAt: string, playedAt: string | null): MatchSummaryContract {
  const players = [7, 8].map((brawlhallaId, index) => ({
    slot: index + 1,
    brawlhallaId,
    name: `Player ${brawlhallaId}`,
    team: 0,
    legendId: 3,
    legendName: 'Ember',
    legendKey: 'ember',
    kos: 0,
    deaths: index === 0 ? 1 : 3,
    damageDealt: 100,
    score: null,
    isWinner: index === 0,
  }))

  return {
    id,
    patch: '11.02',
    mapName: 'Mishima Dojo',
    modeName: 'Stock',
    isRanked: true,
    isCustom: false,
    queue: 'ranked',
    hasTeams: false,
    stocks: 3,
    durationMs: 90_000,
    parsedAt,
    playedAt,
    mapPictureUrl: null,
    players,
  }
}

describe('recent matches', () => {
  test('an evening of 1v1 is one row', () => {
    const entries = recentEntries([oneVsOne], [], 7)

    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ kind: 'run', run: { mode: '1v1', games: 6, wins: 4, ratingChange: 60 } })
  })

  test('a team has a row for each change that came with games', () => {
    const team = teamWith(8, 'Eight', [
      point('2026-12-20T18:00:00.000Z', 10, 5, 1500),
      point('2026-12-21T18:00:00.000Z', 14, 6, 1470),
      point('2026-12-21T23:00:00.000Z', 14, 6, 1460),
      point('2026-12-22T18:00:00.000Z', 15, 7, 1480),
    ])

    const entries = recentEntries([team], [], 7)

    expect(entries.map((entry) => entry.kind === 'run' && [entry.run.games, entry.run.wins])).toEqual([
      [1, 1],
      [4, 1],
    ])
  })

  test('replays and ladder games stand together, the newest first', () => {
    const entries = recentEntries(
      [oneVsOne],
      [
        matchReadAt('later', '2026-12-23T10:00:00.000Z', '2026-12-22T21:00:00.000Z'),
        matchReadAt('earlier', '2026-12-23T10:00:00.000Z', '2026-12-21T21:00:00.000Z'),
      ],
      7,
    )

    expect(entries.map((entry) => (entry.kind === 'match' ? entry.line.match.id : entry.run.lineId))).toEqual([
      'later',
      '1v1',
      'earlier',
    ])
  })

  test('a match nobody knows the time of says its patch instead of a time', () => {
    const [entry] = recentEntries([], [matchReadAt('undated', '2026-12-23T10:00:00.000Z', null)], 7)

    expect(entry).toMatchObject({ undatedLabel: 'Patch 11.02', at: Date.parse('2026-12-23T10:00:00.000Z') })
  })

  test('shows five', () => {
    const matches = [1, 2, 3, 4, 5, 6].map((day) =>
      matchReadAt(String(day), `2026-12-0${day}T10:00:00.000Z`, `2026-12-0${day}T10:00:00.000Z`),
    )

    const entries = recentEntries([], matches, 7)

    expect(entries.map((entry) => entry.kind === 'match' && entry.line.match.id)).toEqual(['6', '5', '4', '3', '2'])
  })
})

describe('the lines of the graph', () => {
  test('the team with the most games comes first, and one without a name goes by its id', () => {
    const lines = linesByMode(
      [],
      [],
      [
        teamWith(8, 'Eight', [point('2026-12-20T18:00:00.000Z', 10, 5, 1500)]),
        teamWith(9, null, [point('2026-12-20T18:00:00.000Z', 30, 5, 1500)]),
      ],
    )

    expect(lines['2v2'].map(({ title }) => title)).toEqual(['Player 9', 'Eight'])
    expect(lines['1v1']).toEqual([])
  })
})
