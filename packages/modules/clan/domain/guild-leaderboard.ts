import { isSourceRecord, parseNonNegativeInteger } from './source-values'

export type ClanLeaderboardEntry = { clanId: number; rank: number }

function parsePositiveInteger(value: unknown, field: string): number {
  const parsed = parseNonNegativeInteger(value, field)

  if (parsed === 0) {
    throw new Error(`${field} must be positive`)
  }

  return parsed
}

// an empty page is refused too: the board is far longer than what is read of it
export function parseGuildLeaderboardPage(payload: unknown): ClanLeaderboardEntry[] {
  if (!isSourceRecord(payload) || !Array.isArray(payload.guilds) || payload.guilds.length === 0) {
    throw new Error('guild leaderboard page must list guilds')
  }

  return payload.guilds.map((guild, index) => {
    if (!isSourceRecord(guild)) {
      throw new Error(`leaderboard guild ${index} must be an object`)
    }

    return {
      clanId: parsePositiveInteger(guild.guild_id, `leaderboard guild ${index} guild_id`),
      rank: parsePositiveInteger(guild.rank, `leaderboard guild ${index} rank`),
    }
  })
}
