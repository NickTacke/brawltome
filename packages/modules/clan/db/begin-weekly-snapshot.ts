import type { Database } from '@brawltome/foundation'
import { eq } from 'drizzle-orm'
import { weeklySnapshotRuns } from './tables'

export type WeeklySnapshotRun = { isSourceDown: boolean; isCompleted: boolean }

// reuses the run an earlier attempt left, so the job carries on with the clans it has yet to ask for
export async function beginWeeklySnapshot(database: Database, weekStarting: string): Promise<WeeklySnapshotRun> {
  await database.db.insert(weeklySnapshotRuns).values({ weekStarting }).onConflictDoNothing()

  const [run] = await database.db
    .select({
      sourceDownSince: weeklySnapshotRuns.sourceDownSince,
      completedAt: weeklySnapshotRuns.completedAt,
    })
    .from(weeklySnapshotRuns)
    .where(eq(weeklySnapshotRuns.weekStarting, weekStarting))

  if (!run) {
    throw new Error(`begin weekly snapshot for week ${weekStarting}: the run row is missing`)
  }

  return {
    isSourceDown: run.sourceDownSince !== null,
    isCompleted: run.completedAt !== null,
  }
}
