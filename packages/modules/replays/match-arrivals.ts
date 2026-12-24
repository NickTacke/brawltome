import type { Sql } from '@brawltome/foundation'

// about when a match was played, for one only the replay api was sent. most sites send a replay as its match ends, so
// its file's arrival is close

// no match in the queues takes this long, so a file that came in later says nothing about an earlier one
const longestMatch = '15 minutes'

type Arrival = { id: string; arrivedAt: Date }

// leaves out a match whose arrival says nothing: one with a time of its own, one somebody uploaded, by hand and
// whenever, one that came in after its patch had ended, and one sent along with others
export async function readArrivals(sql: Sql, matchIds: string[]): Promise<Map<string, Date>> {
  if (matchIds.length === 0) {
    return new Map()
  }

  const arrivals = await sql<Arrival[]>`
    SELECT match.id, file.created_at AS "arrivedAt"
    FROM replays.matches AS match
    JOIN replays.replay_files AS file ON file.digest = match.digest
    WHERE match.id IN ${sql(matchIds)} AND match.played_at IS NULL AND file.created_at <= match.listed_at
      AND NOT EXISTS (SELECT 1 FROM replays.uploads WHERE digest = match.digest)
      AND (${countSentAlong(sql)}) = 0
  `

  return new Map(arrivals.map(({ id, arrivedAt }) => [id, arrivedAt]))
}

// the matches one of its players can't have played before or after `match`, as the two came in closer together than the
// later one took. they were likely sent in one go, maybe days after. a second recording of the same match, by its key, is
// no such sign. counted, as with EXISTS postgres reads the players of every match, or all matches of a player
function countSentAlong(sql: Sql) {
  return sql`
    SELECT count(*)
    FROM replays.replay_files AS other_file
    JOIN replays.matches AS other ON other.digest = other_file.digest
    WHERE other_file.created_at > file.created_at - match.duration_ms * interval '1 millisecond'
      AND other_file.created_at < file.created_at + ${longestMatch}::interval
      AND (
        other_file.created_at <= file.created_at
        OR other_file.created_at - other.duration_ms * interval '1 millisecond' < file.created_at
      )
      AND other.candidate_key <> match.candidate_key
      AND (
        SELECT count(*)
        FROM replays.match_players AS player
        JOIN replays.match_players AS other_player ON other_player.brawlhalla_id = player.brawlhalla_id
        WHERE player.match_id = match.id AND other_player.match_id = other.id AND player.brawlhalla_id <> 0
      ) > 0
  `
}
