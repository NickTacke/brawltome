import type { MatchListInput, MatchSummaryContract, MyMatchesContract, RecentMatchesInput } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { legendNamesOf } from '@brawltome/match-insights'
import { sideOf, winningSlots } from './domain/match-result'
import type { MapPictures } from './map-picture'
import { mapKey } from './map-picture'
import { readArrivals } from './match-arrivals'
import type { MatchFilter } from './match-search'
import { isInFilter } from './match-search'
import type { ListedRow } from './match-summary'
import { listedMatchOf, listedPlayersOf } from './match-summary'
import { isHidden } from './match-visibility'

// the match lists: a player's matches, everyone's latest, and a player's record across all of theirs. all go by
// when they were played (`match-times.ts`), so an old match that just came in is not among the latest

export type MatchListDeps = { sql: Sql; mapPictures: MapPictures }

export type MatchPage = { matches: MatchSummaryContract[]; nextCursor: string | null }

export type MatchRecord = NonNullable<MyMatchesContract['record']>

function playedBy(sql: Sql, brawlhallaId: number) {
  return sql`match.id IN (SELECT match_id FROM replays.match_players WHERE brawlhalla_id = ${brawlhallaId})`
}

// a bot has no id, and neither has anyone in a match from before patch 10.09. anyone may upload one of those, so
// everyone's list leaves out matches with such players
function namesEveryPlayer(sql: Sql) {
  return sql`NOT EXISTS (SELECT 1 FROM replays.match_players WHERE match_id = match.id AND brawlhalla_id = 0)`
}

// as players say it: neither ranked nor a custom room
function isUnranked(sql: Sql) {
  return sql`(NOT match.is_ranked AND NOT match.is_custom)`
}

export function listPlayerMatches(
  deps: MatchListDeps,
  brawlhallaId: number,
  input: MatchListInput,
): Promise<MatchPage> {
  return listMatches(deps, playedBy(deps.sql, brawlhallaId), input)
}

export function listRecentMatches(deps: MatchListDeps, { unranked, ...input }: RecentMatchesInput): Promise<MatchPage> {
  const { sql } = deps
  const named = namesEveryPlayer(sql)
  // no free for all is ranked, so asking for those asks for unranked
  const hasUnranked = unranked !== undefined || input.queue === 'ffa'
  const isListed = hasUnranked ? named : sql`${named} AND NOT ${isUnranked(sql)}`

  return listMatches(deps, isListed, input)
}

// isListed is a condition on `match`. no match is ever merged into another, but the lists' indexes only cover those with
// merged_into null, so the query says so
export async function listMatches(
  deps: MatchListDeps,
  isListed: ReturnType<typeof playedBy>,
  { cursor: cursorValue, limit, ...filter }: MatchListInput,
): Promise<MatchPage> {
  const { sql } = deps
  const cursor = decodeCursor(cursorValue)

  const rows = await sql<Array<ListedRow & { listedAtMicros: string }>>`
    SELECT match.id, match.patch, match.map_id AS "mapId", match.map_name AS "mapName", match.mode_name AS "modeName",
      match.queue, match.is_ranked AS "isRanked", match.is_custom AS "isCustom", match.has_teams AS "hasTeams",
      match.stocks, match.duration_ms AS "durationMs", match.parsed_at AS "parsedAt",
      match.played_at AS "playedAt", (extract(epoch FROM match.listed_at) * 1000000)::bigint::text AS "listedAtMicros"
    FROM replays.matches AS match
    WHERE match.merged_into IS NULL AND NOT ${isHidden(sql)} AND ${isListed} AND ${isInFilter(sql, filter)}
      ${cursor ? sql`AND (match.listed_at, match.id) < (${cursorTime(sql, cursor)}, ${cursor.id}::uuid)` : sql``}
    ORDER BY match.listed_at DESC, match.id DESC
    LIMIT ${limit + 1}
  `

  const page = rows.slice(0, limit)

  const matchIds = page.map((row) => row.id)
  const players = await listedPlayersOf(sql, matchIds)
  const arrivals = await readArrivals(sql, matchIds)

  const pictures = await deps.mapPictures(page)

  const matches = page.map((row) => {
    const ofMatch = players.filter((player) => player.matchId === row.id)

    return listedMatchOf(
      { ...row, arrivedAt: arrivals.get(row.id) ?? null },
      ofMatch,
      pictures.get(mapKey(row)) ?? null,
    )
  })

  const last = page.at(-1)
  const hasMore = rows.length > limit && last

  return { matches, nextCursor: hasMore ? encodeCursor({ listedAtMicros: last.listedAtMicros, id: last.id }) : null }
}

