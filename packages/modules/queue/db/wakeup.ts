import type { Transaction } from '@brawltome/foundation'
import { sql } from 'drizzle-orm'

export const wakeupChannel = 'refresh_operations_wakeup'

// delivered when the transaction commits
export async function notifyWakeup(transaction: Transaction, operationId: string): Promise<void> {
  await transaction.execute(sql`SELECT pg_notify(${wakeupChannel}, ${operationId})`)
}
