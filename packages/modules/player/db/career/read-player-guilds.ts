import type { Sql } from '@brawltome/foundation'

export type PlayerGuild = { id: number; name: string }

type GuildRow = { brawlhalla_id: number; guild_id: number; guild_name: string }

// the guild each player was in at their last career refresh; a player without one is left out
export async function readPlayerGuilds(
  sql: Sql,
  brawlhallaIds: readonly number[],
): Promise<ReadonlyMap<number, PlayerGuild>> {
  const rows = await sql<GuildRow[]>`
    SELECT brawlhalla_id, guild_id, guild_name
    FROM players.career_profiles
    WHERE brawlhalla_id = ANY(${[...brawlhallaIds]}::integer[])
      AND guild_id IS NOT NULL
      AND guild_name <> ''
  `

  return new Map(rows.map((row) => [row.brawlhalla_id, { id: row.guild_id, name: row.guild_name }]))
}
