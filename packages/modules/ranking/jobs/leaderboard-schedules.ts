import type { Database } from '@brawltome/foundation'
import type { FixedSchedule } from '@brawltome/queue'
import { disableFixedSchedule, reconcileFixedSchedule } from '@brawltome/queue'
import type { LeaderboardOperationKind } from '../domain/leaderboard-operation'
import { leaderboardCollectionContract, leaderboardDeepCrawlContract } from './leaderboard-job-contracts'
import type { LeaderboardDeepCrawlPayload, LeaderboardOperationPayload } from './leaderboard-payloads'

export type CreateLeaderboardSchedule = FixedSchedule<LeaderboardOperationPayload> & {
  kind: LeaderboardOperationKind
  workClass: 'leaderboard'
}

export type CreateLeaderboardDeepCrawlSchedule = FixedSchedule<LeaderboardDeepCrawlPayload> & {
  workClass: 'leaderboard'
}

function assertPayloadIntervalMatches(schedule: CreateLeaderboardSchedule | CreateLeaderboardDeepCrawlSchedule): void {
  if (schedule.payload.intervalMs !== schedule.intervalMs) {
    throw new Error(`reconcile schedule ${schedule.scheduleKey}: payload intervalMs must match the schedule intervalMs`)
  }
}

export async function reconcileLeaderboardSchedule(database: Database, schedule: CreateLeaderboardSchedule) {
  assertPayloadIntervalMatches(schedule)

  return reconcileFixedSchedule(database, { job: leaderboardCollectionContract(schedule.kind), schedule })
}

// deep crawl is switched by worker configuration, so turning it back on re-enables a paused schedule
export async function reconcileLeaderboardDeepCrawlSchedule(
  database: Database,
  schedule: CreateLeaderboardDeepCrawlSchedule,
) {
  assertPayloadIntervalMatches(schedule)

  return reconcileFixedSchedule(database, { job: leaderboardDeepCrawlContract, schedule, reenable: true })
}

export function disableLeaderboardDeepCrawlSchedule(database: Database, scheduleKey: string) {
  return disableFixedSchedule(database, { scheduleKey, job: leaderboardDeepCrawlContract })
}
