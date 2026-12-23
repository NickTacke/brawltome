import { describe, expect, test } from 'bun:test'
import type { MatchSummaryContract } from '@brawltome/contracts'
import type { Ladder } from '../src/components/player/chart-lines'
import { linesByMode } from '../src/components/player/chart-lines'
import type { RecentRows } from '../src/components/player/recent-matches'
import { recentRows } from '../src/components/player/recent-matches'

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

function idsOf(rows: RecentRows) {
  return {
    timed: rows.timed.map((row) =>
      row.kind === 'run' ? [row.run.lineId, ...row.matches.map(({ line }) => line.match.id)] : row.match.line.match.id,
    ),
    untimed: rows.untimed.map(({ line }) => line.match.id),
  }
}

function untimedMatches(count: number): MatchSummaryContract[] {
  return Array.from({ length: count }, (_, index) => matchReadAt(`match-${index}`, '2026-12-23T10:00:00.000Z', null))
}

// a run a day, the newest on the last one
function teamPlayingEveryDay(days: number): Ladder {
  const points = Array.from({ length: days + 1 }, (_, day) =>
    point(`2026-12-${String(day + 10)}T18:00:00.000Z`, day * 5, day * 3, 1500 + day * 10),
  )

  return teamWith(8, 'Eight', points)
}

describe('recent matches', () => {
  test('an evening of 1v1 is one row that says what it ended on', () => {
    const { timed } = recentRows([oneVsOne], [], 7)

    expect(timed).toHaveLength(1)
    expect(timed[0]).toMatchObject({ run: { mode: '1v1', games: 6, wins: 4, ratingChange: 60, rating: 1560 } })
  })

  test('a team has a row for each change that came with games', () => {
    const team = teamWith(8, 'Eight', [
      point('2026-12-20T18:00:00.000Z', 10, 5, 1500),
      point('2026-12-21T18:00:00.000Z', 14, 6, 1470),
      point('2026-12-21T23:00:00.000Z', 14, 6, 1460),
      point('2026-12-22T18:00:00.000Z', 15, 7, 1480),
    ])

    const { timed } = recentRows([team], [], 7)

    expect(timed.map((row) => row.kind === 'run' && [row.run.games, row.run.wins])).toEqual([
      [1, 1],
      [4, 1],
    ])
  })

  test('a ranked match stands under the run it was played in', () => {
    const during = matchReadAt('during', '2026-12-23T10:00:00.000Z', '2026-12-22T19:00:00.000Z')
    const beforeFirstReading = matchReadAt('early', '2026-12-23T10:00:00.000Z', '2026-12-22T18:05:00.000Z')
    const after = matchReadAt('after', '2026-12-23T10:00:00.000Z', '2026-12-22T21:00:00.000Z')

    expect(idsOf(recentRows([oneVsOne], [beforeFirstReading, during, after], 7)).timed).toEqual([
      'after',
      ['1v1', 'during', 'early'],
    ])
  })

  test('a custom match stands on its own, also when it was played during a run', () => {
    const custom = {
      ...matchReadAt('custom', '2026-12-23T10:00:00.000Z', '2026-12-22T19:00:00.000Z'),
      isRanked: false,
      isCustom: true,
    }

    expect(idsOf(recentRows([oneVsOne], [custom], 7)).timed).toEqual([['1v1'], 'custom'])
  })

  test('a 2v2 match stands under the run of its own team', () => {
    const readings = [point('2026-12-22T12:00:00.000Z', 10, 5, 1500), point('2026-12-22T18:00:00.000Z', 14, 8, 1530)]
    const alone = matchReadAt('doubles', '2026-12-23T10:00:00.000Z', '2026-12-22T15:00:00.000Z')
    const [you, opponent] = alone.players

    if (!you || !opponent) {
      throw new Error('build the 2v2 match: the 1v1 it starts from has no players')
    }

    const doubles = {
      ...alone,
      hasTeams: true,
      players: [
        { ...you, team: 1 },
        { ...you, team: 1, slot: 3, brawlhallaId: 9 },
        { ...opponent, team: 2 },
        { ...opponent, team: 2, slot: 4, brawlhallaId: 10 },
      ],
    }

    const ladders = [teamWith(11, 'Eleven', readings), teamWith(9, 'Nine', readings)]

    expect(idsOf(recentRows(ladders, [doubles], 7)).timed).toEqual([['2v2-11'], ['2v2-9', 'doubles']])

    // named Player 7 in the replay
    const [untimed] = recentRows(ladders, [{ ...doubles, playedAt: null }], 7).untimed

    expect(untimed?.partnerName).toBe('Nine')
  })

  test('matches nobody knows the time of stand apart from the rest', () => {
    expect(idsOf(recentRows([oneVsOne], untimedMatches(1), 7))).toEqual({ timed: [['1v1']], untimed: ['match-0'] })
  })

  test('shows six lines', () => {
    expect(recentRows([], untimedMatches(8), 7).untimed).toHaveLength(6)
    expect(recentRows([teamPlayingEveryDay(8)], [], 7).timed).toHaveLength(6)
  })

  test('neither ranked games nor replays push the other out', () => {
    const busy = recentRows([teamPlayingEveryDay(8)], untimedMatches(8), 7)
    const quiet = recentRows([teamPlayingEveryDay(1)], untimedMatches(8), 7)

    expect([busy.timed.length, busy.untimed.length]).toEqual([4, 2])
    expect([quiet.timed.length, quiet.untimed.length]).toEqual([1, 5])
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
