import { describe, expect, test } from 'bun:test'
import type { SeasonPicks } from '@brawltome/player'
import type { SeasonSamples } from '../domain/legend-shares'
import { legendShares, regionPlayersFloor, regionsWithOwnShares } from '../domain/legend-shares'
import { legendWins } from '../domain/legend-wins'
import { countedPlayers, samplePicks } from '../domain/pick-sample'

const ada = 1
const bodvar = 2

const monday = new Date('2026-12-21T12:00:00.000Z')
const tuesday = new Date('2026-12-22T12:00:00.000Z')

type Region = SeasonPicks['region']
type Played = Array<[legendId: number, games: number, wins: number]>

let nextId = 1

function player(region: Region, played: Played, changes: Partial<SeasonPicks> = {}): SeasonPicks {
  nextId += 1

  const legends = played.map(([legendId, games, wins]) => ({ legendId, games, wins }))

  return { brawlhallaId: nextId, region, observedAt: monday, legends, ...changes }
}

function crowd(region: Region, count: number, played: Played): SeasonPicks[] {
  return Array.from({ length: count }, () => player(region, played))
}

describe('countedPlayers', () => {
  test('counts a player seen twice once, as last seen', () => {
    const older = player('EU', [[ada, 20, 10]])
    const newer = { ...older, region: 'US-E' as const, observedAt: tuesday }

    expect(countedPlayers([newer], [older])).toEqual([newer])
    expect(countedPlayers([older], [newer])).toEqual([newer])
  })

  test('needs ten games over all legends', () => {
    const enough = player('EU', [
      [ada, 6, 3],
      [bodvar, 4, 2],
    ])

    expect(countedPlayers([enough, player('EU', [[ada, 9, 9]])])).toEqual([enough])
  })
})

describe('legendWins', () => {
  test('compares each player with their own win rate, not with everyone', () => {
    // wins 80% whatever they play, so ada is no better for them than usual
    const strong = player('EU', [
      [ada, 10, 8],
      [bodvar, 10, 8],
    ])

    // wins 50% overall and 60% on ada
    const even = player('EU', [
      [ada, 10, 6],
      [bodvar, 10, 4],
    ])

    const wins = legendWins([strong, even])

    expect(wins.get(ada)).toMatchObject({ games: 20, winRate: 0.7 })
    expect(wins.get(ada)?.winEdge).toBeCloseTo(0.05, 10)
    expect(wins.get(ada)?.winEdgeMargin).toBeCloseTo(1.96 / 20, 10)
    expect(wins.get(bodvar)?.winEdge).toBeCloseTo(-0.05, 10)
  })
})

describe('legendShares', () => {
  function samplesOf(
    current: SeasonPicks[],
    last: SeasonPicks[] | null,
    ladder: Partial<Record<Region, number>>,
  ): SeasonSamples {
    const ladderPlayers = new Map(Object.entries(ladder)) as Map<Region, number>

    return { current: samplePicks(current), last: last && samplePicks(last), ladderPlayers }
  }

  test('gives every player the same say, however much they play', () => {
    const players = [...crowd('EU', 5, [[ada, 1000, 500]]), ...crowd('EU', 5, [[bodvar, 10, 5]])]

    expect(legendShares(samplesOf(players, null, { EU: 100 }), ada)[0]).toMatchObject({ scope: 'all', share: 0.5 })
  })

  test('weighs each region by its ladder, not by how many of its players were collected', () => {
    const players = [...crowd('EU', 90, [[ada, 10, 5]]), ...crowd('BRZ', 10, [[bodvar, 10, 5]])]
    const [worldwide] = legendShares(samplesOf(players, null, { EU: 1000, BRZ: 3000 }), ada)

    expect(worldwide?.share).toBeCloseTo(0.25, 10)
  })

  test('leaves a region with a handful of players out of the worldwide share', () => {
    const players = [...crowd('EU', 20, [[ada, 10, 5]]), ...crowd('JPN', 4, [[bodvar, 10, 5]])]

    expect(legendShares(samplesOf(players, null, { EU: 10, JPN: 1000 }), ada)[0]?.share).toBe(1)
  })

  test('compares with last season, and has nothing to compare without it', () => {
    const now = [...crowd('EU', 30, [[ada, 10, 5]]), ...crowd('EU', 10, [[bodvar, 10, 5]])]
    const before = [...crowd('EU', 10, [[ada, 10, 5]]), ...crowd('EU', 30, [[bodvar, 10, 5]])]
    const [compared] = legendShares(samplesOf(now, before, { EU: 100 }), ada)

    // both seasons have a spread of 40 * 0.75 * 0.25 / 39 over 40 players
    const margin = 1.96 * Math.sqrt((2 * ((40 * 0.75 * 0.25) / 39)) / 40)

    expect(compared).toMatchObject({ share: 0.75, lastShare: 0.25 })
    expect(compared?.changeMargin).toBeCloseTo(margin, 10)

    expect(legendShares(samplesOf(now, null, { EU: 100 }), ada)[0]).toMatchObject({
      lastShare: null,
      changeMargin: null,
    })
  })

  test('a legend nobody played last season comes from zero', () => {
    const now = crowd('EU', 10, [[ada, 10, 5]])
    const before = crowd('EU', 10, [[bodvar, 10, 5]])

    expect(legendShares(samplesOf(now, before, { EU: 100 }), ada)[0]).toMatchObject({ share: 1, lastShare: 0 })
  })

  test('a region needs enough players in both seasons for shares of its own', () => {
    const enough = crowd('EU', regionPlayersFloor, [[ada, 10, 5]])
    const tooFew = crowd('US-E', regionPlayersFloor - 1, [[ada, 10, 5]])
    const now = [...enough, ...crowd('US-E', regionPlayersFloor, [[ada, 10, 5]])]
    const samples = samplesOf(now, [...enough, ...tooFew], { EU: 1, 'US-E': 1 })

    expect(regionsWithOwnShares(samples)).toEqual(['EU'])
    expect(legendShares(samples, ada).map(({ scope }) => scope)).toEqual(['all', 'EU'])
    expect(regionsWithOwnShares({ ...samples, last: null })).toEqual(['US-E', 'EU'])
  })

  test('a legend nobody in a region plays is not treated as certain there', () => {
    const players = [...crowd('EU', 400, [[bodvar, 10, 5]]), ...crowd('US-E', 400, [[ada, 10, 5]])]

    const europe = legendShares(samplesOf(players, players, { EU: 1, 'US-E': 1 }), ada).find(
      ({ scope }) => scope === 'EU',
    )

    expect(europe).toMatchObject({ share: 0, lastShare: 0 })
    expect(europe?.changeMargin).toBeGreaterThan(0.05)
  })
})
