import { describe, expect, test } from 'bun:test'
import { playSessions } from '../domain/play-sessions'
import { pointsSince } from '../domain/rating-history'
import { onLadder, refreshed } from './fixtures/history-points'

const morning = onLadder('2026-12-24T08:00:00Z', 20, { wins: 10, rating: 2000 })
const noon = onLadder('2026-12-24T12:00:00Z', 23, { wins: 12, rating: 2030 })

describe('playSessions', () => {
  test('counts from the point before the first change', () => {
    const later = onLadder('2026-12-24T13:00:00Z', 26, { wins: 13, rating: 2015 })

    expect(playSessions({ before: morning, points: [noon, later] })).toEqual([
      { startedAt: noon.at, endedAt: later.at, games: 6, wins: 3, ratingChange: 15 },
    ])
  })

  test('goes on over a break of exactly 3 hours, and ends with a longer one', () => {
    const threeHoursLater = onLadder('2026-12-24T15:00:00Z', 25, { wins: 13, rating: 2050 })
    const aMomentMore = onLadder('2026-12-24T15:00:00.001Z', 25, { wins: 13, rating: 2050 })

    expect(playSessions({ before: morning, points: [noon, threeHoursLater] })).toEqual([
      { startedAt: noon.at, endedAt: threeHoursLater.at, games: 5, wins: 3, ratingChange: 50 },
    ])

    expect(playSessions({ before: morning, points: [noon, aMomentMore] })).toEqual([
      { startedAt: noon.at, endedAt: noon.at, games: 3, wins: 2, ratingChange: 30 },
      { startedAt: aMomentMore.at, endedAt: aMomentMore.at, games: 2, wins: 1, ratingChange: 20 },
    ])
  })

  test('has none for a first change with nothing to count from', () => {
    expect(playSessions({ before: null, points: [] })).toEqual([])
    expect(playSessions({ before: null, points: [noon] })).toEqual([])

    expect(playSessions({ before: null, points: [morning, noon] })).toMatchObject([{ startedAt: noon.at, games: 3 }])
  })

  test('skips the change after a refresh, whatever its games, as games before it can have gone unseen', () => {
    for (const games of [8, 21]) {
      const before = refreshed('2026-12-24T11:00:00Z', games)

      expect(playSessions({ before, points: [noon] })).toEqual([])
    }
  })

  test('counts a refresh after the last ladder point, but nothing after that refresh', () => {
    const refresh = refreshed('2026-12-24T12:30:00Z', 25, { wins: 13, rating: 2040 })
    const nextRefresh = refreshed('2026-12-24T12:50:00Z', 27, { wins: 15, rating: 2060 })

    expect(playSessions({ before: morning, points: [noon, refresh, nextRefresh] })).toEqual([
      { startedAt: noon.at, endedAt: refresh.at, games: 5, wins: 3, ratingChange: 40 },
    ])
  })

  test('skips a change from before the ladder history began, and counts the first one after', () => {
    const lastKnown = onLadder('2026-12-20T12:00:00Z', 20)
    const tooEarly = onLadder('2026-12-23T20:07:00Z', 22)
    const watched = onLadder('2026-12-23T20:30:00Z', 25)

    expect(playSessions({ before: lastKnown, points: [tooEarly] })).toEqual([])

    expect(playSessions({ before: lastKnown, points: [tooEarly, watched] })).toMatchObject([
      { startedAt: watched.at, games: 3 },
    ])
  })

  test('has the rest of a session that began before since', () => {
    const later = onLadder('2026-12-24T13:00:00Z', 26, { wins: 13, rating: 2015 })
    const history = pointsSince([morning, noon, later], new Date('2026-12-24T12:30:00Z'))

    expect(playSessions(history)).toEqual([
      { startedAt: later.at, endedAt: later.at, games: 3, wins: 1, ratingChange: -15 },
    ])
  })

  test('a new tier without a game is no session and joins no two', () => {
    const newTier = onLadder('2026-12-24T14:30:00Z', 23, { wins: 12, rating: 2030, tier: 'Valhallan' })
    const evening = onLadder('2026-12-24T17:00:00Z', 24, { wins: 13, rating: 2045 })

    expect(playSessions({ before: noon, points: [newTier] })).toEqual([])

    expect(playSessions({ before: morning, points: [noon, newTier, evening] })).toEqual([
      { startedAt: noon.at, endedAt: noon.at, games: 3, wins: 2, ratingChange: 30 },
      { startedAt: evening.at, endedAt: evening.at, games: 1, wins: 1, ratingChange: 15 },
    ])
  })

  test('counts games once when the ladder repeats an older answer in between', () => {
    const repeated = { ...morning, at: new Date('2026-12-24T12:10:00Z') }
    const shownAgain = { ...noon, at: new Date('2026-12-24T12:20:00Z') }

    expect(playSessions({ before: morning, points: [noon, repeated, shownAgain] })).toEqual([
      { startedAt: noon.at, endedAt: shownAgain.at, games: 3, wins: 2, ratingChange: 30 },
    ])

    expect(playSessions({ before: noon, points: [repeated] })).toEqual([])
  })
})
