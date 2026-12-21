import type { Database } from '@brawltome/foundation'
import { queueModule } from '@brawltome/queue'
import type postgres from 'postgres'
import { accountsModule } from './index'

// accounts' migrations move a table out of the queue's schema, so a test database needs both, in this order
export const accountsTestModules = [queueModule, accountsModule] as const

// every stored proof effect of the effect operation, for tests that check what a run wrote
export function readProofEffectRows(database: Database, effectOperationId: string): Promise<postgres.Row[]> {
  return database.sql`SELECT * FROM accounts.proof_effects WHERE operation_id = ${effectOperationId}`
}