type RecordLine = {
  matchId: string
  isUnranked: boolean
  hasTeams: boolean
  stocks: number | null
  parsedAt: Date
  slot: number
  brawlhallaId: number
  team: number
  deaths: number
  score: number | null
  startingStocks: number | null
  legendId: number
  legendName: string
}

export async function readMatchRecord(sql: Sql, brawlhallaId: number, filter: MatchFilter = {}): Promise<MatchRecord> {
  const lines = await sql<RecordLine[]>`
    SELECT player.match_id AS "matchId", ${isUnranked(sql)} AS "isUnranked", match.has_teams AS "hasTeams", match.stocks, match.parsed_at AS "parsedAt",
      player.slot, player.brawlhalla_id AS "brawlhallaId", player.team, player.deaths, player.score,
      player.starting_stocks AS "startingStocks", player.legend_id AS "legendId", player.legend_name AS "legendName"
    FROM replays.match_players AS player
    JOIN replays.matches AS match ON match.id = player.match_id
    WHERE match.merged_into IS NULL AND NOT ${isHidden(sql)} AND player.match_id IN (
      SELECT match_id FROM replays.match_players WHERE brawlhalla_id = ${brawlhallaId}
    ) AND ${isInFilter(sql, filter)}
  `

  return recordOf(
    lines.map((line) => ({ ...line, brawlhallaId: Number(line.brawlhallaId) })),
    brawlhallaId,
  )
}

// kept apart from the query so it can be tested. an unranked match is a game, and neither a win nor a draw
export function recordOf(lines: RecordLine[], brawlhallaId: number): MatchRecord {
  const legends = new Map<number, MatchRecord['legends'][number]>()
  let games = 0
  let wins = 0
  let draws = 0
  let unranked = 0
  let lastParsedAt: Date | null = null

  for (const matchLines of groupByMatch(lines).values()) {
    const own = matchLines.find((line) => line.brawlhallaId === brawlhallaId)

    if (!own) {
      continue
    }

    const outcome = outcomeOf(matchLines, own)
    const win = outcome === 'won' ? 1 : 0
    const draw = outcome === 'draw' ? 1 : 0
    const names = legendNamesOf({ id: own.legendId, name: own.legendName })
    const legend = legends.get(own.legendId) ?? { legendId: own.legendId, ...names, games: 0, wins: 0, draws: 0 }

    games += 1

    if (own.isUnranked) {
      unranked += 1
    } else {
      wins += win
      draws += draw
    }

    legends.set(own.legendId, {
      ...legend,
      games: legend.games + 1,
      wins: legend.wins + win,
      draws: legend.draws + draw,
    })

    if (!lastParsedAt || own.parsedAt > lastParsedAt) {
      lastParsedAt = own.parsedAt
    }
  }

  const byGames = [...legends.values()].sort((left, right) => right.games - left.games || right.wins - left.wins)

  return { games, wins, draws, unranked, lastParsedAt: lastParsedAt?.toISOString() ?? null, legends: byGames }
}

// a draw leaves more than one side winning; only a match the player's side won alone is a win
function outcomeOf(matchLines: RecordLine[], own: RecordLine): 'won' | 'draw' | 'lost' {
  const winners = winningSlots(matchLines, own.hasTeams, own.stocks)

  if (!winners.has(own.slot)) {
    return 'lost'
  }

  const winningLines = matchLines.filter((line) => winners.has(line.slot))
  const winningSides = new Set(winningLines.map((line) => sideOf(line, own.hasTeams)))

  return winningSides.size === 1 ? 'won' : 'draw'
}

function groupByMatch(lines: RecordLine[]): Map<string, RecordLine[]> {
  const byMatch = new Map<string, RecordLine[]>()

  for (const line of lines) {
    byMatch.set(line.matchId, [...(byMatch.get(line.matchId) ?? []), line])
  }

  return byMatch
}

// a cursor keeps the time to the microsecond, as postgres stores it; a millisecond cursor would skip a match
// listed a few microseconds before the last one on a page
type Cursor = { listedAtMicros: string; id: string }

function encodeCursor(cursor: Cursor): string {
  return Buffer.from(`${cursor.listedAtMicros}|${cursor.id}`).toString('base64url')
}

function cursorTime(sql: Sql, cursor: Cursor) {
  return sql`('epoch'::timestamptz + ${cursor.listedAtMicros}::bigint * interval '1 microsecond')`
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// a cursor that doesn't decode to a time and an id starts from the first page; anything else would reach postgres
function decodeCursor(value: string | undefined): Cursor | null {
  if (!value) {
    return null
  }

  const [listedAtMicros, id] = Buffer.from(value, 'base64url').toString().split('|')

  if (!listedAtMicros || !/^\d{1,17}$/.test(listedAtMicros) || !id || !uuidPattern.test(id)) {
    return null
  }

  return { listedAtMicros, id }
}
