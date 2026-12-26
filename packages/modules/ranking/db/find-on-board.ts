import type { RankedBoardFind } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import type { FoundRow } from '../domain/board-find'
import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode, RegionalLeaderboardScope } from '../domain/leaderboard-source'
import { rowsByRating } from './rows-by-rating'
import type { StoredIdentityRow } from './stored-identity'
import { publishedIdentity } from './stored-identity'

export type NewestBoard = { snapshotId: string; brawlhallaIds: number[] }

type FoundBoardRow = StoredIdentityRow & { standing: number; region: RegionalLeaderboardScope; rating: number }

type FindInput = { snapshotId: string; find: RankedBoardFind; namedIds: readonly number[]; limit: number }

// everyone on the newest scan of a board, or null while there is none
export async function readNewestBoard(
  sql: Sql,
  { mode, region }: { mode: LeaderboardMode; region: LeaderboardScope },
): Promise<NewestBoard | null> {
  const [board] = await sql<Array<{ snapshot_id: string; brawlhalla_ids: number[] }>>`
    SELECT newest.id AS snapshot_id,
           ARRAY(
             SELECT player_id
             FROM rankings.snapshot_rows listed
             CROSS JOIN LATERAL (VALUES (listed.player_one_id), (listed.player_two_id)) AS contestant(player_id)
             WHERE listed.snapshot_id = newest.id AND player_id IS NOT NULL
           ) AS brawlhalla_ids
    FROM (
      SELECT snapshot.id
      FROM rankings.snapshots snapshot
      JOIN rankings.generations generation
        ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
      WHERE generation.finalized
        AND snapshot.mode = ${mode}
        AND snapshot.scope = ${region}
      ORDER BY generation.schedule_window_at DESC, generation.id DESC
      LIMIT 1
    ) newest
  `

  return board ? { snapshotId: board.snapshot_id, brawlhallaIds: board.brawlhalla_ids } : null
}

// the row at the asked place or rating first, then names from the top of the board down. a name matches as the board
// lists it or as one of namedIds. a rating nobody has gives the first row below it
export async function findOnBoard(sql: Sql, { snapshotId, find, namedIds, limit }: FindInput): Promise<FoundRow[]> {
  const rows = await sql<FoundBoardRow[]>`
    WITH ranked AS MATERIALIZED (${rowsByRating(sql, snapshotId)}),
    numbered AS (
      SELECT COALESCE(
        ${find.place}::integer,
        (SELECT min(rating_standing) FROM ranked WHERE rating <= ${find.rating}::integer)
      ) AS place
    )
    SELECT ranked.rating_standing AS standing, ranked.region, ranked.rating, ranked.identity_kind,
           ranked.player_one_id, ranked.player_one_name, ranked.player_two_id, ranked.player_two_name
    FROM ranked
    CROSS JOIN numbered
    WHERE ranked.rating_standing = numbered.place
       OR strpos(lower(ranked.player_one_name), lower(${find.name})) > 0
       OR strpos(lower(ranked.player_two_name), lower(${find.name})) > 0
       OR ranked.player_one_id = ANY(${[...namedIds]}::integer[])
       OR ranked.player_two_id = ANY(${[...namedIds]}::integer[])
    ORDER BY ranked.rating_standing IS NOT DISTINCT FROM numbered.place DESC, ranked.rating_standing
    LIMIT ${limit}
  `

  return rows.map((row) => ({
    standing: row.standing,
    region: row.region,
    rating: row.rating,
    identity: publishedIdentity(row),
  }))
}
