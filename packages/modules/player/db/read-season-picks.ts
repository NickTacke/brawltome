import type { Database } from '@brawltome/foundation'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'

type SeasonFilter = { startsAt: string; ratingFloor: number }
type PicksFilter = SeasonFilter & { knownIds: number[] }
type LadderFilter = SeasonFilter & { gamesFloor: number }

export type SeasonPicks = {
  brawlhallaId: number
  region: RankedRegion
  rating: number
  observedAt: Date
  legends: Array<{ legendId: number; games: number; wins: number }>
}

type SeasonPicksRow = {
  brawlhalla_id: number
  region: RankedRegion
  rating: number
  observed_at: Date
  legends: SeasonPicks['legends']
}

// the 1v1 games per legend of every player refreshed this season and rated at least the floor. known players come back
// at any rating, so whoever knows them from elsewhere can see that they dropped
export async function readSeasonPicks(
  database: Database,
  { startsAt, ratingFloor, knownIds }: PicksFilter,
): Promise<SeasonPicks[]> {
  const rows = await database.sql<SeasonPicksRow[]>`
    SELECT profile.brawlhalla_id, profile.region, profile.rating, profile.last_success_at AS observed_at,
           jsonb_agg(jsonb_build_object(
             'legendId', legend.legend_id, 'games', legend.games, 'wins', legend.wins
           )) AS legends
    FROM players.ranked_profiles profile
    JOIN players.ranked_legends legend USING (brawlhalla_id)
    WHERE profile.last_success_at >= ${startsAt}
      AND (profile.rating >= ${ratingFloor} OR profile.brawlhalla_id = ANY(${knownIds}::int[]))
      AND profile.region = ANY(${[...rankedRegions]}::text[])
      AND legend.games > 0
    GROUP BY profile.brawlhalla_id
  `

  return rows.map((row) => ({
    brawlhallaId: row.brawlhalla_id,
    region: row.region,
    rating: row.rating,
    observedAt: row.observed_at,
    legends: row.legends,
  }))
}

// how many players on the 1v1 ladder reach both floors, per region
export async function countSeasonPlayers(
  database: Database,
  { startsAt, ratingFloor, gamesFloor }: LadderFilter,
): Promise<Map<RankedRegion, number>> {
  const rows = await database.sql<Array<{ region: RankedRegion; players: number }>>`
    SELECT region, count(*)::int AS players
    FROM players.leaderboard_ranked_observations
    WHERE observed_at >= ${startsAt}
      AND rating >= ${ratingFloor}
      AND games >= ${gamesFloor}
      AND region = ANY(${[...rankedRegions]}::text[])
    GROUP BY region
  `

  return new Map(rows.map(({ region, players }) => [region, players]))
}
