import type { LadderModeContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import type { RatingStep } from '../../domain/ladder-shares'
import { ladderResetBy } from '../../domain/season-starts'

export const ladderRatingStep = 10

// far above anyone, so one broken rating can't stretch a ladder over millions of steps
const impossibleRating = 10_000

export type LadderStep = RatingStep & { region: RankedRegion }

const observationTables = {
  '1v1': 'players.leaderboard_ranked_observations',
  '2v2': 'players.leaderboard_team_observations',
  solo2v2: 'players.leaderboard_solo_queue_observations',
} as const satisfies Record<LadderModeContract, string>

// only the steps somebody stands on
export function readLadderSteps(database: Database, mode: LadderModeContract, startsAt: string): Promise<LadderStep[]> {
  const { sql } = database

  return sql<LadderStep[]>`
    SELECT region,
           rating / ${ladderRatingStep}::int * ${ladderRatingStep}::int AS rating,
           count(*)::int AS players,
           sum(games)::int AS games,
           sum(wins)::int AS wins
    FROM ${sql(observationTables[mode])}
    WHERE observed_at >= ${ladderResetBy(startsAt)}
      AND games > 0
      AND rating < ${impossibleRating}
      AND region = ANY(${[...rankedRegions]}::text[])
    GROUP BY 1, 2
  `
}
