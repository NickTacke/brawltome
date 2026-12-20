import { sql } from 'drizzle-orm'
import type { Transaction } from './transaction'

export async function lockScheduleKey(transaction: Transaction, scheduleKey: string): Promise<void> {
  await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${scheduleKey}))`)
}
