import type { TransactionSql } from '@brawltome/foundation'

// every write to a client's keys takes this first. it leaves room for rows of other tables that point at the client
export async function lockClientRow(transaction: TransactionSql, clientId: string): Promise<void> {
  await transaction`SELECT id FROM api_keys.clients WHERE id = ${clientId} FOR NO KEY UPDATE`
}
