import type { HourlyGamesContract } from '@brawltome/contracts'
import type { Queryable } from '@brawltome/foundation'
import type { RegionalLeaderboardScope } from '../domain/leaderboard-source'
import { dayScans } from './day-scans'
import { gamesByHour } from './hour-scans'

const hoursPerDay = 24
const minutesPerHour = 60

// less than this says too little about the hour
const fewestScannedMinutes = 30

type HourRow = { region: RegionalLeaderboardScope; hour: number; games: number; scanned_minutes: number }

function readHourRows(sql: Queryable) {
  return sql<HourRow[]>`
    SELECT region, extract(hour FROM hour_at AT TIME ZONE 'UTC')::int AS hour,
           sum(games)::int AS games, sum(scanned_minutes)::int AS scanned_minutes
    FROM (${gamesByHour(sql, dayScans(sql))}) hourly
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
