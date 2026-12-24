import type { Database } from '@brawltome/foundation'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'

type PicksFilter = { startsAt: string; playerIds: number[] }

export type SeasonPicks = {
  brawlhallaId: number
  region: RankedRegion
  observedAt: Date
  legends: Array<{ legendId: number; games: number; wins: number }>
}

type SeasonPicksRow = {
  brawlhalla_id: number
  region: RankedRegion
  observed_at: Date
  legends: SeasonPicks['legends']
}

// the 1v1 games per legend of those players who were refreshed this season
export async function readSeasonPicks(
  database: Database,
  { startsAt, playerIds }: PicksFilter,
): Promise<SeasonPicks[]> {
  const rows = await database.sql<SeasonPicksRow[]>`
    SELECT profile.brawlhalla_id, profile.region, profile.last_success_at AS observed_at,
           jsonb_agg(jsonb_build_object(
             'legendId', legend.legend_id, 'games', legend.games, 'wins', legend.wins
           )) AS legends
    FROM players.ranked_profiles profile
    JOIN players.ranked_legends legend USING (brawlhalla_id)
    WHERE profile.last_success_at >= ${startsAt}
      AND profile.brawlhalla_id = ANY(${playerIds}::int[])
      AND profile.region = ANY(${[...rankedRegions]}::text[])
      AND legend.games > 0
    GROUP BY profile.brawlhalla_id
  `

  return rows.map((row) => ({
    brawlhallaId: row.brawlhalla_id,
    region: row.region,
    observedAt: row.observed_at,
    legends: row.legends,
  }))
}
