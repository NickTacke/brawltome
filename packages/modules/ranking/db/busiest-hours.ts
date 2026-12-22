import type { BusiestHoursContract } from '@brawltome/contracts'
import type { Queryable } from '@brawltome/foundation'
import type { RegionalLeaderboardScope } from '../domain/leaderboard-source'

const hoursPerDay = 24
const minutesPerHour = 60
// in hours, as a day in the session's time zone can last 25
const hoursPerWeek = 7 * hoursPerDay

// less than this says too little about the hour
const fewestScannedMinutes = 30

// with more hours missing, the busiest of the others may not be the region's busiest
const fewestKnownHours = 20

type HourRow = {
  region: RegionalLeaderboardScope
  hour: number
  games: number
  scanned_minutes: number
  recorded_hours: number
}

// recorded_hours is how far back the oldest recorded hour of any region goes, within the week
function readHourRows(sql: Queryable) {
  return sql<HourRow[]>`
    WITH week AS (
      SELECT region, hour_at, games, scanned_minutes
      FROM rankings.hourly_games
      WHERE hour_at > (SELECT max(hour_at) FROM rankings.hourly_games) - make_interval(hours => ${hoursPerWeek}::int)
    )
    SELECT region, extract(hour FROM hour_at AT TIME ZONE 'UTC')::int AS hour,
           sum(games)::int AS games, sum(scanned_minutes)::int AS scanned_minutes,
           (SELECT extract(epoch FROM max(hour_at) - min(hour_at)) / 3600 + 1 FROM week)::int AS recorded_hours
    FROM week
    GROUP BY 1, 2
    ORDER BY 1, 2
  `
}

// some hours are not scanned in full, so each counts for the minutes it was
function averageGames(row: HourRow | undefined): number | null {
  if (!row || row.scanned_minutes < fewestScannedMinutes) {
    return null
  }

  return Math.round((row.games * minutesPerHour) / row.scanned_minutes)
}

function averagePerHour(rows: HourRow[]): Array<number | null> {
  const rowByHour = new Map(rows.map((row) => [row.hour, row]))

  return Array.from({ length: hoursPerDay }, (_, hour) => averageGames(rowByHour.get(hour)))
}

// ranked 1v1 games the players on each region's board play, by hour of the day over the last week
export async function readBusiestHours(sql: Queryable): Promise<BusiestHoursContract> {
  const rows = await readHourRows(sql)
  const recordedHours = rows[0]?.recorded_hours

  if (recordedHours === undefined) {
    return null
  }

  const regions = [...Map.groupBy(rows, ({ region }) => region)]
    .map(([region, regionRows]) => ({ region, games: averagePerHour(regionRows) }))
    .filter(({ games }) => games.filter((count) => count !== null).length >= fewestKnownHours)

  return { days: Math.max(1, Math.round(recordedHours / hoursPerDay)), regions }
}
