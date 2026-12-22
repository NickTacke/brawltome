import type { Queryable } from '@brawltome/foundation'
import type { dayScans } from './day-scans'

// after a longer gap nobody can tell in which hour the games were played
export const longestComparedSpan = '2 hours'

// a query with an id, scope and schedule_window_at for each scan
type Scans = ReturnType<typeof dayScans>

// a scan on the hour closes the hour before it. only the last scan of each hour is read, and the first of all to count
// from: reading every scan takes six times as long and finds a tenth more games
function hourEndScans(sql: Queryable, scans: Scans) {
  return sql`
    SELECT id, scope, schedule_window_at, hour_at,
           schedule_window_at - lag(schedule_window_at) OVER (PARTITION BY scope ORDER BY schedule_window_at) AS span
    FROM (
      SELECT *, max(schedule_window_at) OVER (PARTITION BY scope, hour_at) AS last_window_at
      FROM (
        SELECT *, date_trunc('hour', schedule_window_at - interval '1 second', 'UTC') AS hour_at,
               min(schedule_window_at) OVER (PARTITION BY scope) AS first_window_at
        FROM (${scans}) scan
      ) scan
    ) scan
    WHERE schedule_window_at IN (first_window_at, last_window_at)
  `
}

// the games of the listed players by region and hour. a player whose games went down was reset
export function gamesByHour(sql: Queryable, scans: Scans) {
  return sql`
    WITH hour_ends AS (${hourEndScans(sql, scans)}),
    seen AS (
      SELECT hour_end.id, listed.wins + listed.losses AS games,
             lag(listed.wins + listed.losses) OVER earlier AS previous_games,
             hour_end.schedule_window_at - lag(hour_end.schedule_window_at) OVER earlier AS since_previous
      FROM hour_ends hour_end
      JOIN rankings.snapshot_rows listed ON listed.snapshot_id = hour_end.id
      WINDOW earlier AS (
        PARTITION BY hour_end.scope, listed.identity_key ORDER BY hour_end.schedule_window_at
      )
    ), played AS (
      SELECT id, sum(games - previous_games) AS games
      FROM seen
      WHERE games > previous_games
        AND since_previous <= ${longestComparedSpan}::interval
      GROUP BY id
    )
    SELECT hour_end.scope AS region, hour_end.hour_at,
           COALESCE(sum(played.games), 0)::int AS games,
           COALESCE(sum(extract(epoch FROM hour_end.span) / 60), 0)::int AS scanned_minutes
    FROM hour_ends hour_end
    LEFT JOIN played ON played.id = hour_end.id
    WHERE hour_end.span <= ${longestComparedSpan}::interval
    GROUP BY 1, 2
  `
}
