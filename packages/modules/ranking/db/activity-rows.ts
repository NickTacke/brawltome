import type { Queryable } from '@brawltome/foundation'
import type { RegionalLeaderboardScope } from '../domain/leaderboard-source'
import type { RecentActivityEntry } from '../domain/leaderboard-views'
import { rowsByRating } from './rows-by-rating'
import type { StoredIdentityRow } from './stored-identity'
import { publishedIdentity } from './stored-identity'

export type ActivityRow = StoredIdentityRow & {
  standing: number
  region: RegionalLeaderboardScope
  rating: number
  rating_delta: number
  wins_delta: number
  losses_delta: number
  games_delta: number
}

// the two snapshots of one board an hour apart, and the regional boards either one carried from an earlier scan
export type ComparedSnapshots = {
  currentSnapshotId: string
  previousSnapshotId: string
  carriedSnapshotIds: readonly string[]
}

// reads from the current and previous rows playedRows joins
export function activityColumns(sql: Queryable) {
  return sql`
    current.rating_standing AS standing, current.identity_kind, current.player_one_id, current.player_one_name,
    current.player_two_id, current.player_two_name, current.region, current.rating,
    current.identity_key,
    current.rating - previous.rating AS rating_delta,
    current.wins - previous.wins AS wins_delta,
    current.losses - previous.losses AS losses_delta,
    (current.wins + current.losses) - (previous.wins + previous.losses) AS games_delta
  `
}

// a row whose counters went down was reset, and one with only a rating change played no game we can count. a player
// listed on a carried board is left out, whichever board their global row came from
export function playedRows(sql: Queryable, compared: ComparedSnapshots) {
  const { currentSnapshotId, previousSnapshotId, carriedSnapshotIds } = compared

  return sql`
    FROM (${rowsByRating(sql, currentSnapshotId)}) current
    JOIN rankings.snapshot_rows previous
      ON previous.snapshot_id = ${previousSnapshotId}
     AND previous.identity_key = current.identity_key
    WHERE current.wins >= previous.wins
      AND current.losses >= previous.losses
      AND current.wins + current.losses > previous.wins + previous.losses
      AND NOT EXISTS (
        SELECT 1
        FROM rankings.snapshot_rows carried
        WHERE carried.snapshot_id = ANY(${[...carriedSnapshotIds]}::uuid[])
          AND carried.identity_key = current.identity_key
      )
  `
}

export function activityEntry(row: ActivityRow): RecentActivityEntry {
  return {
    standing: row.standing,
    identity: publishedIdentity(row),
    region: row.region,
    rating: row.rating,
    ratingDelta: row.rating_delta,
    winsDelta: row.wins_delta,
    lossesDelta: row.losses_delta,
    gamesDelta: row.games_delta,
  }
}
