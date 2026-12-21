import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { biggestClimbers } from '../src/components/stats/biggest-climbers'
import { HoursSection } from '../src/components/stats/HoursSection'
import { LegendDetail } from '../src/components/stats/LegendDetail'
import { LegendsSection } from '../src/components/stats/LegendsSection'
import {
  hasEnoughGames,
  hasLastSeason,
  legendsByShare,
  pickRateNote,
  pickScope,
  risesAndFalls,
  winRateNote,
} from '../src/components/stats/season-legends'
import { regionsBySize } from '../src/components/stats/stats-regions'
import { climberOf, climbersIn, hoursOf, laddersOf, legendOf, regionLadder, seasonOf } from './stats-fixtures'

function moved(legendNameKey: string, lastShare: number, share: number, changeMargin = 0.005) {
  return legendOf(legendNameKey, { picks: [{ scope: 'all', share, lastShare, changeMargin }] })
}

const firstSeason = seasonOf([
  legendOf('teros', { picks: [{ scope: 'all', share: 0.05, lastShare: null, changeMargin: null }] }),
])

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

  test('shows the global picks for a region without enough players', () => {
    const season = seasonOf([], {
      scopes: [
        { scope: 'all', players: 1000 },
        { scope: 'EU', players: 500 },
      ],
    })

    expect(pickScope(season, 'EU')).toBe('EU')
    expect(pickScope(season, 'JPN')).toBe('all')
  })

  test('sorts by the picks of the region', () => {
    const scopes = (all: number, europe: number) => [
      { scope: 'all' as const, share: all, lastShare: null, changeMargin: null },
      { scope: 'EU' as const, share: europe, lastShare: null, changeMargin: null },
    ]

    const season = seasonOf([
      legendOf('ada', { picks: scopes(0.05, 0.01) }),
      legendOf('teros', { picks: scopes(0.01, 0.05) }),
    ])

    expect(legendsByShare(season, 'all')[0]?.legendNameKey).toBe('ada')
    expect(legendsByShare(season, 'EU')[0]?.legendNameKey).toBe('teros')
  })

  test('says what the pick rate was only when it clearly changed', () => {
    expect(pickRateNote(moved('teros', 0.02, 0.05), 'all')).toBe('was 2.0%')
    expect(pickRateNote(moved('teros', 0.02, 0.021), 'all')).toBe('same as last season')
    expect(pickRateNote(firstSeason.legends[0] ?? legendOf('teros'), 'all')).toBe('this season')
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

  test('goes straight to pick rates without a last season', () => {
    expect(hasLastSeason(firstSeason)).toBe(false)

    const markup = renderToStaticMarkup(<LegendsSection season={firstSeason} region="all" />)

    expect(markup).toContain('1v1 pick rate this season')
    expect(markup).not.toContain('Changes')
  })

  test('says so while too few players were seen this season', () => {
    const markup = renderToStaticMarkup(<LegendsSection season={seasonOf([])} region="all" />)

    expect(markup).toContain('Too few Diamond players this season yet.')
  })
})

describe('LegendDetail', () => {
  const picksIn = (scope: 'all' | 'EU' | 'US-E') => ({ scope, share: 0.05, lastShare: 0.05, changeMargin: 0.01 })

  function detailOf(picks: Array<ReturnType<typeof picksIn>>): string {
    return renderToStaticMarkup(
      <LegendDetail legend={legendOf('teros', { picks })} region="all" onClose={() => undefined} />,
    )
  }

  test('compares regions once there are two to compare', () => {
    expect(detailOf([picksIn('all'), picksIn('US-E')])).not.toContain('US East')
    expect(detailOf([picksIn('all'), picksIn('US-E'), picksIn('EU')])).toContain('US East')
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

describe('HoursSection', () => {
  const regions = regionsBySize(laddersOf([regionLadder('1v1', 'BRZ', { 1500: 60 })]))

  test('leaves out a region without a day of scans', () => {
    const markup = renderToStaticMarkup(<HoursSection hours={[hoursOf('BRZ')]} regions={regions} region="JPN" />)

    expect(markup).toContain('Brazil')
    expect(markup).not.toContain('Japan')
  })
})
