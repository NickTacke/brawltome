import type { Database } from '@brawltome/foundation'
import type { FixedSchedule } from '@brawltome/queue'
import { reconcileFixedSchedule } from '@brawltome/queue'
import type { ClanWeeklySnapshotPayload } from './clan-weekly-snapshot-contract'
import { clanWeeklySnapshotContract } from './clan-weekly-snapshot-contract'

export type CreateClanWeeklySnapshotSchedule = FixedSchedule<ClanWeeklySnapshotPayload> & {
  workClass: 'maintenance'
}

export function reconcileClanWeeklySnapshotSchedule(database: Database, schedule: CreateClanWeeklySnapshotSchedule) {
  return reconcileFixedSchedule(database, { job: clanWeeklySnapshotContract, schedule })
}
