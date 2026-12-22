import type { Queryable } from '@brawltome/foundation'

// retention keeps a day of scans, so the oldest one left is a bit less than a day back
export const longestDay = '24 hours'
export const shortestDay = '20 hours'

// each region's 1v1 scans of the last day, counted back from its newest one. a region that scanned for less than most
// of a day is left out, and an empty board says nothing about who plays
export function dayScans(sql: Queryable) {
  return sql`
    SELECT id, scope, schedule_window_at, observed_at
    FROM (
      SELECT *, min(schedule_window_at) OVER (PARTITION BY scope) AS oldest_window_at
      FROM (
        SELECT snapshot.id, snapshot.scope, generation.schedule_window_at, generation.observed_at,
               max(generation.schedule_window_at) OVER (PARTITION BY snapshot.scope) AS newest_window_at
        FROM rankings.snapshots snapshot
        JOIN rankings.generations generation
          ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
        WHERE generation.finalized
          AND generation.source = 'brawlhalla-v1-ranked-leaderboard'
          AND snapshot.mode = '1v1'
          AND snapshot.scope <> 'all'
          AND snapshot.row_count > 0
      ) scan
      WHERE schedule_window_at >= newest_window_at - ${longestDay}::interval
    ) day_scan
    WHERE newest_window_at - oldest_window_at >= ${shortestDay}::interval
  `
}
