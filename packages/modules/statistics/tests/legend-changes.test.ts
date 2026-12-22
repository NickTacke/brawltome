import { describe, expect, test } from 'bun:test'
import type { SeasonPicks } from '@brawltome/player'
import { legendChanges, sampleChanges } from '../domain/legend-changes'
import { regionPlayersFloor } from '../domain/legend-shares'

const ada = 1
const bodvar = 2

type Region = SeasonPicks['region']

const onlyEurope = new Map<Region, number>([['EU', 100]])

// a player with ten games, this many of them on ada and the rest on bodvar
function player(brawlhallaId: number, adaGames: number, region: Region = 'EU'): SeasonPicks {
  const legends = [
    { legendId: ada, games: adaGames, wins: 0 },
    { legendId: bodvar, games: 10 - adaGames, wins: 0 },
  ]

  return {
    brawlhallaId,
    region,
    rating: 2100,
    observedAt: new Date('2026-12-22T12:00:00.000Z'),
    legends: legends.filter(({ games }) => games > 0),
  }
}

function players(firstId: number, count: number, adaGames: number, region?: Region): SeasonPicks[] {
  return Array.from({ length: count }, (_, index) => player(firstId + index, adaGames, region))
}

describe('legendChanges', () => {
  test('compares the players seen in both seasons, and nobody else', () => {
    // the ones who are new play only ada, and the ones who are gone played only bodvar
    const now = [...players(1, 10, 5), ...players(101, 50, 10)]
    const before = [...players(1, 10, 4), ...players(201, 50, 0)]
    const samples = sampleChanges(now, before)
    const [change] = legendChanges(samples, onlyEurope, ada)

    expect(samples.to.players).toBe(10)
    expect(change).toMatchObject({ scope: 'all' })
    expect(change?.from).toBeCloseTo(0.4, 10)
    expect(change?.to).toBeCloseTo(0.5, 10)
  })

  test('is certain when everybody moved the same way, however different their picks are', () => {
    const now = [...players(1, 10, 2), ...players(11, 10, 9)]
    const before = [...players(1, 10, 1), ...players(11, 10, 8)]
    const [change] = legendChanges(sampleChanges(now, before), onlyEurope, ada)

    expect(change?.margin).toBeCloseTo(0, 5)
  })

  test('has a margin that follows how differently the players moved', () => {
    // half of them went from nothing to half of their games, and the others stayed
    const now = [...players(1, 10, 5), ...players(11, 10, 0)]
    const [change] = legendChanges(sampleChanges(now, players(1, 20, 0)), onlyEurope, ada)

    expect(change).toMatchObject({ from: 0, to: 0.25 })
    expect(change?.margin).toBeCloseTo(1.96 * Math.sqrt((20 * 0.25 * 0.25) / 19 / 20), 10)

    // the same the other way, for a legend they stopped playing
    const [dropped] = legendChanges(sampleChanges(players(1, 20, 0), now), onlyEurope, ada)

    expect(dropped).toMatchObject({ from: 0.25, to: 0, margin: change?.margin })
  })

  test('counts a legend somebody dropped or picked up', () => {
    const samples = sampleChanges(players(1, 10, 10), players(1, 10, 0))

    expect(legendChanges(samples, onlyEurope, ada)[0]).toMatchObject({ from: 0, to: 1 })
    expect(legendChanges(samples, onlyEurope, bodvar)[0]).toMatchObject({ from: 1, to: 0 })
  })

  test('counts a player who moved in the region they play in now, and weighs regions by their ladder', () => {
    const now = [...players(1, 10, 10, 'EU'), ...players(11, 30, 0, 'BRZ')]
    const before = [...players(1, 5, 10, 'BRZ'), ...players(6, 5, 0, 'BRZ'), ...players(11, 30, 0, 'BRZ')]

    const ladder = new Map<Region, number>([
      ['EU', 300],
      ['BRZ', 100],
    ])

    const [change] = legendChanges(sampleChanges(now, before), ladder, ada)

    // half of the ten in europe took it up, and nobody in brazil, whose spread is taken from all forty
    const europeVariance = (10 * 0.25) / 9 / 10
    const brazilVariance = (5 - 25 / 40) / 39 / 30

    expect(change).toMatchObject({ from: 0.375, to: 0.75 })
    expect(change?.margin).toBeCloseTo(1.96 * Math.sqrt(0.75 ** 2 * europeVariance + 0.25 ** 2 * brazilVariance), 10)
  })

  test('leaves a region with a handful of pairs out of the worldwide change', () => {
    const now = [...players(1, 10, 5, 'EU'), ...players(11, 4, 10, 'JPN')]

    const ladder = new Map<Region, number>([
      ['EU', 1],
      ['JPN', 100],
    ])

    expect(legendChanges(sampleChanges(now, now), ladder, ada)[0]).toMatchObject({ from: 0.5, to: 0.5 })
  })

  test('a region needs enough players seen in both seasons for changes of its own', () => {
    const now = [...players(1, regionPlayersFloor, 5, 'EU'), ...players(1001, regionPlayersFloor, 5, 'US-E')]
    const samples = sampleChanges(now, now.slice(0, -1))
    const changes = legendChanges(samples, new Map([...onlyEurope, ['US-E', 100]]), ada)

    expect(changes.map(({ scope }) => scope)).toEqual(['all', 'EU'])
  })
})
