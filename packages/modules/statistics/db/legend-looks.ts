import type { Database } from '@brawltome/foundation'
import type { LegendFloors, LegendLook } from '@brawltome/player'

// the last look the season-picks job had at everybody. somebody without a legend above the floors is in it too, so an
// older look elsewhere doesn't count. rows from before ratings were kept stay out
export function readStoredLegendLooks(
  database: Database,
  { startsAt, ratingFloor, gamesFloor }: LegendFloors,
): Promise<LegendLook[]> {
  return database.sql<LegendLook[]>`
    SELECT brawlhalla_id AS "brawlhallaId", region, observed_at AS "observedAt", picks.rating,
           played."mostPlayedLegendId", played.legends
    FROM statistics.season_picks picks
    CROSS JOIN LATERAL (
      SELECT (array_agg("legendId" ORDER BY games DESC, "legendId"))[1] AS "mostPlayedLegendId",
             coalesce(
               jsonb_agg(jsonb_build_object('legendId', "legendId", 'rating', legend.rating, 'peakRating', "peakRating",
                 'wins', wins, 'games', games))
                 FILTER (WHERE legend.rating >= ${ratingFloor} AND games >= ${gamesFloor}),
               '[]'
             ) AS legends
      FROM jsonb_to_recordset(picks.legends)
        AS legend ("legendId" int, games int, wins int, rating int, "peakRating" int)
    ) played
    WHERE season_starts_at = ${startsAt}
      AND observed_at IS NOT NULL
      AND picks.legends -> 0 ? 'rating'
  `
}
