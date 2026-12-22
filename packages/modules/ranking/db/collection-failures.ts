import { randomUUID } from 'node:crypto'
import type { Sql } from '@brawltome/foundation'
import { lockActiveLeaderboardLease } from '@brawltome/queue'
import { leaderboardModeFromOperationKind } from '../domain/leaderboard-operation'
import type { LeaderboardScope, RankingPublicationAuthorization } from '../domain/leaderboard-publication'
import type { LeaderboardMode } from '../domain/leaderboard-source'

export async function recordCollectionFailure(
  client: Sql,
  authorization: RankingPublicationAuthorization,
  failure: { mode: LeaderboardMode; scope: LeaderboardScope; checkedAt: Date; code: string; message: string },
) {
  return client.begin(async (sql) => {
    if (leaderboardModeFromOperationKind(authorization.operationKind) !== failure.mode) {
      throw new Error('failure mode does not match operation kind')
    }

    if (!(await lockActiveLeaderboardLease(sql, authorization))) {
      return 'lease-lost' as const
    }

    const scheduleWindowAt = authorization.scheduleWindowAt
      ? new Date(authorization.scheduleWindowAt)
      : failure.checkedAt

    await sql`
          INSERT INTO rankings.collection_failures
            (id, mode, scope, operation_key, schedule_window_at, checked_at, code, message)
          VALUES
            (${randomUUID()}, ${failure.mode}, ${failure.scope}, ${authorization.operationKey}, ${scheduleWindowAt},
             ${failure.checkedAt}, ${failure.code}, ${failure.message})
        `

    return 'recorded' as const
  })
}
