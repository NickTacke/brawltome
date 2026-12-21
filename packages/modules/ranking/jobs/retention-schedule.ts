import type { Database } from '@brawltome/foundation'
import type { FixedSchedule } from '@brawltome/queue'
import { disableFixedSchedule, reconcileFixedSchedule } from '@brawltome/queue'
import type { RankingRetentionPayload } from './ranking-retention-contract'
import { rankingRetentionContract } from './ranking-retention-contract'

export type CreateRankingRetentionSchedule = FixedSchedule<RankingRetentionPayload> & {
  workClass: 'maintenance'
}

// turning retention back on re-enables a schedule that was paused
export function reconcileRankingRetentionSchedule(database: Database, schedule: CreateRankingRetentionSchedule) {
  return reconcileFixedSchedule(database, { job: rankingRetentionContract, schedule, reenable: true })
}

export function disableRankingRetentionSchedule(database: Database, scheduleKey: string) {
  return disableFixedSchedule(database, { scheduleKey, job: rankingRetentionContract })
}
