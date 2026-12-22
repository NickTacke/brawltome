import { describe, expect, test } from 'bun:test'
import type { ClanLeaderboard } from '../domain/previous-ranks'
import { addPreviousRanks } from '../domain/previous-ranks'

const guilds = Array.from({ length: 20 }, (_, index) => index + 1)

// the first guilds keep their rank, the others move down by one
function board(collectedOn: string, unmovedGuilds: number) {
  const entries = guilds.map((clanId) => ({ clanId, rank: clanId <= unmovedGuilds ? clanId : clanId + 1 }))

  return { collectedOn, entries }
}

const lastBoard: ClanLeaderboard = {
  collectedOn: '2026-12-23',
  entries: guilds.map((clanId) => ({ clanId, rank: clanId, previousRank: clanId + 50 })),
}

function previousRanks(unmovedGuilds: number, last: ClanLeaderboard | null = lastBoard, collectedOn = '2026-12-24') {
  return addPreviousRanks(board(collectedOn, unmovedGuilds), last)?.map(({ previousRank }) => previousRank) ?? null
}

describe('addPreviousRanks', () => {
  test('takes the last ranks once nearly every rank changed', () => {
    expect(previousRanks(0)).toEqual(guilds)
    expect(previousRanks(2)).toEqual(guilds)
  })

  test('keeps the ranks of the week before within a week', () => {
    const kept = guilds.map((clanId) => clanId + 50)

    expect(previousRanks(20)).toEqual(kept)
    expect(previousRanks(18)).toEqual(kept)
  })

  test('refuses a board read while the week turned over', () => {
    expect(previousRanks(17)).toBeNull()
    expect(previousRanks(10)).toBeNull()
    expect(previousRanks(3)).toBeNull()
  })

  test('has no previous rank for a guild that was not on the last board', () => {
    const newcomer = { clanId: 99, rank: 40 }
    const nextBoard = board('2026-12-24', 0)
    const entries = addPreviousRanks({ ...nextBoard, entries: [...nextBoard.entries, newcomer] }, lastBoard)

    expect(entries?.at(-1)).toEqual({ ...newcomer, previousRank: null })
  })

  test('has no previous ranks without a last board, or with one over a week old', () => {
    const none = guilds.map(() => null)

    expect(previousRanks(0, null)).toEqual(none)
    expect(previousRanks(0, { ...lastBoard, collectedOn: '2026-12-16' })).toEqual(none)
    expect(previousRanks(0, { ...lastBoard, collectedOn: '2026-12-17' })).toEqual(guilds)
  })
})
