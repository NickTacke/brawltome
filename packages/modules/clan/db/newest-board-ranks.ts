import type { Queryable } from '@brawltome/foundation'

// the game's own ranks as last collected, one row per guild in its top 2,000
export function newestBoardRanks(sql: Queryable): ReturnType<Queryable> {
  return sql`
    SELECT clan_id, rank, previous_rank FROM clans.leaderboard_ranks
    WHERE collected_on = (SELECT max(collected_on) FROM clans.leaderboard_ranks)
  `
}
