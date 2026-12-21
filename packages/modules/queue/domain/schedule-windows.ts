export type DueWindows = {
  firstWindowNumber: number
  lastWindowNumber: number
  nextWindowNumber: number
  missedWindowCount: number
  latenessMs: number
}

// all due windows become one occurrence: the schedule runs the first and counts the rest as missed, so a worker
// that was down does not replay every window
export function describeDueWindows(schedule: {
  nextWindowNumber: number
  nextDueAt: Date
  dueWindowCount: number
  materializedAt: Date
}): DueWindows {
  const firstWindowNumber = schedule.nextWindowNumber
  const nextWindowNumber = firstWindowNumber + schedule.dueWindowCount

  return {
    firstWindowNumber,
    lastWindowNumber: nextWindowNumber - 1,
    nextWindowNumber,
    missedWindowCount: schedule.dueWindowCount - 1,
    latenessMs: Math.max(0, schedule.materializedAt.getTime() - schedule.nextDueAt.getTime()),
  }
}

export function scheduledDedupeKey(
  scheduleId: string,
  firstWindowNumber: number,
  activeScheduleKey: string | undefined,
): string {
  if (activeScheduleKey) {
    return `schedule:${scheduleId}:${activeScheduleKey}`
  }

  return `schedule:${scheduleId}:${firstWindowNumber}`
}
