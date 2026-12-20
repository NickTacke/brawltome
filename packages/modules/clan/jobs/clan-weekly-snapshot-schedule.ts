import type { Database } from '@brawltome/foundation'
import type { CreateClanWeeklySnapshotSchedule } from '@brawltome/queue'
import { reconcileFixedSchedule } from '@brawltome/queue'
import { clanWeeklySnapshotContract } from './clan-weekly-snapshot-contract'

export function reconcileClanWeeklySnapshotSchedule(database: Database, schedule: CreateClanWeeklySnapshotSchedule) {
  return reconcileFixedSchedule(database, { job: clanWeeklySnapshotContract, schedule })
}
