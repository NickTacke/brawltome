import { describe, expect, test } from 'bun:test'
import { parseGuildLeaderboardPage } from '../domain/guild-leaderboard'

describe('parseGuildLeaderboardPage', () => {
  test('reads the id and rank of each guild, with or without a name', () => {
    const page = {
      guilds: [
        { guild_id: 7, name: 'Horns', rank: 1 },
        { guild_id: 9, rank: 4 },
      ],
    }

    expect(parseGuildLeaderboardPage(page)).toEqual([
      { clanId: 7, rank: 1 },
      { clanId: 9, rank: 4 },
    ])
  })

  test.each([
    ['no guild list', {}],
    ['an empty page', { guilds: [] }],
    ['a guild without an id', { guilds: [{ rank: 1 }] }],
    ['rank zero', { guilds: [{ guild_id: 7, rank: 0 }] }],
  ])('refuses %s', (_name, page) => {
    expect(() => parseGuildLeaderboardPage(page)).toThrow()
  })
})
