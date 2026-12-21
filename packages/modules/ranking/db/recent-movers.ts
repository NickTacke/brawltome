import { leaderboardRecentMoverCount } from '@brawltome/contracts'
import type { Queryable, Sql } from '@brawltome/foundation'
import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode } from '../domain/leaderboard-source'
import type { RecentActivityEntry, RecentMoversView } from '../domain/leaderboard-views'
import { readActivityInterval, readComparedSnapshots } from './activity-interval'
import type { ActivityRow, ComparedSnapshots } from './activity-rows'
import { activityColumns, activityEntry, playedRows } from './activity-rows'
import { validateMode, validateScope } from './board-request'

type MoverList = 'climbers' | 'drops' | 'most_games'
type MoverRow = ActivityRow & { list: MoverList }

type RecentMovers = {
  climbers: RecentActivityEntry[]
  drops: RecentActivityEntry[]
  mostGames: RecentActivityEntry[]
}

function entriesOf(rows: MoverRow[], list: MoverList): RecentActivityEntry[] {
  return rows.filter((row) => row.list === list).map(activityEntry)
}

// ranks everyone who played between the snapshots, so a big climber further down still shows. ties go to the
// higher rating, then the stored identity, so the lists never shuffle between reads
async function rankMovers(sql: Queryable, snapshots: ComparedSnapshots): Promise<RecentMovers> {
  const rows = await sql<MoverRow[]>`
    WITH played AS (
      SELECT ${activityColumns(sql)}
      ${playedRows(sql, snapshots)}
    ), ranked AS (
      SELECT 'climbers' AS list, played.*,
             row_number() OVER (ORDER BY rating_delta DESC, rating DESC, identity_key) AS place
      FROM played
      WHERE rating_delta > 0
      UNION ALL
      SELECT 'drops' AS list, played.*,
             row_number() OVER (ORDER BY rating_delta ASC, rating DESC, identity_key) AS place
      FROM played
      WHERE rating_delta < 0
      UNION ALL
      SELECT 'most_games' AS list, played.*,
             row_number() OVER (ORDER BY games_delta DESC, rating DESC, identity_key) AS place
      FROM played
    )
    SELECT *
    FROM ranked
    WHERE place <= ${leaderboardRecentMoverCount}
    ORDER BY list, place
  `

  return {
    climbers: entriesOf(rows, 'climbers'),
    drops: entriesOf(rows, 'drops'),
    mostGames: entriesOf(rows, 'most_games'),
  }
}

export async function readRecentMovers(
  client: Sql,
  input: { mode: LeaderboardMode; region: LeaderboardScope },
): Promise<RecentMoversView> {
  validateMode(input.mode)
  validateScope(input.region)

  // one snapshot of the database, so retention cannot delete either end of the hour between the two reads
  return client.begin('isolation level repeatable read read only', async (sql) => {
    const lookup = await readActivityInterval(sql, input)

    if (lookup.status === 'unavailable') {
      return { status: 'unavailable', reason: lookup.reason, mode: input.mode, region: input.region }
    }

    const { interval } = lookup
    const compared = await readComparedSnapshots(sql, interval)
    const movers = await rankMovers(sql, compared)

    return {
      status: 'available',
      mode: interval.mode,
      region: interval.scope,
      currentSnapshotId: interval.snapshot_id,
      ...movers,
    }
  })
}
