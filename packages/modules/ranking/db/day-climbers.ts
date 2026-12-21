import type { Queryable, Sql } from '@brawltome/foundation'
import type { RegionalLeaderboardScope } from '../domain/leaderboard-source'
import { cutOffRating } from './cut-off-rating'
import { rowsByRating } from './rows-by-rating'

export const dayClimberCount = 8

export type DayClimber = {
  brawlhallaId: number
  name: string
  fromRating: number
  toRating: number
  fromPlace: number
  toPlace: number
}

export type RegionDayClimbers = {
  region: RegionalLeaderboardScope
  from: Date
  to: Date
  climbers: DayClimber[]
}

type ComparedBoards = { scope: RegionalLeaderboardScope; first_id: string; last_id: string; from: Date; to: Date }

type ClimberRow = {
  scope: RegionalLeaderboardScope
  brawlhalla_id: number
  name: string
  from_rating: number
  to_rating: number
  from_place: number
  to_place: number
}

// retention keeps a day of scans, so the oldest one left is a bit less than a day back
const longestDay = '24 hours'
const shortestDay = '20 hours'

// each region's newest 1v1 scan and its oldest of the day before that. a region that scanned for less than most of a
// day is left out
function readComparedBoards(sql: Queryable) {
  return sql<ComparedBoards[]>`
    WITH scans AS (
      SELECT snapshot.id, snapshot.scope, generation.schedule_window_at, generation.observed_at,
             max(generation.schedule_window_at) OVER (PARTITION BY snapshot.scope) AS newest_window_at
      FROM rankings.snapshots snapshot
      JOIN rankings.generations generation
        ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
      WHERE generation.finalized
        AND generation.source = 'brawlhalla-v1-ranked-leaderboard'
        AND snapshot.mode = '1v1'
        AND snapshot.scope <> 'all'
    )
    SELECT scope,
           (array_agg(id ORDER BY schedule_window_at))[1] AS first_id,
           (array_agg(id ORDER BY schedule_window_at DESC))[1] AS last_id,
           min(observed_at) AS "from",
           max(observed_at) AS "to"
    FROM scans
    WHERE schedule_window_at >= newest_window_at - ${longestDay}::interval
    GROUP BY scope
    HAVING max(schedule_window_at) - min(schedule_window_at) >= ${shortestDay}::interval
  `
}

// only the rows whose place on the board is exact
function placedRows(sql: Queryable, snapshotId: ReturnType<Queryable>) {
  return sql`
    SELECT ranked.*
    FROM (${rowsByRating(sql, snapshotId)}) ranked
    WHERE ranked.rating >= COALESCE((${cutOffRating(sql, snapshotId)}), 0)
  `
}

// a season reset takes games away, so only players who gained games between the two boards are compared
function readClimberRows(sql: Queryable, boards: ComparedBoards[]) {
  return sql<ClimberRow[]>`
    SELECT compared.scope, climber.*
    FROM unnest(
      ${boards.map(({ scope }) => scope)}::text[],
      ${boards.map(({ first_id }) => first_id)}::uuid[],
      ${boards.map(({ last_id }) => last_id)}::uuid[]
    ) AS compared(scope, first_id, last_id)
    CROSS JOIN LATERAL (
      SELECT later.player_one_id AS brawlhalla_id, later.player_one_name AS name,
             earlier.rating AS from_rating, later.rating AS to_rating,
             earlier.rating_standing AS from_place, later.rating_standing AS to_place
      FROM (${placedRows(sql, sql`compared.last_id`)}) later
      JOIN (${placedRows(sql, sql`compared.first_id`)}) earlier ON earlier.identity_key = later.identity_key
      WHERE later.rating > earlier.rating
        AND later.wins >= earlier.wins
        AND later.losses >= earlier.losses
        AND later.wins + later.losses > earlier.wins + earlier.losses
      ORDER BY later.rating - earlier.rating DESC, later.rating_standing
      LIMIT ${dayClimberCount}
    ) climber
    ORDER BY compared.scope, climber.to_rating - climber.from_rating DESC, climber.to_place
  `
}

function climberOf(row: ClimberRow): DayClimber {
  return {
    brawlhallaId: row.brawlhalla_id,
    name: row.name,
    fromRating: row.from_rating,
    toRating: row.to_rating,
    fromPlace: row.from_place,
    toPlace: row.to_place,
  }
}

// who gained the most rating over the last day in each region, among the players on its board at both ends of it
export async function readDayClimbers(client: Sql): Promise<RegionDayClimbers[]> {
  // one snapshot for both reads, so retention can't delete the older board in between
  const { boards, rows } = await client.begin('isolation level repeatable read read only', async (sql) => {
    const compared = await readComparedBoards(sql)

    return { boards: compared, rows: await readClimberRows(sql, compared) }
  })

  return boards.map(({ scope, from, to }) => ({
    region: scope,
    from,
    to,
    climbers: rows.filter((row) => row.scope === scope).map(climberOf),
  }))
}
