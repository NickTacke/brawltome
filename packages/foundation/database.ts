import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

export type Sql = postgres.Sql
export type TransactionSql = postgres.TransactionSql
// a client or a transaction
export type Queryable = postgres.ISql

export type Database = {
  sql: Sql
  db: PostgresJsDatabase
  close(): Promise<void>
}

// a drizzle transaction on a Database
export type Transaction = Parameters<Parameters<Database['db']['transaction']>[0]>[0]

// every read in the transaction sees the same snapshot, so results read together agree with each other; it takes
// no locks, so it never waits on a writer
export const readOnlySnapshot = { isolationLevel: 'repeatable read', accessMode: 'read only' } as const

export type CreateDatabaseOptions = {
  maxConnections: number
  applicationName: string
  statementTimeoutMs?: number
}

const closeTimeoutSeconds = 5

export function createDatabase(connectionString: string, options: CreateDatabaseOptions): Database {
  const sql = postgres(connectionString, {
    max: options.maxConnections,
    connection: sessionSettings(options),
  })

  return databaseOn(sql)
}

// a Database on a client opened elsewhere; close() ends that client
export function databaseOn(sql: Sql): Database {
  const db = drizzle(withOwnParsers(sql))

  return {
    sql,
    db,
    close: () => sql.end({ timeout: closeTimeoutSeconds }),
  }
}

// drizzle swaps its client's date and json parsers and serializers for pass-throughs, which on the shared client
// would hand every module date strings and reject Date parameters. drizzle gets a view of the client with its own
// copy of the tables, so it runs on the same connections while sql keeps the postgres.js defaults
function withOwnParsers(sql: Sql): Sql {
  const options = {
    ...sql.options,
    parsers: { ...sql.options.parsers },
    serializers: { ...sql.options.serializers },
  }

  return Object.assign(Object.create(sql), { options })
}

function sessionSettings(options: CreateDatabaseOptions): Record<string, string> {
  const settings: Record<string, string> = { application_name: options.applicationName }

  if (options.statementTimeoutMs !== undefined) {
    settings.statement_timeout = String(options.statementTimeoutMs)
  }

  return settings
}
