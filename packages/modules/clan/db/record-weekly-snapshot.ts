import type { Transaction } from '@brawltome/foundation'
import { excluded } from './excluded'
import { weeklySnapshots } from './tables'

export type WeeklySnapshotRecord = {
  weekStarting: string
  clanId: number
  // null when the clan is skipped this week, so the run doesn't ask for it again
  guildPoints: string | null
  sourceRank: number | null
}

export async function recordWeeklySnapshot(transaction: Transaction, record: WeeklySnapshotRecord): Promise<void> {
  const { weekStarting, clanId, guildPoints, sourceRank } = record

  await transaction
    .insert(weeklySnapshots)
    .values({ weekStarting, clanId, guildPoints, sourceRank })
    .onConflictDoUpdate({
      target: [weeklySnapshots.weekStarting, weeklySnapshots.clanId],
      set: { guildPoints: excluded(weeklySnapshots.guildPoints), sourceRank: excluded(weeklySnapshots.sourceRank) },
    })
}
