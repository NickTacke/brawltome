import type { MatchListInput, OlderMatchesContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import type { MatchListDeps } from './match-lists'
import { listMatches } from './match-lists'

// a match from before patch 10.09 has players without an id, so it is in no player's list. whoever uploaded it finds it
// in their own list of those

function uploadedWithoutIds(sql: Sql, accountId: string) {
  return sql`
    match.id IN (
      SELECT link.match_id FROM replays.uploads AS upload
      JOIN replays.match_uploads AS link ON link.upload_id = upload.id
      WHERE upload.account_id = ${accountId}
    )
    AND NOT EXISTS (SELECT 1 FROM replays.match_players WHERE match_id = match.id AND brawlhalla_id <> 0)
  `
}

export async function hasOlderMatches(sql: Sql, accountId: string): Promise<boolean> {
  const [found] = await sql`
    SELECT 1 FROM replays.matches AS match
    WHERE match.merged_into IS NULL AND ${uploadedWithoutIds(sql, accountId)}
    LIMIT 1
  `

  return found !== undefined
}

export async function listOlderMatches(
  deps: MatchListDeps,
  accountId: string,
  input: MatchListInput,
): Promise<OlderMatchesContract> {
  const { matches, nextCursor } = await listMatches(deps, uploadedWithoutIds(deps.sql, accountId), input)

  return {
    matches: matches.map((match) => ({
      ...match,
      players: match.players.map((player) => ({ ...player, brawlhallaId: player.brawlhallaId || null })),
    })),
    nextCursor,
  }
}
