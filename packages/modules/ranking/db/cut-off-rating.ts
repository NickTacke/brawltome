import type { Queryable } from '@brawltome/foundation'
import { leaderboardSourcePageSize } from '../domain/leaderboard-source'

// brawlhalla lists a block of players first, some of them rated far below the rest of the board, and then everyone
// else by rating down to the last row. so a regional board the scan filled holds every player rated at least as high
// as that last row and only a few of the players below it: a standing is exact down to that rating and says nothing
// under it. null for a board the scan did not fill, which lists its whole region. filled means the last row has the
// rank a full scan ends at: a full scan that drops a duplicate row comes up one short, so the row count would not do
export function cutOffRating(sql: Queryable, snapshotId: ReturnType<Queryable>) {
  return sql`
    SELECT listed.rating
    FROM rankings.snapshot_rows listed
    JOIN rankings.snapshots snapshot ON snapshot.id = listed.snapshot_id
    JOIN rankings.generations generation
      ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
    WHERE listed.snapshot_id = ${snapshotId}
      AND listed.source_rank >= generation.page_depth * ${leaderboardSourcePageSize}::integer
    ORDER BY listed.source_rank DESC
    LIMIT 1
  `
}
