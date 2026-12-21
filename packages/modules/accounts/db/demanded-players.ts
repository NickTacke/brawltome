import type { Sql } from '@brawltome/foundation'

// players someone pinned or linked as their primary player
export async function readDemandedPlayerIds(client: Sql): Promise<number[]> {
  const rows = await client.unsafe<Array<{ brawlhalla_id: number }>>(
    `SELECT brawlhalla_id::int FROM accounts.pinned_players
     UNION
     SELECT brawlhalla_id::int FROM accounts.primary_players
     ORDER BY brawlhalla_id`,
  )

  return rows.map(({ brawlhalla_id }) => brawlhalla_id)
}
