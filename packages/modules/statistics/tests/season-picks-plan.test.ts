import { describe, expect, test } from 'bun:test'
import type { LadderStanding } from '@brawltome/player'
import type { CheckedPlayer } from '../domain/season-picks-plan'
import { isV1Busy, playersDue } from '../domain/season-picks-plan'

const now = new Date('2026-07-10T12:00:00.000Z')
const hourMs = 60 * 60 * 1000

function at(hoursAgo: number): Date {
  return new Date(now.getTime() - hoursAgo * hourMs)
}

function standing(brawlhallaId: number, { playedHoursAgo = 1000, region = 'EU' as const } = {}): LadderStanding {
  return { brawlhallaId, region, rating: 1800, changedAt: at(playedHoursAgo) }
}

type Read = { hoursAgo: number; seenHoursAgo?: number; rating?: number; hasLegendRatings?: boolean }

function checked(
  brawlhallaId: number,
  { hoursAgo, seenHoursAgo, rating = 1800, hasLegendRatings = true }: Read,
): CheckedPlayer {
  const player = { brawlhallaId, region: 'EU' as const, checkedAt: at(hoursAgo), hasLegendRatings }

  return seenHoursAgo === undefined
    ? { ...player, observedAt: null, rating: null }
    : { ...player, observedAt: at(seenHoursAgo), rating }
}

function idsOf(standings: LadderStanding[], checkedPlayers: CheckedPlayer[]) {
  return playersDue(standings, checkedPlayers, now).map(({ brawlhallaId }) => brawlhallaId)
}

// nobody has played since they were read
function idsDue(ids: number[], checkedPlayers: CheckedPlayer[]) {
  return idsOf(
    ids.map((id) => standing(id)),
    checkedPlayers,
  )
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

  test('reads a player again an hour after the last read once they have played', () => {
    const played = standing(1, { playedHoursAgo: 0.5 })
    const justRead = standing(2, { playedHoursAgo: 0.5 })
    const idle = standing(3, { playedHoursAgo: 25 })

    const reads = [
      checked(1, { hoursAgo: 1, seenHoursAgo: 1 }),
      checked(2, { hoursAgo: 0.9, seenHoursAgo: 0.9 }),
      checked(3, { hoursAgo: 24, seenHoursAgo: 24 }),
    ]

    expect(idsOf([played, justRead, idle], reads)).toEqual([1])
  })

  test('lets a player who failed wait a day, also when they have played', () => {
    const played = standing(1, { playedHoursAgo: 0.5 })

    expect(idsOf([played], [checked(1, { hoursAgo: 23, seenHoursAgo: 30 })])).toEqual([])
    expect(idsOf([played], [checked(1, { hoursAgo: 24, seenHoursAgo: 30 })])).toEqual([1])
  })

  test('reads a player again who dropped below the floor, but not one who was already below it', () => {
    const dropped = checked(1, { hoursAgo: 24, seenHoursAgo: 24, rating: 1800 })
    const justDropped = checked(2, { hoursAgo: 23, seenHoursAgo: 23, rating: 1800 })
    const below = checked(3, { hoursAgo: 24, seenHoursAgo: 24, rating: 1799 })

    expect(idsDue([], [dropped, justDropped, below])).toEqual([1])
  })

  test('reads a player on the ladder again whose legend ratings were not kept', () => {
    const read = { hoursAgo: 24, seenHoursAgo: 24, rating: 1799, hasLegendRatings: false }

    expect(idsDue([1], [checked(1, read), checked(2, read)])).toEqual([1])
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
    const due = playersDue([{ ...standing(1), region: 'US-E' }], [moved, gone], now)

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

test('V1 is busy above 1,500 calls', () => {
  expect(isV1Busy(1500)).toBe(false)
  expect(isV1Busy(1501)).toBe(true)
})
