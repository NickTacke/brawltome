import type { Database } from '@brawltome/foundation'
import { readAttemptHistory } from '@brawltome/queue'
import { interactivePlayerRefreshContract } from './interactive-player-refresh-contract'

// a planner's own last background refresh for a player and its last dead-lettered one, if any
export type FreshnessAttempt = { brawlhallaId: number; lastPlannedAt: Date | null; lastFailedAt: Date | null }

export async function recentRefreshAttempts(
  database: Database,
  input: { source: string; windowDays: number },
): Promise<FreshnessAttempt[]> {
  const history = await readAttemptHistory(database, {
    kind: interactivePlayerRefreshContract.kind,
    groupByPayloadField: 'brawlhallaId',
    windowDays: input.windowDays,
    provenanceSources: [input.source],
  })

  return history.map((row) => ({
    brawlhallaId: Number(row.payloadValue),
    lastPlannedAt: row.lastCreatedAt,
    lastFailedAt: row.lastDeadLetteredAt,
  }))
}
