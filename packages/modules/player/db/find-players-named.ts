import type { Sql } from '@brawltome/foundation'

type NameSearch = { text: string; among: readonly number[] }

// which of the listed players have the text in their current name. like the reads that name a player, it takes the name
// of their newest profile, and the one last seen on a leaderboard for a player without a profile
export async function findPlayersNamed(sql: Sql, { text, among }: NameSearch): Promise<number[]> {
  const rows = await sql<Array<{ brawlhalla_id: number }>>`
    WITH listed AS (SELECT unnest(${[...among]}::integer[]) AS brawlhalla_id)
    SELECT brawlhalla_id
    FROM (
      SELECT DISTINCT ON (brawlhalla_id) brawlhalla_id, player_name
      FROM (
        SELECT brawlhalla_id, player_name, last_success_at AS seen_at, 0 AS source_rank
        FROM listed
        JOIN players.career_profiles USING (brawlhalla_id)
        WHERE snapshot_source <> 'legacy-v2'
        UNION ALL
        SELECT brawlhalla_id, player_name, last_success_at, 1 AS source_rank
        FROM listed
        JOIN players.ranked_profiles USING (brawlhalla_id)
        UNION ALL
        SELECT brawlhalla_id, player_name, observed_at, 2 AS source_rank
        FROM listed
        JOIN players.leaderboard_name_observations USING (brawlhalla_id)
      ) named
      WHERE seen_at IS NOT NULL AND player_name IS NOT NULL
      ORDER BY brawlhalla_id, source_rank = 2, seen_at DESC, source_rank
    ) newest
    WHERE strpos(lower(player_name), lower(${text})) > 0
  `

  return rows.map(({ brawlhalla_id }) => brawlhalla_id)
}
