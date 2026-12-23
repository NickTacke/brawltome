import type { Database } from '@brawltome/foundation'
import { createReadCache } from '@brawltome/foundation'
import { firstDetectedSeason, ladderResetBy } from '../../domain/season-starts'
import { readSeasonStarts } from './read-season-starts'

export type SeasonRating = {
  brawlhallaId: number
  rating: number
  // 'Diamond' or 'Gold 3', null when the source sent none
  tier: string | null
  // the name key of their main ranked legend as of their last ranked refresh, which can be of an earlier
  // season, or else of the career legend with the most xp. null when neither is known
  mainLegend: string | null
}

// finding the season start goes through the whole rating history
const seasonStartsLifetimeMs = 60 * 60 * 1000

// reads the 1v1 rating of those players who were seen on the ladder this season, in no particular order
export function createSeasonRatingsReader(database: Database): (playerIds: number[]) => Promise<SeasonRating[]> {
  const cachedSeasonStarts = createReadCache(() => readSeasonStarts(database), seasonStartsLifetimeMs)

  return async (playerIds) => {
    const current = (await cachedSeasonStarts()).at(-1)

    if (!current || current.season < firstDetectedSeason) {
      return []
    }

    return database.sql<SeasonRating[]>`
      SELECT observation.brawlhalla_id AS "brawlhallaId", observation.rating, observation.tier,
             COALESCE(profile.ranked_main_legend_name_key, (
               SELECT legend.legend_name_key
               FROM players.career_legends legend
               WHERE legend.brawlhalla_id = observation.brawlhalla_id
               ORDER BY legend.xp DESC, legend.level DESC, legend.ordinal
               LIMIT 1
             )) AS "mainLegend"
      FROM players.leaderboard_ranked_observations observation
      LEFT JOIN players.ranked_profiles profile USING (brawlhalla_id)
      WHERE observation.brawlhalla_id = ANY(${playerIds}::int[])
        AND observation.observed_at >= ${ladderResetBy(current.startsAt)}
    `
  }
}
