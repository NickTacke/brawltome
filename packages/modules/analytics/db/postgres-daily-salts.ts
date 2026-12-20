import type { Database } from '@brawltome/foundation'
import { ensureDailySalt } from './ensure-daily-salt'

export function createPostgresDailySalts(database: Database) {
  return {
    saltFor: (day: string) => ensureDailySalt(database, day),
  }
}
