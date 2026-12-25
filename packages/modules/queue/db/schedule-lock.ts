import type { Transaction } from '@brawltome/foundation'
import { sql } from 'drizzle-orm'

export async function lockScheduleKey(transaction: Transaction, scheduleKey: string): Promise<void> {
  await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${scheduleKey}))`)
}
