export type SucceededRetention = { kind: string; keepDays: number }

type RetainedJob = { kind: string; keepSucceededDays?: number }

// a job without keepSucceededDays keeps its succeeded operations forever. a window that isn't a whole number of days
// refuses to start instead of deleting rows nobody meant to delete
export function succeededRetention(jobs: readonly RetainedJob[]): SucceededRetention[] {
  const retention: SucceededRetention[] = []

  for (const { kind, keepSucceededDays } of jobs) {
    if (keepSucceededDays === undefined) {
      continue
    }

    if (!Number.isInteger(keepSucceededDays) || keepSucceededDays < 1) {
      throw new Error(
        `succeeded retention for job ${kind}: keepSucceededDays must be a whole number of days, at least 1`,
      )
    }

    retention.push({ kind, keepDays: keepSucceededDays })
  }

  return retention
}
