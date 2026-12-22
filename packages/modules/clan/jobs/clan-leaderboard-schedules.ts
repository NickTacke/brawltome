import type { Database } from '@brawltome/foundation'
import type { FixedSchedule } from '@brawltome/queue'
import { reconcileFixedSchedule } from '@brawltome/queue'
import type { ClanLeaderboardPayload } from './clan-leaderboard-contracts'
import { clanLeaderboardContract, clanLeaderboardRefreshContract } from './clan-leaderboard-contracts'

export type CreateClanLeaderboardSchedule = FixedSchedule<ClanLeaderboardPayload> & { workClass: 'maintenance' }

export function reconcileClanLeaderboardSchedule(database: Database, schedule: CreateClanLeaderboardSchedule) {
  return reconcileFixedSchedule(database, { job: clanLeaderboardContract, schedule })
}

export function reconcileClanLeaderboardRefreshSchedule(database: Database, schedule: CreateClanLeaderboardSchedule) {
  return reconcileFixedSchedule(database, { job: clanLeaderboardRefreshContract, schedule })
}
