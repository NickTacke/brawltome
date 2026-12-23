import type { Database } from '@brawltome/foundation'
import type { RankedCoverageCandidate } from '../../domain/ranked-coverage-policy'

type CandidateRow = { brawlhalla_id: number; rating: number; last_success_at: Date | null }

// a standing that changed since the cutoff means the player played ranked since
export async function readRankedCoverageCandidates(
  database: Database,
  input: { minimumRating: number; playedRankedSince: Date },
): Promise<RankedCoverageCandidate[]> {
  const rows = await database.sql<CandidateRow[]>`
    SELECT observation.brawlhalla_id, observation.rating, profile.last_success_at
    FROM players.leaderboard_ranked_observations observation
    LEFT JOIN players.ranked_profiles profile USING (brawlhalla_id)
    WHERE observation.rating >= ${input.minimumRating}
      AND observation.observed_at >= ${input.playedRankedSince}
  `

  return rows.map((row) => ({
    brawlhallaId: row.brawlhalla_id,
    rating: row.rating,
    lastSuccessAt: row.last_success_at,
  }))
}

// by any refresh path
export async function readLastRankedSuccess(database: Database, brawlhallaId: number): Promise<Date | null> {
  const [row] = await database.sql<Array<{ last_success_at: Date | null }>>`
    SELECT last_success_at FROM players.ranked_profiles WHERE brawlhalla_id = ${brawlhallaId}
  `

  return row?.last_success_at ?? null
}

export function createPostgresRankedCoverage(database: Database) {
  return {
    candidates: (input: { minimumRating: number; playedRankedSince: Date }) =>
      readRankedCoverageCandidates(database, input),

    lastRankedSuccess: (brawlhallaId: number) => readLastRankedSuccess(database, brawlhallaId),
  }
}

export type PostgresRankedCoverage = ReturnType<typeof createPostgresRankedCoverage>
