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

function player(region: Region, played: Played): SeasonPicks {
  nextId += 1

  const legends = played.map(([legendId, games, wins]) => ({ legendId, games, wins }))

  return { brawlhallaId: nextId, region, rating: 2100, observedAt: monday, legends }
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

    expect(wins.get(ada)).toMatchObject({ players: 2, games: 20, winRate: 0.7 })
    expect(wins.get(ada)?.winEdge).toBeCloseTo(0.05, 10)
    expect(wins.get(ada)?.winEdgeMargin).toBeCloseTo(1.96 / 20, 10)
    expect(wins.get(bodvar)?.winEdge).toBeCloseTo(-0.05, 10)
  })
})

describe('legendShares', () => {
  function samplesOf(players: SeasonPicks[], ladder: Partial<Record<Region, number>>): SeasonSamples {
    return { current: samplePicks(players), ladderPlayers: new Map(Object.entries(ladder)) as Map<Region, number> }
  }

  test('gives every player the same say, however much they play', () => {
    const players = [...crowd('EU', 5, [[ada, 1000, 500]]), ...crowd('EU', 5, [[bodvar, 10, 5]])]

    expect(legendShares(samplesOf(players, { EU: 100 }), ada)[0]).toMatchObject({ scope: 'all', share: 0.5 })
  })

  test('weighs each region by its ladder, not by how many of its players were collected', () => {
    const players = [...crowd('EU', 90, [[ada, 10, 5]]), ...crowd('BRZ', 10, [[bodvar, 10, 5]])]
    const [worldwide] = legendShares(samplesOf(players, { EU: 1000, BRZ: 3000 }), ada)

    expect(worldwide?.share).toBeCloseTo(0.25, 10)
  })

  test('leaves a region with a handful of players out of the worldwide share', () => {
    const players = [...crowd('EU', 20, [[ada, 10, 5]]), ...crowd('JPN', 4, [[bodvar, 10, 5]])]

    expect(legendShares(samplesOf(players, { EU: 10, JPN: 1000 }), ada)[0]?.share).toBe(1)
  })

  test('never answers a share above one', () => {
    const regions: Region[] = ['US-E', 'US-W', 'EU', 'SEA', 'AUS', 'BRZ', 'JPN', 'ME', 'SA']
    const players = regions.flatMap((region) => crowd(region, 5, [[ada, 10, 5]]))

    // weights that add up to a hair over one
    const ladder = { 'US-E': 2, 'US-W': 5, EU: 9, SEA: 6, AUS: 2, BRZ: 2, JPN: 3, ME: 7, SA: 4 }

    expect(legendShares(samplesOf(players, ladder), ada)[0]?.share).toBeLessThanOrEqual(1)
  })

  test('a region needs enough players for a share of its own', () => {
    const enough = crowd('EU', regionPlayersFloor, [[ada, 10, 5]])
    const tooFew = crowd('US-E', regionPlayersFloor - 1, [[ada, 10, 5]])
    const samples = samplesOf([...enough, ...tooFew], { EU: 1, 'US-E': 1 })

    expect(regionsWithOwnShares(samples)).toEqual(['EU'])
    expect(legendShares(samples, ada).map(({ scope }) => scope)).toEqual(['all', 'EU'])
  })
})
