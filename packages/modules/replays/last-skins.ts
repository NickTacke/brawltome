import type { LastSkinsContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { legendNamesOf } from '@brawltome/match-insights'
import { isHidden } from './match-visibility'

type LastSkin = LastSkinsContract['skins'][number]

type SkinRow = { brawlhallaId: string; legendId: number; legendName: string; skinId: number }

// by when a match was played, as the lists go. any skin counts, so a player who took a crossover off again is back to
// the plain one
export async function readLastSkins(sql: Sql, brawlhallaIds: readonly number[]): Promise<LastSkin[]> {
  const rows = await sql<SkinRow[]>`
    SELECT DISTINCT ON (player.brawlhalla_id, player.legend_id) player.brawlhalla_id AS "brawlhallaId",
      player.legend_id AS "legendId", player.legend_name AS "legendName", player.skin_id AS "skinId"
    FROM replays.match_players AS player
    JOIN replays.matches AS match ON match.id = player.match_id
    WHERE player.brawlhalla_id IN ${sql(brawlhallaIds)} AND player.skin_id IS NOT NULL
      AND match.merged_into IS NULL AND NOT ${isHidden(sql)}
    ORDER BY player.brawlhalla_id, player.legend_id, match.listed_at DESC, match.id DESC
  `

  return rows.map((row) => ({
    brawlhallaId: Number(row.brawlhallaId),
    legendKey: legendNamesOf({ id: row.legendId, name: row.legendName }).legendKey,
    skinId: row.skinId,
  }))
}
