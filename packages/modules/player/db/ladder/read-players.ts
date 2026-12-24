import type { Database } from '@brawltome/foundation'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { ladderResetBy } from '../../domain/season-starts'

type LadderFilter = { startsAt: string; ratingFloor: number; gamesFloor: number }

export type LadderPlayer = { brawlhallaId: number; region: RankedRegion }

// changedAt is when we first saw these numbers. they only change when the player plays
export type LadderStanding = LadderPlayer & { rating: number; changedAt: Date }

// everybody on the 1v1 ladder this season who reaches both floors. the order says nothing about the players, so the
// first hundred are as good a sample as any
export function readLadderPlayers(
  database: Database,
  { startsAt, ratingFloor, gamesFloor }: LadderFilter,
): Promise<LadderStanding[]> {
  return database.sql<LadderStanding[]>`
    SELECT brawlhalla_id::int AS "brawlhallaId", region, rating, observed_at AS "changedAt"
    FROM players.leaderboard_ranked_observations
    WHERE observed_at >= ${ladderResetBy(startsAt)}
      AND rating >= ${ratingFloor}
      AND games >= ${gamesFloor}
      AND region = ANY(${[...rankedRegions]}::text[])
    ORDER BY md5(brawlhalla_id::text), brawlhalla_id
  `
}
