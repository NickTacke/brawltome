import { describe, expect, test } from 'bun:test'
import type { MatchSummaryContract } from '@brawltome/contracts'
import { queueLabel, resultFor, rowViewOf, shortAgo } from '../src/components/matches/list/match-row-model'

type Line = { slot: number; id: number; team?: number; deaths: number; isWinner: boolean; score?: number | null }

function matchOf(lines: Line[], overrides: Partial<MatchSummaryContract> = {}): MatchSummaryContract {
  return {
    id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f',
    patch: '11.01',
    mapName: 'Mishima Dojo',
    modeName: 'Stock',
    isRanked: true,
    isCustom: false,
    queue: 'ranked',
    hasTeams: false,
    stocks: 3,
    durationMs: 90_000,
    parsedAt: '2026-11-18T21:00:00.000Z',
    mapPictureUrl: null,
    players: lines.map((line) => ({
      slot: line.slot,
      brawlhallaId: line.id,
      name: `Player ${line.id}`,
      team: line.team ?? 0,
      legendId: 3,
      legendName: 'Ember',
      legendKey: 'ember',
      kos: 0,
      deaths: line.deaths,
      damageDealt: 100,
      score: line.score ?? null,
      isWinner: line.isWinner,
    })),
    ...overrides,
  }
}

const oneVsOne = matchOf([
  { slot: 1, id: 11, deaths: 3, isWinner: false },
  { slot: 2, id: 22, deaths: 1, isWinner: true },
])

test('nobody is not one of the players without an id', () => {
  const players = oneVsOne.players.map((player) => ({ ...player, brawlhallaId: null }))
  const unnamed = { ...oneVsOne, players }

  expect(resultFor(unnamed, null)).toBeNull()
  expect(rowViewOf(unnamed, null)).toMatchObject({ kind: 'versus', first: [{ isWinner: true }] })
})

