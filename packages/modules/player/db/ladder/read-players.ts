import type { Database } from '@brawltome/foundation'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { ladderResetBy } from '../../domain/season-starts'

type LadderFilter = { startsAt: string; ratingFloor: number; gamesFloor: number }
type SampleFilter = LadderFilter & { ratingCeiling: number; playersByRegion: ReadonlyMap<RankedRegion, number> }

export type LadderPlayer = { brawlhallaId: number; region: RankedRegion }

// everybody on the 1v1 ladder this season who reaches both floors. the order says nothing about the players, so the
// first hundred are as good a sample as any
export function readLadderPlayers(
  database: Database,
  { startsAt, ratingFloor, gamesFloor }: LadderFilter,
): Promise<LadderPlayer[]> {
  return database.sql<LadderPlayer[]>`
    SELECT brawlhalla_id::int AS "brawlhallaId", region
    FROM players.leaderboard_ranked_observations
    WHERE observed_at >= ${ladderResetBy(startsAt)}
      AND rating >= ${ratingFloor}
      AND games >= ${gamesFloor}
      AND region = ANY(${[...rankedRegions]}::text[])
    ORDER BY md5(brawlhalla_id::text), brawlhalla_id
  `
}

// so many players of each region from below the ceiling. the order never changes, so a later sample is mostly the same
// players
export function sampleLadderPlayers(
  database: Database,
  { startsAt, ratingFloor, ratingCeiling, gamesFloor, playersByRegion }: SampleFilter,
): Promise<LadderPlayer[]> {
  return database.sql<LadderPlayer[]>`
    WITH shuffled AS (
      SELECT brawlhalla_id, region,
             row_number() OVER (PARTITION BY region ORDER BY md5(brawlhalla_id::text)) AS position
      FROM players.leaderboard_ranked_observations
      WHERE observed_at >= ${ladderResetBy(startsAt)}
        AND rating >= ${ratingFloor}
        AND rating < ${ratingCeiling}
        AND games >= ${gamesFloor}
    )
    SELECT shuffled.brawlhalla_id::int AS "brawlhallaId", shuffled.region
    FROM shuffled
    JOIN unnest(${[...playersByRegion.keys()]}::text[], ${[...playersByRegion.values()]}::int[])
      AS sample (region, players) USING (region)
    WHERE shuffled.position <= sample.players
    ORDER BY shuffled.position, shuffled.brawlhalla_id
  `
}
