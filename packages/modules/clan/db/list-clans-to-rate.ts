import type { Database } from '@brawltome/foundation'

export type ClanRoster = { clanId: number; memberIds: number[] }

// the clans rated longest ago with their members, those never rated first
export async function listClansToRate(database: Database, limit: number): Promise<ClanRoster[]> {
  const rows = await database.sql<ClanRoster[]>`
    SELECT clan.clan_id AS "clanId",
           ARRAY(SELECT brawlhalla_id FROM clans.members AS member WHERE member.clan_id = clan.clan_id) AS "memberIds"
    FROM clans.clans AS clan
    LEFT JOIN clans.ratings AS rated USING (clan_id)
    ORDER BY rated.rated_at NULLS FIRST, clan.clan_id
    LIMIT ${limit}
  `

  return [...rows]
}
