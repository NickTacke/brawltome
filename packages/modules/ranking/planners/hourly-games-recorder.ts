import type { Database } from '@brawltome/foundation'
import { recordHourlyGames } from '../db/record-hourly-games'

// scans land every fifteen minutes, and are kept for a day
const recordIntervalMs = 10 * 60 * 1000

// soon enough that the planner alert, which counts failures per quarter hour, still notices
const retryMs = 60 * 1000

export function createHourlyGamesRecorder(database: Database, now: () => number = Date.now) {
  let nextRecordAtMs = 0

  return {
    async tick(): Promise<number> {
      const startedAtMs = now()

      if (startedAtMs < nextRecordAtMs) {
        return 0
      }

      nextRecordAtMs = startedAtMs + retryMs

      const recorded = await recordHourlyGames(database.sql)

      nextRecordAtMs = startedAtMs + recordIntervalMs

      return recorded
    },
  }
}
