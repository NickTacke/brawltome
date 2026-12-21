import { describe, expect, test } from 'bun:test'
import { desktopPlayerRefreshKey, planPlayerRefresh } from '../../refresh/refresh-plan'

const now = Date.parse('2026-12-21T12:00:00.000Z')
const hourMs = 60 * 60 * 1000

function hoursAgo(hours: number): Date {
  return new Date(now - hours * hourMs)
}

describe('planPlayerRefresh', () => {
  test('plans nothing while ranked is under an hour old and stats under 12 hours', () => {
    const stored = {
      ranked: { lastSuccessAt: hoursAgo(0.5) },
      career: { lastSuccessAt: hoursAgo(11), snapshotSource: 'v0-player-snapshot' },
    }

    expect(planPlayerRefresh(42, stored, now)).toBeNull()
  })

  test('keeps a section exactly at its age limit, and refreshes it a millisecond later', () => {
    const atLimit = {
      ranked: { lastSuccessAt: hoursAgo(1) },
      career: { lastSuccessAt: hoursAgo(12), snapshotSource: 'v0-player-snapshot' },
    }

    expect(planPlayerRefresh(42, atLimit, now)).toBeNull()
    expect(planPlayerRefresh(42, atLimit, now + 1)?.staleSections).toEqual(['ranked', 'stats'])
  })

  test('refreshes each stale section, keyed on the stored times', () => {
    const rankedAt = hoursAgo(2)
    const statsAt = hoursAgo(13)

    const plan = planPlayerRefresh(
      42,
      { ranked: { lastSuccessAt: rankedAt }, career: { lastSuccessAt: statsAt, snapshotSource: 'v0-player-snapshot' } },
      now,
    )

    expect(plan).toEqual({
      staleSections: ['ranked', 'stats'],
      dedupeKey: `player:42:ranked:${rankedAt.getTime()}:stats:${statsAt.getTime()}:sections:ranked,stats`,
    })
  })

  test('refreshes a player never stored, with zero times in the key', () => {
    expect(planPlayerRefresh(42, { ranked: null, career: null }, now)).toEqual({
      staleSections: ['ranked', 'stats'],
      dedupeKey: 'player:42:ranked:0:stats:0:sections:ranked,stats',
    })
  })

  test('refreshes stats imported from V2 however recent', () => {
    const plan = planPlayerRefresh(
      42,
      { ranked: { lastSuccessAt: hoursAgo(0.5) }, career: { lastSuccessAt: hoursAgo(1), snapshotSource: 'legacy-v2' } },
      now,
    )

    expect(plan).toEqual({
      staleSections: ['stats'],
      dedupeKey: `player:42:ranked:${hoursAgo(0.5).getTime()}:stats:${hoursAgo(1).getTime()}:sections:stats`,
    })
  })
})

describe('desktopPlayerRefreshKey', () => {
  test('keys on the ranked time, zero when never stored', () => {
    expect(desktopPlayerRefreshKey(7, new Date(1_000))).toBe('desktop-player:7:ranked:1000')
    expect(desktopPlayerRefreshKey(7, null)).toBe('desktop-player:7:ranked:0')
  })
})
