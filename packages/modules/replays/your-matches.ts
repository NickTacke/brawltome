import type { MatchListInput, MyMatchesContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import type { MatchListDeps, MatchRecord } from './match-lists'
import { listMatches, readMatchRecord } from './match-lists'
import type { MatchFilter } from './match-search'
import { isInFilter } from './match-search'
import { isHidden } from './match-visibility'

// a visitor's own matches: those their linked player is in, whoever uploaded them, and those they uploaded, whoever
// played in them. the record only counts the first, the player's other accounts can't be told from anyone else's

type Visitor = { accountId: string; player: { brawlhallaId: number; name: string | null } | null }

function playedIn(sql: Sql, { player }: Visitor) {
  return sql`SELECT match_id FROM replays.match_players WHERE brawlhalla_id = ${player?.brawlhallaId ?? null}`
}

// an operator uploads for others, so theirs aren't their own. a match whose players have no id is among the older ones
function uploadedBy(sql: Sql, { accountId }: Visitor) {
  return sql`
    SELECT link.match_id FROM replays.uploads AS upload
    JOIN replays.match_uploads AS link ON link.upload_id = upload.id
    WHERE upload.account_id = ${accountId} AND NOT upload.by_operator
      AND EXISTS (SELECT 1 FROM replays.match_players WHERE match_id = link.match_id AND brawlhalla_id <> 0)
  `
}

// how many of the visitor's uploads their linked player isn't in
async function countOthers(sql: Sql, visitor: Visitor, filter: MatchFilter = {}): Promise<number> {
  const [counted] = await sql<Array<{ count: number }>>`
    SELECT count(*)::int AS count FROM replays.matches AS match
    WHERE match.merged_into IS NULL AND NOT ${isHidden(sql)} AND match.id IN (${uploadedBy(sql, visitor)})
      AND match.id NOT IN (${playedIn(sql, visitor)}) AND ${isInFilter(sql, filter)}
  `

  return counted?.count ?? 0
}

const emptyRecord: MatchRecord = { games: 0, wins: 0, draws: 0, unranked: 0, lastParsedAt: null, legends: [] }

async function countMatches(sql: Sql, visitor: Visitor, filter: MatchFilter = {}) {
  const [record, others] = await Promise.all([
    visitor.player ? readMatchRecord(sql, visitor.player.brawlhallaId, filter) : emptyRecord,
    countOthers(sql, visitor, filter),
  ])

  // a site from before this field takes an answer without it
  return { record, ...(others > 0 ? { others } : {}) }
}

async function countFound(sql: Sql, visitor: Visitor, filter: MatchFilter): Promise<MyMatchesContract['found']> {
  const { record, ...others } = await countMatches(sql, visitor, filter)
  const { games, wins, draws, unranked } = record

  return { games, wins, draws, unranked, ...others }
}

export async function listYourMatches(
  deps: MatchListDeps,
  visitor: Visitor,
  input: MatchListInput,
): Promise<MyMatchesContract> {
  const { sql } = deps
  const { cursor, queue, q } = input
  const isSearch = q !== undefined && q.length > 0
  const isYours = sql`match.id IN (${playedIn(sql, visitor)} UNION ${uploadedBy(sql, visitor)})`

  // the first counts every match whatever was asked for, and what a search found is counted beyond the page, so only
  // the first page carries them
  const [all, found, page] = await Promise.all([
    cursor ? { record: null } : countMatches(sql, visitor),
    cursor || !isSearch ? undefined : countFound(sql, visitor, { queue, q }),
    listMatches(deps, isYours, input),
  ])

  return { player: visitor.player, ...all, ...(found ? { found } : {}), ...page }
}
