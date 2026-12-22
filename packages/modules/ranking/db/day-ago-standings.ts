import type { Queryable } from '@brawltome/foundation'
import type { StandingCounts } from '../domain/day-change'
import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode } from '../domain/leaderboard-source'
import { longestDay, shortestDay } from './day-scans'
import { rowsByRating } from './rows-by-rating'

type ShownBoard = { mode: LeaderboardMode; scope: LeaderboardScope; schedule_window_at: Date }

type DayAgoRow = StandingCounts & { identityKey: string }

// the board's oldest scan of the day before the shown one, or none when it was scanned for less than most of a day
function dayAgoSnapshot(sql: Queryable, board: ShownBoard) {
  return sql`
    SELECT snapshot.id
    FROM rankings.snapshots snapshot
    JOIN rankings.generations generation
      ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
    WHERE generation.finalized
      AND generation.source = 'brawlhalla-v1-ranked-leaderboard'
      AND snapshot.mode = ${board.mode}
      AND snapshot.scope = ${board.scope}
      AND snapshot.row_count > 0
      AND generation.schedule_window_at >= ${board.schedule_window_at}::timestamptz - ${longestDay}::interval
      AND generation.schedule_window_at <= ${board.schedule_window_at}::timestamptz - ${shortestDay}::interval
    ORDER BY generation.schedule_window_at, generation.id
    LIMIT 1
  `
}

// where the asked rows stood a day ago, by identity key
export async function readDayAgoStandings(
  sql: Queryable,
  board: ShownBoard,
  identityKeys: readonly string[],
): Promise<ReadonlyMap<string, StandingCounts>> {
  const rows = await sql<DayAgoRow[]>`
    SELECT identity_key AS "identityKey", rating_standing AS standing, rating, peak_rating AS "peakRating", wins, losses
    FROM (${rowsByRating(sql, sql`(${dayAgoSnapshot(sql, board)})`)}) ranked
    WHERE identity_key = ANY(${[...identityKeys]}::text[])
  `

  return new Map(rows.map((row) => [row.identityKey, row]))
}
