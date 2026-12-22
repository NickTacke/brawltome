import type { Queryable } from '@brawltome/foundation'
import { gamesByHour, longestComparedSpan } from './hour-scans'

// each region's 1v1 scans since its last recorded hour, and the ones before it that a new hour is compared with
function unrecordedScans(sql: Queryable) {
  return sql`
    SELECT snapshot.id, snapshot.scope, generation.schedule_window_at
    FROM rankings.snapshots snapshot
    JOIN rankings.generations generation
      ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
    LEFT JOIN (
      SELECT region, max(hour_at) AS last_hour_at FROM rankings.hourly_games GROUP BY region
    ) recorded ON recorded.region = snapshot.scope
    WHERE generation.finalized
      AND generation.source = 'brawlhalla-v1-ranked-leaderboard'
      AND snapshot.mode = '1v1'
      AND snapshot.scope <> 'all'
      -- an empty board says nothing about who plays
      AND snapshot.row_count > 0
      AND generation.schedule_window_at
            >= COALESCE(recorded.last_hour_at + interval '1 hour' - ${longestComparedSpan}::interval, '-infinity')
  `
}

// keeps the games of every hour that is over, before retention deletes the scans they are counted from. an hour is
// written once, and only after a scan past its end, so it can't be missing its last minutes
export async function recordHourlyGames(sql: Queryable): Promise<number> {
  const { count } = await sql`
    WITH scans AS MATERIALIZED (${unrecordedScans(sql)}),
    newest AS (SELECT scope, max(schedule_window_at) AS window_at FROM scans GROUP BY scope),
    recorded AS (SELECT region, max(hour_at) AS last_hour_at FROM rankings.hourly_games GROUP BY region)
    INSERT INTO rankings.hourly_games (region, hour_at, games, scanned_minutes)
    SELECT hourly.region, hourly.hour_at, hourly.games, hourly.scanned_minutes
    FROM (${gamesByHour(sql, sql`SELECT * FROM scans`)}) hourly
    JOIN newest ON newest.scope = hourly.region
    LEFT JOIN recorded ON recorded.region = hourly.region
    WHERE hourly.hour_at + interval '1 hour' <= newest.window_at
      AND hourly.hour_at > COALESCE(recorded.last_hour_at, '-infinity')
    ON CONFLICT (region, hour_at) DO NOTHING
  `

  return count
}
