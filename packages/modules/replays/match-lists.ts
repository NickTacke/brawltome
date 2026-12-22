import type { MatchPageInput, MatchSummaryContract, MyMatchesContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { legendNamesOf } from '@brawltome/match-insights'
import type { MapPictures } from './map-picture'
import { mapKey } from './map-picture'
import { sideOf, winningSlots } from './match-result'
import type { ListedRow } from './match-summary'
import { listedMatchOf, listedPlayersOf } from './match-summary'

// the match lists: a player's matches, everyone's latest, and a player's record across all of theirs. a player's go
// by when they were played, or first read when no upload says; everyone's by when they were read, so a match that just
// came in is on top however long ago it was played

export type MatchListDeps = { sql: Sql; mapPictures: MapPictures }

export type MatchPage = { matches: MatchSummaryContract[]; nextCursor: string | null }

export type MatchRecord = NonNullable<MyMatchesContract['record']>

// which matches a list holds, and the time it is ordered and paged by
type ListedMatches = { isListed: Fragment; listedAt: Fragment }

type Fragment = ReturnType<typeof playedBy>

function playedBy(sql: Sql, brawlhallaId: number) {
  return sql`match.id IN (SELECT match_id FROM replays.match_players WHERE brawlhalla_id = ${brawlhallaId})`
}

export function listPlayerMatches(
  deps: MatchListDeps,
  brawlhallaId: number,
  input: MatchPageInput,
): Promise<MatchPage> {
  const { sql } = deps

  const listed = { isListed: playedBy(sql, brawlhallaId), listedAt: sql`coalesce(match.played_at, match.parsed_at)` }

  return listMatches(deps, listed, input)
}

export function listRecentMatches(deps: MatchListDeps, input: MatchPageInput): Promise<MatchPage> {
  return listMatches(deps, { isListed: deps.sql`true`, listedAt: deps.sql`match.parsed_at` }, input)
}

async function listMatches(
  deps: MatchListDeps,
  { isListed, listedAt }: ListedMatches,
  { cursor: cursorValue, queue, limit }: MatchPageInput,
): Promise<MatchPage> {
  const { sql } = deps
  const cursor = decodeCursor(cursorValue)

  const rows = await sql<Array<ListedRow & { listedAtMicros: string }>>`
    SELECT match.id, match.patch, match.map_id AS "mapId", match.map_name AS "mapName", match.mode_name AS "modeName",
      match.queue, match.is_ranked AS "isRanked", match.is_custom AS "isCustom", match.has_teams AS "hasTeams",
      match.stocks, match.duration_ms AS "durationMs", match.parsed_at AS "parsedAt",
      match.played_at AS "playedAt", (extract(epoch FROM ${listedAt}) * 1000000)::bigint::text AS "listedAtMicros"
    FROM replays.matches AS match
    WHERE match.merged_into IS NULL AND ${isListed}
      ${queue ? sql`AND match.list_queue = ${queue}` : sql``}
      ${cursor ? sql`AND (${listedAt}, match.id) < (${cursorTime(sql, cursor)}, ${cursor.id}::uuid)` : sql``}
    ORDER BY ${listedAt} DESC, match.id DESC
    LIMIT ${limit + 1}
  `

  const page = rows.slice(0, limit)

  const players = await listedPlayersOf(
    sql,
    page.map((row) => row.id),
  )

  const pictures = await deps.mapPictures(page)

  const matches = page.map((row) => {
    const ofMatch = players.filter((player) => player.matchId === row.id)

    return listedMatchOf(row, ofMatch, pictures.get(mapKey(row)) ?? null)
  })

  const last = page.at(-1)
  const hasMore = rows.length > limit && last

  return { matches, nextCursor: hasMore ? encodeCursor({ listedAtMicros: last.listedAtMicros, id: last.id }) : null }
}

type RecordLine = {
  matchId: string
  hasTeams: boolean
  parsedAt: Date
  slot: number
  brawlhallaId: number
  team: number
  deaths: number
  score: number | null
  legendId: number
  legendName: string
}

export async function readMatchRecord(sql: Sql, brawlhallaId: number): Promise<MatchRecord> {
  const lines = await sql<RecordLine[]>`
    SELECT player.match_id AS "matchId", match.has_teams AS "hasTeams", match.parsed_at AS "parsedAt", player.slot,
      player.brawlhalla_id AS "brawlhallaId", player.team, player.deaths, player.score, player.legend_id AS "legendId",
      player.legend_name AS "legendName"
    FROM replays.match_players AS player
    JOIN replays.matches AS match ON match.id = player.match_id
    WHERE match.merged_into IS NULL AND player.match_id IN (
      SELECT match_id FROM replays.match_players WHERE brawlhalla_id = ${brawlhallaId}
    )
  `

  return recordOf(
    lines.map((line) => ({ ...line, brawlhallaId: Number(line.brawlhallaId) })),
    brawlhallaId,
  )
}

// kept apart from the query so it can be tested
export function recordOf(lines: RecordLine[], brawlhallaId: number): MatchRecord {
  const legends = new Map<number, MatchRecord['legends'][number]>()
  let games = 0
  let wins = 0
  let draws = 0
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
    wins += win
    draws += draw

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

  return { games, wins, draws, lastParsedAt: lastParsedAt?.toISOString() ?? null, legends: byGames }
}

// a draw leaves more than one side winning; only a match the player's side won alone is a win
function outcomeOf(matchLines: RecordLine[], own: RecordLine): 'won' | 'draw' | 'lost' {
  const winners = winningSlots(matchLines, own.hasTeams)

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
// parsed a few microseconds before the last one on a page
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
