import type { Queryable } from '@brawltome/foundation'

// Brawlhalla's regional boards list some higher ratings below lower ones, so rating_standing ranks the whole board
// by rating: a tie goes to more wins, as the game ranks it, then keeps the official order. snapshotId is an id or a
// fragment naming a column of the outer query
export function rowsByRating(sql: Queryable, snapshotId: string | ReturnType<Queryable>) {
  return sql`
    SELECT row.*, (row_number() OVER (ORDER BY row.rating DESC, row.wins DESC, row.ordinal))::integer AS rating_standing
    FROM rankings.snapshot_rows row
    WHERE row.snapshot_id = ${snapshotId}
  `
}
