import type { Database } from '@brawltome/foundation'
import { acquireActiveLease } from '@brawltome/queue'
import type { CanonicalRankedEffect, FencedResult } from '../../domain/ranked-write'

export async function recordRankedCheck(
  database: Database,
  brawlhallaId: number,
  effect: CanonicalRankedEffect,
): Promise<FencedResult> {
  return database.sql.begin(async (sql) => {
    if (!(await acquireActiveLease(sql, effect))) {
      return 'lease-lost' as const
    }

    await sql`
      INSERT INTO players.ranked_profiles (brawlhalla_id, checked_at)
      VALUES (${brawlhallaId}, clock_timestamp())
      ON CONFLICT (brawlhalla_id) DO UPDATE SET checked_at = EXCLUDED.checked_at
    `

    return 'applied' as const
  })
}
