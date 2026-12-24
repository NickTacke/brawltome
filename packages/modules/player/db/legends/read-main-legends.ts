import type { Queryable } from '@brawltome/foundation'

type MainLegendRow = { brawlhalla_id: number; legend_id: number }

// the legend each player plays most, picked in the same order as for the search index: in ranked, over their whole
// career, then the one the V2 import had. a player without any is left out
export async function readMainLegendIds(
  sql: Queryable,
  brawlhallaIds: readonly number[],
): Promise<Map<number, number>> {
  const rows = await sql<MainLegendRow[]>`
    SELECT brawlhalla_id, legend_id
    FROM unnest(${[...brawlhallaIds]}::integer[]) AS asked (brawlhalla_id)
    LEFT JOIN players.ranked_profiles ranked USING (brawlhalla_id)
    LEFT JOIN players.legacy_profile_discovery imported USING (brawlhalla_id)
    LEFT JOIN LATERAL (
      SELECT played.legend_id AS career_legend_id
      FROM players.career_legends played
      WHERE played.brawlhalla_id = asked.brawlhalla_id
      ORDER BY played.xp DESC, played.level DESC, played.ordinal
      LIMIT 1
    ) career ON true
    CROSS JOIN LATERAL (
      SELECT COALESCE(ranked.ranked_main_legend_id, career.career_legend_id, imported.best_legend) AS legend_id
    ) main
    WHERE legend_id IS NOT NULL
  `

  return new Map(rows.map(({ brawlhalla_id, legend_id }) => [brawlhalla_id, legend_id]))
}
