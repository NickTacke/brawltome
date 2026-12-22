import { describe, expect, test } from 'bun:test'
import type { ClanLeaderboard } from '../domain/previous-ranks'
import { addPreviousRanks } from '../domain/previous-ranks'

const guilds = Array.from({ length: 20 }, (_, index) => index + 1)

// every guild stands so many places below its id, which makes each week's ranks differ from another's
function board(placesBelow: number) {
  return guilds.map((clanId) => ({ clanId, rank: clanId + placesBelow }))
}

function previousRanks(entries: ClanLeaderboard['entries'], earlierBoards: ClanLeaderboard[]) {
  return addPreviousRanks(entries, earlierBoards).map(({ previousRank }) => previousRank)
}

const lastWeek = { collectedOn: '2026-12-23', entries: board(1) }
const twoWeeksAgo = { collectedOn: '2026-12-16', entries: board(2) }

describe('addPreviousRanks', () => {
  test('takes the ranks of the last board of another week', () => {
    const thisWeek = [
      { collectedOn: '2026-12-25', entries: board(0) },
      { collectedOn: '2026-12-24', entries: board(0) },
    ]

    expect(previousRanks(board(0), [lastWeek, twoWeeksAgo])).toEqual(guilds.map((clanId) => clanId + 1))
    expect(previousRanks(board(0), [...thisWeek, lastWeek, twoWeeksAgo])).toEqual(guilds.map((clanId) => clanId + 1))
  })

  test('still knows another week when some guilds kept their rank', () => {
    const entries = board(0).map((entry) => (entry.clanId <= 5 ? { ...entry, rank: entry.rank + 1 } : entry))

    expect(previousRanks(entries, [lastWeek])).toEqual(guilds.map((clanId) => clanId + 1))
  })

  test('takes a board on which a few guilds moved for one of the same week', () => {
    const entries = board(0).map((entry) => (entry.clanId <= 5 ? { ...entry, rank: entry.rank + 1 } : entry))
    const sameWeek = { collectedOn: '2026-12-24', entries: board(0) }

    expect(previousRanks(entries, [sameWeek, twoWeeksAgo])).toEqual(guilds.map((clanId) => clanId + 2))
  })

  test('has no previous rank for a guild that was not on that board', () => {
    const newcomer = { clanId: 99, rank: 40 }

    expect(addPreviousRanks([...board(0), newcomer], [lastWeek]).at(-1)).toEqual({ ...newcomer, previousRank: null })
  })

  test('has no previous ranks while every earlier board is of the same week', () => {
    const none = guilds.map(() => null)

    expect(previousRanks(board(0), [])).toEqual(none)
    expect(previousRanks(board(0), [{ collectedOn: '2026-12-24', entries: board(0) }])).toEqual(none)
  })
})
