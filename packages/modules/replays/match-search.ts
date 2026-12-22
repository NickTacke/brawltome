import type { MatchListInput } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { legendIdsNamed } from '@brawltome/match-insights'

// what a visitor narrows a list to, as a condition on `match`

export type MatchFilter = Pick<MatchListInput, 'queue' | 'q'>

export function isInFilter(sql: Sql, { queue, q = [] }: MatchFilter) {
  const conditions = [
    sql`true`,
    ...(queue ? [sql`match.list_queue = ${queue}`] : []),
    ...q.map((word) => has(sql, word)),
  ]

  return conditions.reduce((all, condition) => sql`${all} AND ${condition}`)
}

// the word is in the name of the map, a player or a legend, as the lists show them
function has(sql: Sql, word: string) {
  const pattern = `%${word.replaceAll(/[\\%_]/g, String.raw`\$&`)}%`
  const { named, known } = legendIdsNamed(word)

  return sql`(
    match.map_name ILIKE ${pattern} OR EXISTS (
      SELECT 1 FROM replays.match_players AS player
      WHERE player.match_id = match.id AND (
        player.name ILIKE ${pattern} OR player.legend_id = ANY(${named}::int[])
        OR (player.legend_name ILIKE ${pattern} AND player.legend_id <> ALL(${known}::int[]))
      )
    )
  )`
}