describe('a match row', () => {
  test('puts the winners first when the visitor didn’t play, with the stocks each side took', () => {
    const view = rowViewOf(oneVsOne, null)

    expect(view).toMatchObject({ kind: 'versus', firstScore: 3, secondScore: 1 })
    expect(view.kind === 'versus' && view.first.map((player) => player.brawlhallaId)).toEqual([22])
  })

  test('has the stocks left between uneven sides, as the bigger one has more to lose', () => {
    const uneven = matchOf(
      [
        { slot: 1, id: 11, team: 1, deaths: 3, isWinner: false },
        { slot: 2, id: 22, team: 2, deaths: 3, isWinner: true },
        { slot: 3, id: 33, team: 2, deaths: 3, isWinner: true },
        { slot: 4, id: 44, team: 2, deaths: 2, isWinner: true },
      ],
      { hasTeams: true },
    )

    expect(rowViewOf(uneven, null)).toMatchObject({ kind: 'versus', firstScore: 1, secondScore: 0 })
  })

  test('puts the visitor’s side first in a match they played, win or lose', () => {
    const view = rowViewOf(oneVsOne, 11)

    expect(view).toMatchObject({ kind: 'versus', firstScore: 1, secondScore: 3 })
    expect(resultFor(oneVsOne, 11)).toEqual({ kind: 'lost' })
    expect(resultFor(oneVsOne, 22)).toEqual({ kind: 'won' })
    expect(resultFor(oneVsOne, 99)).toBeNull()
  })

  test('a player on both sides under one id leads with the side their result is told of', () => {
    const twice = matchOf([
      { slot: 1, id: 11, deaths: 3, isWinner: false },
      { slot: 2, id: 11, deaths: 1, isWinner: true },
    ])

    expect(rowViewOf(twice, 11)).toMatchObject({ kind: 'versus', firstScore: 1, secondScore: 3 })
    expect(resultFor(twice, 11)).toEqual({ kind: 'lost' })
  })

  test('keeps a 2v2 team together on one side', () => {
    const twos = matchOf(
      [
        { slot: 1, id: 11, team: 1, deaths: 3, isWinner: false },
        { slot: 2, id: 12, team: 2, deaths: 1, isWinner: true },
        { slot: 3, id: 13, team: 1, deaths: 3, isWinner: false },
        { slot: 4, id: 14, team: 2, deaths: 2, isWinner: true },
      ],
      { hasTeams: true },
    )

    const view = rowViewOf(twos, 13)

    expect(view.kind === 'versus' && view.first.map((player) => player.brawlhallaId)).toEqual([11, 13])
    expect(queueLabel(twos)).toBe('Ranked 2v2')
  })

  test('places a timed free for all by score and gives the visitor their place', () => {
    const freeForAll = matchOf(
      [
        { slot: 1, id: 11, deaths: 4, isWinner: false, score: 38 },
        { slot: 2, id: 12, deaths: 1, isWinner: true, score: 85 },
        { slot: 3, id: 13, deaths: 3, isWinner: false, score: 52 },
      ],
      { isRanked: false, queue: 'other', isCustom: true, stocks: null },
    )

    const view = rowViewOf(freeForAll, 13)

    expect(view.kind === 'freeForAll' && view.placed.map((player) => player.brawlhallaId)).toEqual([12, 13, 11])
    expect(resultFor(freeForAll, 13)).toEqual({ kind: 'place', place: 2 })
    expect(queueLabel(freeForAll)).toBe('Custom FFA')
  })

  test('players tied on score in a timed free for all share the place', () => {
    const tied = matchOf(
      [
        { slot: 1, id: 11, deaths: 1, isWinner: true, score: 60 },
        { slot: 2, id: 12, deaths: 2, isWinner: true, score: 60 },
        { slot: 3, id: 13, deaths: 3, isWinner: false, score: 20 },
      ],
      { stocks: null },
    )

    expect(resultFor(tied, 12)).toEqual({ kind: 'place', place: 1 })
    expect(resultFor(tied, 13)).toEqual({ kind: 'place', place: 3 })
  })

  test('teams in a timed match of three share the place of their scores together', () => {
    const teams = matchOf(
      [
        { slot: 1, id: 11, team: 1, deaths: 2, isWinner: true, score: 5 },
        { slot: 2, id: 12, team: 2, deaths: 3, isWinner: false, score: 40 },
        { slot: 3, id: 13, team: 3, deaths: 3, isWinner: false, score: 20 },
        { slot: 4, id: 14, team: 1, deaths: 1, isWinner: true, score: 60 },
        { slot: 5, id: 15, team: 2, deaths: 3, isWinner: false, score: 10 },
        { slot: 6, id: 16, team: 3, deaths: 3, isWinner: false, score: 21 },
      ],
      { hasTeams: true, stocks: null },
    )

    const places = teams.players.map((player) => resultFor(teams, player.brawlhallaId))

    expect(places).toEqual([1, 2, 3, 1, 2, 3].map((place) => ({ kind: 'place', place })))
  })

  // the summary doesn't say who went out first, so a stock free for all only knows who won
  test('a stock free for all gives the survivor the win and everyone else the loss, not a guessed place', () => {
    const stock = matchOf([
      { slot: 1, id: 11, deaths: 2, isWinner: true },
      { slot: 2, id: 12, deaths: 3, isWinner: false },
      { slot: 3, id: 13, deaths: 3, isWinner: false },
    ])

    expect(resultFor(stock, 11)).toEqual({ kind: 'won' })
    expect(resultFor(stock, 12)).toEqual({ kind: 'lost' })
    expect(resultFor(stock, 13)).toEqual({ kind: 'lost' })
  })

  test('a timed 1v1 shows the scores that decided it', () => {
    const timed = matchOf(
      [
        { slot: 1, id: 11, deaths: 2, isWinner: false, score: 40 },
        { slot: 2, id: 22, deaths: 3, isWinner: true, score: 61 },
      ],
      { stocks: null },
    )

    expect(rowViewOf(timed, null)).toMatchObject({ kind: 'versus', firstScore: 61, secondScore: 40 })
  })

  test('a match outside ranked that isn’t a custom game reads as unranked, whatever its queue', () => {
    expect(queueLabel(matchOf([], { isRanked: false, isCustom: false, queue: null }))).toBe('Unranked FFA')
    expect(queueLabel({ ...oneVsOne, isRanked: false, isCustom: true, queue: 'other' })).toBe('Custom 1v1')
  })

  test('a match both sides won is a draw', () => {
    const drawn = matchOf([
      { slot: 1, id: 11, deaths: 2, isWinner: true },
      { slot: 2, id: 22, deaths: 2, isWinner: true },
    ])

    expect(resultFor(drawn, 11)).toEqual({ kind: 'draw' })
  })
})

describe('how long ago', () => {
  const now = new Date('2026-11-18T22:00:00.000Z')

  test('reads as short as a list can show it', () => {
    expect(shortAgo('2026-11-18T21:59:30.000Z', now)).toBe('now')
    expect(shortAgo('2026-11-18T21:48:00.000Z', now)).toBe('12m')
    expect(shortAgo('2026-11-18T19:00:00.000Z', now)).toBe('3h')
    expect(shortAgo('2026-11-16T22:00:00.000Z', now)).toBe('2d')
    expect(shortAgo('2026-10-28T22:00:00.000Z', now)).toBe('3w')
    expect(shortAgo('2025-11-19T22:00:00.000Z', now)).toBe('52w')
    expect(shortAgo('2023-12-24T22:00:00.000Z', now)).toBe('2y')
  })
})
