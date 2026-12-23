import { describe, expect, test } from 'bun:test'
import { pointsSince, withRefreshes } from '../domain/rating-history'
import { onLadder, refreshed } from './fixtures/history-points'

const first = onLadder('2026-12-24T12:00:00Z', 20)
const last = onLadder('2026-12-24T18:00:00Z', 30)
const ladder = [first, last]

const withRefresh = (at: string, games: number) => withRefreshes(ladder, [refreshed(at, games)])

describe('withRefreshes', () => {
  test('adds the refreshes before the first ladder point and after the last', () => {
    const before = refreshed('2026-12-24T09:00:00Z', 8)
    const after = refreshed('2026-12-24T18:20:00Z', 33)

    expect(withRefreshes(ladder, [before, after])).toEqual([before, first, last, after])
  })

  test('ignores a refresh between two ladder points', () => {
    expect(withRefresh('2026-12-24T15:00:00Z', 25)).toEqual(ladder)
  })

  test('ignores a refresh with the games of the point next to it', () => {
    expect(withRefresh('2026-12-24T11:00:00Z', 20)).toEqual(ladder)
    expect(withRefresh('2026-12-24T19:00:00Z', 30)).toEqual(ladder)

    const seen = refreshed('2026-12-24T09:00:00Z', 8)
    const seenAgain = refreshed('2026-12-24T10:00:00Z', 8)

    expect(withRefreshes(ladder, [seen, seenAgain])).toEqual([seen, ...ladder])
    expect(withRefreshes([], [seen, seenAgain])).toEqual([seen])
  })

  test('ignores a refresh that repeats an older V0 answer', () => {
    expect(withRefresh('2026-12-24T18:10:00Z', 28)).toEqual(ladder)
  })

  test('keeps the tier of a Valhallan ladder point after it, where V0 says Diamond', () => {
    const valhallan = onLadder('2026-12-24T18:00:00Z', 30, { tier: 'Valhallan' })

    const refreshes = [
      refreshed('2026-12-24T09:00:00Z', 8, { tier: 'Diamond' }),
      refreshed('2026-12-24T19:00:00Z', 33, { tier: 'Diamond' }),
      refreshed('2026-12-24T20:00:00Z', 40, { tier: 'Platinum 5' }),
    ]

    const tiers = withRefreshes([valhallan], refreshes).map(({ tier }) => tier)

    expect(tiers).toEqual(['Diamond', 'Valhallan', 'Valhallan', 'Platinum 5'])
  })
})

describe('pointsSince', () => {
  test('gives every point and none before without a time', () => {
    expect(pointsSince(ladder)).toEqual({ before: null, points: ladder })
  })

  test('splits at the time, which a point can be exactly at', () => {
    expect(pointsSince(ladder, last.at)).toEqual({ before: first, points: [last] })
    expect(pointsSince(ladder, first.at)).toEqual({ before: null, points: ladder })
  })
})
