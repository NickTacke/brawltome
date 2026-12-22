import type { Database } from '@brawltome/foundation'
import type { FixedSchedule } from '@brawltome/queue'
import { reconcileFixedSchedule } from '@brawltome/queue'
import type { SeasonPicksPayload } from './season-picks-contract'
import { seasonPicksContract } from './season-picks-contract'

export type CreateSeasonPicksSchedule = FixedSchedule<SeasonPicksPayload> & { workClass: 'global-statistics' }

export function reconcileSeasonPicksSchedule(database: Database, schedule: CreateSeasonPicksSchedule) {
  return reconcileFixedSchedule(database, { job: seasonPicksContract, schedule })
}
