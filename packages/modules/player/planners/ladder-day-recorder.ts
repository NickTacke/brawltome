import type { Database } from '@brawltome/foundation'
import { recordLadderDay } from '../db/ladder/record-day'

// seasons start at 14:00 utc, so in the hour before it a finished season still stands complete. later that day its
// rows are being overwritten, so a day that missed the hour is skipped
const recordedHourUtc = 13

const retryMs = 60 * 1000

export function createLadderDayRecorder(database: Database, now: () => number = Date.now) {
  let lastRecordedDay: string | null = null
  let nextAttemptAtMs = 0

  return {
    async tick(): Promise<number> {
      const startedAtMs = now()
      const time = new Date(startedAtMs)
      const day = time.toISOString().slice(0, 10)

      if (time.getUTCHours() !== recordedHourUtc || day === lastRecordedDay || startedAtMs < nextAttemptAtMs) {
        return 0
      }

      nextAttemptAtMs = startedAtMs + retryMs

      const recorded = await recordLadderDay(database, day)

      lastRecordedDay = day

      return recorded
    },
  }
}
