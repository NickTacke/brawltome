import type { Sql } from '@brawltome/foundation'
import { completeRankingRetentionLease, lockActiveRankingRetentionLease } from '@brawltome/queue'
import type { RankingRetentionAuthorization, RankingRetentionInput, RankingRetentionResult } from '../retention'
import { validateRankingRetentionInput } from '../retention'

// the retention delete commits only while this worker still holds the maintenance lease: the lease row stays
// locked until commit, so an expired or replaced lease can't delete a batch twice or after a takeover. the
// operation completes in the same transaction, so a batch that outlives the lease is not re-run
export async function expireGenerations(
  client: Sql,
  authorization: RankingRetentionAuthorization,
  input: RankingRetentionInput,
): Promise<RankingRetentionResult> {
  const { retentionHours, maxGenerations } = validateRankingRetentionInput(input)

  return client.begin(async (sql) => {
    if (!(await lockActiveRankingRetentionLease(sql, authorization))) {
      return { outcome: 'lease-lost' as const }
    }

    const [expired] = await sql<Array<{ deleted_generations: number; expirable_generations: number }>>`
          SELECT deleted_generations, expirable_generations
          FROM rankings.expire_v1_generations(
            clock_timestamp() - make_interval(hours => ${retentionHours}::integer),
            ${maxGenerations}::integer
          )
        `

    const isCompleted = await completeRankingRetentionLease(sql, authorization)

    // the lease row has been locked since the check above, so completion can't lose it; fail loudly if it did
    if (!isCompleted) {
      throw new Error('ranking retention lease changed while its row was locked')
    }

    return {
      outcome: 'completed' as const,
      deletedGenerations: expired?.deleted_generations ?? 0,
      expirableGenerations: expired?.expirable_generations ?? 0,
    }
  })
}
