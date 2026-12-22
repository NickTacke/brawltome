import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { biggestClimbers } from '../src/components/stats/biggest-climbers'
import { LegendDetail } from '../src/components/stats/LegendDetail'
import { LegendsSection } from '../src/components/stats/LegendsSection'
import {
  hasEnoughGames,
  hasLastSeason,
  legendsByShare,
  pickSampleText,
  risesAndFalls,
  scopeFor,
  winRateNote,
} from '../src/components/stats/season-legends'
import { regionsBySize } from '../src/components/stats/stats-regions'
import { climberOf, climbersIn, laddersOf, legendOf, regionLadder, seasonOf } from './stats-fixtures'

function moved(legendNameKey: string, from: number, to: number, margin = 0.005) {
  return legendOf(legendNameKey, { changes: [{ scope: 'all', from, to, margin }] })
}

const firstSeason = seasonOf([legendOf('teros', { changes: [] })], { changeScopes: [] })

describe('season legends', () => {
  test('only legends that moved by more than their margin rose or fell, the biggest first', () => {
    const season = seasonOf([
      moved('ada', 0.02, 0.03),
      moved('teros', 0.02, 0.05),
      moved('diana', 0.05, 0.03),
      moved('orion', 0.02, 0.024),
    ])

    const { rises, falls } = risesAndFalls(season, 'all')

    expect(rises.map(({ legendNameKey }) => legendNameKey)).toEqual(['teros', 'ada'])
    expect(falls.map(({ legendNameKey }) => legendNameKey)).toEqual(['diana'])
  })

  test('shows the global numbers for a region without enough players', () => {
    const scopes = [{ scope: 'all' as const }, { scope: 'EU' as const }]

    expect(scopeFor(scopes, 'EU')).toBe('EU')
    expect(scopeFor(scopes, 'JPN')).toBe('all')
  })

  test('sorts by the picks of the region', () => {
    const scopes = (all: number, europe: number) => [
      { scope: 'all' as const, share: all },
      { scope: 'EU' as const, share: europe },
    ]

    const season = seasonOf([
      legendOf('ada', { picks: scopes(0.05, 0.01) }),
      legendOf('teros', { picks: scopes(0.01, 0.05) }),
    ])

    expect(legendsByShare(season, 'all')[0]?.legendNameKey).toBe('ada')
    expect(legendsByShare(season, 'EU')[0]?.legendNameKey).toBe('teros')
  })

  test('says how many of the Diamond players it has', () => {
    const withPlayers = (players: number) =>
      pickSampleText(seasonOf([], { scopes: [{ scope: 'all', players, ladderPlayers: 2426 }] }), 'all')

    expect(withPlayers(1315)).toBe('1,315 of 2,426 Diamond players')
    expect(withPlayers(2426)).toBe('all 2,426 Diamond players')
    // some reached diamond after the ladder was read
    expect(withPlayers(2430)).toBe('all 2,430 Diamond players')
  })

  test('reads a win rate against what the same players usually win', () => {
    expect(winRateNote(legendOf('teros', { winEdge: 0.02 }))).toBe('the same players win 58% overall')
    expect(winRateNote(legendOf('teros', { winEdge: 0.005 }))).toBe('about what the same players win overall')
  })

  test('says nothing about a win rate from a handful of players or a wide margin', () => {
    expect(hasEnoughGames(legendOf('teros', { players: 29, winEdgeMargin: 0 }))).toBe(false)
    expect(hasEnoughGames(legendOf('teros', { winEdgeMargin: 0.03 }))).toBe(false)
    expect(winRateNote(legendOf('teros', { players: 29 }))).toBe('too few games to compare yet')
  })

  test('has only pick rates without a last season', () => {
    expect(hasLastSeason(firstSeason)).toBe(false)

    const markup = renderToStaticMarkup(<LegendsSection season={firstSeason} region="all" />)

    expect(markup).toContain('1,304 of 2,426 Diamond players')
    expect(markup).not.toContain('Changes')
  })

  test('says so while too few players were seen this season', () => {
    const markup = renderToStaticMarkup(<LegendsSection season={seasonOf([])} region="all" />)

    expect(markup).toContain('Too few Diamond players this season yet.')
  })
})

describe('LegendDetail', () => {
  const season = seasonOf([])
  const picksIn = (scope: 'all' | 'EU' | 'US-E') => ({ scope, share: 0.05 })

  function detailOf(legend: ReturnType<typeof legendOf>): string {
    return renderToStaticMarkup(<LegendDetail season={season} legend={legend} region="all" onClose={() => undefined} />)
  }

  test('compares regions once there are two to compare', () => {
    expect(detailOf(legendOf('teros', { picks: [picksIn('all'), picksIn('US-E')] }))).not.toContain('US East')

    expect(detailOf(legendOf('teros', { picks: [picksIn('all'), picksIn('US-E'), picksIn('EU')] }))).toContain(
      'US East',
    )
  })

  test('says how the same players changed, and when that is too close to call', () => {
    expect(detailOf(moved('teros', 0.02, 0.05))).toContain('2.0 → 5.0%')
    expect(detailOf(moved('teros', 0.02, 0.05))).toContain('among the same players')
    expect(detailOf(moved('teros', 0.02, 0.021))).toContain('same players, too close to call')
    expect(detailOf(legendOf('teros', { changes: [] }))).not.toContain('Since last season')
  })
})

describe('regionsBySize', () => {
  test('puts all regions together first, then the ones with the most 1v1 players', () => {
    const ladders = laddersOf([
      regionLadder('1v1', 'EU', { 1500: 40 }),
      regionLadder('1v1', 'BRZ', { 1500: 60 }),
      regionLadder('2v2', 'EU', { 1500: 900 }),
    ])

    expect(
      regionsBySize(ladders)
        .slice(0, 3)
        .map(({ value, detail }) => [value, detail]),
    ).toEqual([
      ['all', '100'],
      ['BRZ', '60'],
      ['EU', '40'],
    ])
  })
})

describe('biggestClimbers', () => {
  const regions = [
    climbersIn('EU', [climberOf(1, 100), climberOf(2, 90)]),
    climbersIn('BRZ', [climberOf(3, 95), climberOf(1, 120)]),
  ]

  test('mixes the regions by elo gained and lists somebody on two boards once', () => {
    const climbers = biggestClimbers(regions, 'all', 6)

    expect(climbers.map(({ brawlhallaId, region }) => [brawlhallaId, region])).toEqual([
      [1, 'BRZ'],
      [3, 'BRZ'],
      [2, 'EU'],
    ])
  })

  test('keeps to one region, and to the number asked for', () => {
    expect(biggestClimbers(regions, 'EU', 1).map(({ brawlhallaId }) => brawlhallaId)).toEqual([1])
    expect(biggestClimbers(regions, 'JPN', 6)).toEqual([])
  })
})
