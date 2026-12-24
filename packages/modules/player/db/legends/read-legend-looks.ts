import type { Database } from '@brawltome/foundation'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { ladderResetBy } from '../../domain/season-starts'

export type LegendStanding = { legendId: number; rating: number; peakRating: number; wins: number; games: number }

// what one look at a player said: their own 1v1 rating, and their legends from the floors on
export type LegendLook = {
  brawlhallaId: number
  region: RankedRegion
  observedAt: Date
  rating: number
  // the one with the most games, also when it is below the floors
  mostPlayedLegendId: number
  legends: LegendStanding[]
}

export type LegendFloors = { startsAt: string; ratingFloor: number; gamesFloor: number }

// the last look at everybody who was refreshed this season. somebody without a legend above the floors is in it too, so
// an older look elsewhere doesn't count
export function readRefreshedLegendLooks(
  database: Database,
  { startsAt, ratingFloor, gamesFloor }: LegendFloors,
): Promise<LegendLook[]> {
  return database.sql<LegendLook[]>`
    SELECT profile.brawlhalla_id AS "brawlhallaId", profile.region, profile.last_success_at AS "observedAt",
           profile.rating,
           (array_agg(legend.legend_id ORDER BY legend.games DESC, legend.legend_id))[1] AS "mostPlayedLegendId",
           coalesce(
             jsonb_agg(jsonb_build_object('legendId', legend.legend_id, 'rating', legend.rating,
               'peakRating', legend.peak_rating, 'wins', legend.wins, 'games', legend.games))
               FILTER (WHERE legend.rating >= ${ratingFloor} AND legend.games >= ${gamesFloor}),
             '[]'
           ) AS legends
    FROM players.ranked_profiles profile
    JOIN players.ranked_legends legend USING (brawlhalla_id)
    WHERE profile.last_success_at >= ${ladderResetBy(startsAt)}
      AND profile.region = ANY(${[...rankedRegions]}::text[])
      AND profile.rating IS NOT NULL
      AND legend.games > 0
    GROUP BY profile.brawlhalla_id
  `
}
