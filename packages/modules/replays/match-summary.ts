import type { MatchStringContract, MatchSummaryContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { legendNamesOf } from '@brawltome/match-insights'
import { winningSlots } from './domain/match-result'

export type SummaryRow = {
  id: string
  patch: string
  mapId: number
  mapName: string
  modeName: string
  queue: string | null
  isRanked: boolean
  isCustom: boolean
  hasTeams: boolean
  stocks: number | null
  durationMs: number
  parsedAt: Date
}

export type ListedRow = SummaryRow & { playedAt: Date | null }

export type SummaryPlayer = {
  matchId: string
  slot: number
  brawlhallaId: number
  name: string
  team: number
  legendId: number
  legendName: string
  skinId: number | null
  kos: number
  deaths: number
  damageDealt: number
  score: number | null
  startingStocks: number | null
}

// null for a player who landed no string, and until it is worked out
export type ListedPlayer = SummaryPlayer & { bestString: MatchStringContract | null }

// in slot order
export async function listedPlayersOf(sql: Sql, matchIds: string[]): Promise<ListedPlayer[]> {
  if (matchIds.length === 0) {
    return []
  }

  const rows = await sql<ListedPlayer[]>`
    SELECT match_id AS "matchId", slot, brawlhalla_id AS "brawlhallaId", name, team, legend_id AS "legendId",
      legend_name AS "legendName", skin_id AS "skinId", kos, deaths, damage_dealt AS "damageDealt", score,
      starting_stocks AS "startingStocks", best_string AS "bestString"
    FROM replays.match_players WHERE match_id IN ${sql(matchIds)}
    ORDER BY match_id, slot
  `

  // bigint arrives as a string from postgres.js
  return rows.map((row) => ({ ...row, brawlhallaId: Number(row.brawlhallaId) }))
}

export function summaryOf(
  row: SummaryRow,
  players: SummaryPlayer[],
  mapPictureUrl: string | null,
): MatchSummaryContract {
  const winners = winningSlots(players, row.hasTeams, row.stocks)

  return {
    id: row.id,
    patch: row.patch,
    mapName: row.mapName,
    modeName: row.modeName,
    isRanked: row.isRanked,
    isCustom: row.isCustom,
    queue: row.queue,
    hasTeams: row.hasTeams,
    stocks: row.stocks,
    durationMs: row.durationMs,
    parsedAt: row.parsedAt.toISOString(),
    mapPictureUrl,
    players: players.map((player) => ({
      slot: player.slot,
      brawlhallaId: player.brawlhallaId || null,
      name: player.name,
      team: player.team,
      legendId: player.legendId,
      ...legendNamesOf({ id: player.legendId, name: player.legendName }),
      skinId: player.skinId,
      kos: player.kos,
      deaths: player.deaths,
      damageDealt: player.damageDealt,
      score: player.score,
      isWinner: winners.has(player.slot),
    })),
  }
}

// a match as a list shows it, with what the match page works out for itself
export function listedMatchOf(
  row: ListedRow & { arrivedAt: Date | null },
  players: ListedPlayer[],
  mapPictureUrl: string | null,
): MatchSummaryContract {
  const summary = summaryOf(row, players, mapPictureUrl)
  const bestStrings = new Map(players.map((player) => [player.slot, player.bestString]))

  return {
    ...summary,
    playedAt: row.playedAt?.toISOString() ?? null,
    arrivedAt: row.arrivedAt?.toISOString() ?? null,
    players: summary.players.map((player) => ({ ...player, bestString: bestStrings.get(player.slot) ?? null })),
  }
}
