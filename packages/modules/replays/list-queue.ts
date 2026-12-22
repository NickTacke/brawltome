import type { Sql, TransactionSql } from '@brawltome/foundation'

// which of the lists' queues a match belongs in, counted from who played: the game's own queue says nothing about a
// custom room. kept on the match, because counting the players of every match takes a list too long

export async function noteListQueues(sql: Sql | TransactionSql, matchIds: string[]): Promise<void> {
  await sql`
    UPDATE replays.matches AS match SET list_queue = CASE
        WHEN (CASE WHEN match.has_teams THEN counted.teams ELSE counted.players END) > 2 THEN 'ffa'
        WHEN counted.players = 2 AND NOT match.has_teams THEN '1v1'
        WHEN counted.players = 4 AND match.has_teams THEN '2v2'
        ELSE 'other'
      END
    FROM (
      SELECT match_id, count(*) AS players, count(DISTINCT team) AS teams
      FROM replays.match_players WHERE match_id = ANY(${matchIds}::uuid[]) GROUP BY match_id
    ) AS counted
    WHERE match.id = counted.match_id
  `
}
