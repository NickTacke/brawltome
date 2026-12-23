import type { LadderModeContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { ladderResetBy } from '../../domain/season-starts'

// ten elo a step, so the last one starts at 2490
export const ladderLowestRating = 200
export const ladderRatingStep = 10
export const ladderStepCount = 230

export type LadderStep = { region: RankedRegion; step: number; players: number; games: number; wins: number }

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
           least(greatest((rating - ${ladderLowestRating}::int) / ${ladderRatingStep}::int, 0), ${ladderStepCount - 1}::int)
             AS step,
           count(*)::int AS players,
           sum(games)::int AS games,
           sum(wins)::int AS wins
    FROM ${sql(observationTables[mode])}
    WHERE observed_at >= ${ladderResetBy(startsAt)}
      AND games > 0
      AND region = ANY(${[...rankedRegions]}::text[])
    GROUP BY 1, 2
  `
}
