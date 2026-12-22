import { describe, expect, test } from 'bun:test'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import type { CheckedPlayer } from '../domain/season-picks-plan'
import { platinumSampleSizes, playersDue } from '../domain/season-picks-plan'

const now = new Date('2026-07-10T12:00:00.000Z')
const hourMs = 60 * 60 * 1000

function players(...ids: number[]) {
  return ids.map((brawlhallaId) => ({ brawlhallaId, region: 'EU' as const }))
}

function checked(brawlhallaId: number, { hoursAgo, seenHoursAgo }: { hoursAgo: number; seenHoursAgo?: number }) {
  const at = (hours: number) => new Date(now.getTime() - hours * hourMs)
  const observedAt = seenHoursAgo === undefined ? null : at(seenHoursAgo)

  return { brawlhallaId, region: 'EU', checkedAt: at(hoursAgo), observedAt } satisfies CheckedPlayer
}

function idsDue(ids: number[], checkedPlayers: CheckedPlayer[]) {
  return playersDue(players(...ids), checkedPlayers, now).map(({ brawlhallaId }) => brawlhallaId)
}

describe('playersDue', () => {
  test('keeps the order of players nobody has read', () => {
    expect(idsDue([3, 1, 2], [])).toEqual([3, 1, 2])
  })

  test('reads a player again after six days, also when they left the ladder', () => {
    const sixDays = checked(1, { hoursAgo: 144, seenHoursAgo: 144 })
    const almost = checked(2, { hoursAgo: 143, seenHoursAgo: 143 })

    expect(idsDue([2], [sixDays, almost])).toEqual([1])
  })

  test('tries a player who failed again after a day, also when an earlier read worked', () => {
    const never = checked(1, { hoursAgo: 24 })
    const earlier = checked(2, { hoursAgo: 24, seenHoursAgo: 168 })
    const tooSoon = [checked(3, { hoursAgo: 23 }), checked(4, { hoursAgo: 23, seenHoursAgo: 168 })]

    expect(idsDue([1, 2, 3, 4], [never, earlier, ...tooSoon])).toEqual([1, 2])
  })

  test('takes the region from the ladder, and the last known one of a player who left it', () => {
    const moved = checked(1, { hoursAgo: 200, seenHoursAgo: 200 })
    const gone = checked(2, { hoursAgo: 150, seenHoursAgo: 150 })
    const due = playersDue([{ brawlhallaId: 1, region: 'US-E' }], [moved, gone], now)

    expect(due.map(({ brawlhallaId, region }) => [brawlhallaId, region])).toEqual([
      [1, 'US-E'],
      [2, 'EU'],
    ])
  })

  test('puts new players first, then those who failed, then the oldest picks', () => {
    const old = checked(1, { hoursAgo: 200, seenHoursAgo: 200 })
    const oldest = checked(2, { hoursAgo: 300, seenHoursAgo: 300 })
    const failed = checked(4, { hoursAgo: 30 })

    expect(idsDue([1, 2, 3, 4], [old, oldest, failed])).toEqual([3, 4, 2, 1])
  })
})

describe('platinumSampleSizes', () => {
  test('takes 400 of every region, and more from the big ones by their ladder', () => {
    const ladder = new Map<RankedRegion, number>([
      ['US-E', 6000],
      ['EU', 3000],
      ['JPN', 1000],
    ])

    expect([...platinumSampleSizes(ladder)]).toEqual([
      ['US-E', 1500],
      ['EU', 750],
      ['JPN', 400],
    ])
  })

  test('has nothing to take from an empty ladder', () => {
    expect(platinumSampleSizes(new Map()).size).toBe(0)
  })
})
