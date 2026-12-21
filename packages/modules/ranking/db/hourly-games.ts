import type { HourlyGamesContract } from '@brawltome/contracts'
import type { Queryable } from '@brawltome/foundation'
import type { RegionalLeaderboardScope } from '../domain/leaderboard-source'
import { dayScans } from './day-scans'

const hoursPerDay = 24
const minutesPerHour = 60

// less than this says too little about the hour
const fewestScannedMinutes = 30

// after a longer gap nobody can tell in which hour the games were played
const longestComparedSpan = '2 hours'

type HourRow = { region: RegionalLeaderboardScope; hour: number; games: number; scanned_minutes: number }

// a scan on the hour closes the hour before it. only the last scan of each hour is read, and the day's first to count
// from: reading every scan takes six times as long and finds a tenth more games
function hourEndScans(sql: Queryable) {
  return sql`
    SELECT id, scope, schedule_window_at, hour_at,
           schedule_window_at - lag(schedule_window_at) OVER (PARTITION BY scope ORDER BY schedule_window_at) AS span
    FROM (
      SELECT *, max(schedule_window_at) OVER (PARTITION BY scope, hour_at) AS last_window_at
      FROM (
        SELECT *, date_trunc('hour', schedule_window_at - interval '1 second', 'UTC') AS hour_at,
               min(schedule_window_at) OVER (PARTITION BY scope) AS first_window_at
        FROM (${dayScans(sql)}) scan
      ) scan
    ) scan
    WHERE schedule_window_at IN (first_window_at, last_window_at)
  `
}

// a player whose games went down was reset
function readHourRows(sql: Queryable) {
  return sql<HourRow[]>`
    WITH hour_ends AS (${hourEndScans(sql)}),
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
    SELECT hour_end.scope AS region,
           extract(hour FROM hour_end.hour_at AT TIME ZONE 'UTC')::int AS hour,
           COALESCE(sum(played.games), 0)::int AS games,
           COALESCE(sum(extract(epoch FROM hour_end.span) / 60), 0)::int AS scanned_minutes
    FROM hour_ends hour_end
    LEFT JOIN played ON played.id = hour_end.id
    WHERE hour_end.span <= ${longestComparedSpan}::interval
    GROUP BY 1, 2
    ORDER BY 1, 2
  `
}

// the hour the day begins and ends in is usually not scanned in full, so every hour is brought to sixty minutes
function gamesPerHour(row: HourRow | undefined): number | null {
  if (!row || row.scanned_minutes < fewestScannedMinutes) {
    return null
  }

  return Math.round((row.games * minutesPerHour) / row.scanned_minutes)
}

// ranked 1v1 games the players on each region's board played, by hour of the day
export async function readHourlyGames(sql: Queryable): Promise<HourlyGamesContract> {
  const rowsByRegion = Map.groupBy(await readHourRows(sql), ({ region }) => region)

  return [...rowsByRegion].map(([region, rows]) => {
    const rowByHour = new Map(rows.map((row) => [row.hour, row]))

    return { region, games: Array.from({ length: hoursPerDay }, (_, hour) => gamesPerHour(rowByHour.get(hour))) }
  })
}
