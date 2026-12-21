import type { Database } from '@brawltome/foundation'
import { sql } from 'drizzle-orm'
import type postgres from 'postgres'
import { attempts, operations } from './tables'

export async function inspectOperation(database: Database, operationId: string) {
  const [operation] = await database.db.execute<postgres.Row>(sql`
    SELECT * FROM ${operations} WHERE ${operations.id} = ${operationId}
  `)

  const attemptRows = await database.db.execute<postgres.Row>(sql`
    SELECT * FROM ${attempts} WHERE ${attempts.operationId} = ${operationId} ORDER BY ${attempts.attemptNumber}
  `)

  return { operation, attempts: attemptRows }
}
