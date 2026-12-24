import type { Sql } from '@brawltome/foundation'
import type { PlayerValhallanEvidence } from '../domain/leaderboard-views'
import type { BoardPlayer, PlayerBoardRanks } from './player-board-ranks'
import { readBoardRanks } from './player-board-ranks'
import { readValhallanEvidence } from './valhallan-evidence'

// 1v1 places, and where the boards of each mode list them as Valhallan, null for nowhere
export type BoardPlaces = PlayerBoardRanks & { valhallan: PlayerValhallanEvidence | null }

// by brawlhalla id, with an entry for each player asked
export async function readBoardPlaces(sql: Sql, players: readonly BoardPlayer[]): Promise<Map<number, BoardPlaces>> {
  const [ranks, evidence] = await Promise.all([
    readBoardRanks(sql, players),
    readValhallanEvidence(
      sql,
      players.map(({ brawlhallaId }) => brawlhallaId),
    ),
  ])

  return new Map(
    [...ranks].map(([brawlhallaId, places]) => [
      brawlhallaId,
      { ...places, valhallan: evidence.get(brawlhallaId) ?? null },
    ]),
  )
}
