import type { Database } from '@brawltome/foundation'

export function createPostgresPlayerFreshness(database: Database) {
  const client = database.sql

  return {
    // When each player's full V0 profile was last refreshed: the older of the ranked and career refreshes, or null if
    // either never succeeded (a legacy-v2 career was never fetched from V0).
    async lastRefreshedById(brawlhallaIds: readonly number[]): Promise<Map<number, Date | null>> {
      const ids = [...new Set(brawlhallaIds)]
      const refreshed = new Map<number, Date | null>(ids.map((brawlhallaId) => [brawlhallaId, null]))

      if (ids.length === 0) {
        return refreshed
      }

      const rows = await client<Array<{ brawlhalla_id: number; refreshed_at: Date | null }>>`
        SELECT requested.brawlhalla_id,
               CASE
                 WHEN ranked.last_success_at IS NULL OR career.last_success_at IS NULL
                   OR career.snapshot_source = 'legacy-v2' THEN NULL
                 ELSE LEAST(ranked.last_success_at, career.last_success_at)
               END AS refreshed_at
        FROM unnest(${ids}::integer[]) AS requested(brawlhalla_id)
        LEFT JOIN players.ranked_profiles ranked USING (brawlhalla_id)
        LEFT JOIN players.career_profiles career USING (brawlhalla_id)
      `

      for (const row of rows) {
        refreshed.set(row.brawlhalla_id, row.refreshed_at)
      }

      return refreshed
    },

    // When each player's 1v1 leaderboard standing last changed: a ranked game played. Players never seen on the
    // leaderboard are absent.
    async lastPlayedById(brawlhallaIds: readonly number[]): Promise<Map<number, Date>> {
      const ids = [...new Set(brawlhallaIds)]

      if (ids.length === 0) {
        return new Map()
      }

      const rows = await client<Array<{ brawlhalla_id: number; observed_at: Date }>>`
        SELECT brawlhalla_id, observed_at
        FROM players.leaderboard_ranked_observations
        WHERE brawlhalla_id = ANY(${ids}::integer[])
      `

      return new Map(rows.map((row) => [row.brawlhalla_id, row.observed_at]))
    },
  }
}

export type PostgresPlayerFreshness = ReturnType<typeof createPostgresPlayerFreshness>
