import { randomBytes } from 'node:crypto'
import postgres from 'postgres'
import type { Database, Sql } from './database'
import { createDatabase, databaseOn } from './database'
import { asError } from './errors'
import type { Migration } from './migration'
import { orderMigrations } from './migrations/order'
import { migratePostgres } from './migrations/postgres'
import type { BrawltomeModule } from './module'
import { checkModuleList } from './module'
import type { ModuleLogger } from './module-runtime'
import type { ObjectStore } from './object-store'

export { expectTablesMatchDatabase } from './table-drift'

export const silentLogger: ModuleLogger = { error: () => undefined }

export type CreateTestDatabaseOptions = {
  // names the test in the database name and in errors, e.g. player_ranked
  label: string
  modules: readonly BrawltomeModule[]
}

// a Database, so tests hand it straight to the module factories; close() ends the client, drop() also removes it
export type TestDatabase = Database & {
  connectionString: string
  drop(): Promise<void>
}

const maxNameBytes = 63
const clientConnections = 5
// lets tests that count connections in pg_stat_activity leave out their own
const testApplicationName = 'brawltome-test'

export async function createTestDatabase({ label, modules }: CreateTestDatabaseOptions): Promise<TestDatabase> {
  const databaseName = testDatabaseName(label)

  const serverUrl = process.env.DATABASE_URL

  if (!serverUrl) {
    throw new Error(`DATABASE_URL is required for Postgres tests (${label})`)
  }

  checkModuleList(modules)
  const migrations = orderMigrations(modules.flatMap((module) => module.migrations))

  await ensureServerRolesOnce()

  // the name is checked against [a-z0-9_] above, so quoting it is enough
  await runAsAdmin(serverUrl, `CREATE DATABASE "${databaseName}"`)
  const dropDatabase = () => runAsAdmin(serverUrl, `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
  const connectionString = withDatabaseName(serverUrl, databaseName)

  await migrateOrDrop(connectionString, migrations, dropDatabase)

  const database = openTestClient(connectionString)

  return {
    ...database,
    connectionString,
    drop: () => closeAndDrop(database, dropDatabase, databaseName),
  }
}

// the roles production creates before any migration runs, which some migrations grant to
const serverRoles = ['brawltome_runtime', 'brawltome_dead_letter'] as const

// roles belong to the whole server, so test files running in parallel share them: they are created once and never
// dropped, because a drop races the grants another file's migrations make
export async function ensureServerRoles(): Promise<void> {
  const serverUrl = process.env.DATABASE_URL

  if (!serverUrl) {
    throw new Error('DATABASE_URL is required to create the production roles')
  }

  for (const role of serverRoles) {
    await ensureServerRole(serverUrl, role)
  }
}

let serverRolesReady: Promise<void> | undefined

function ensureServerRolesOnce(): Promise<void> {
  serverRolesReady ??= ensureServerRoles()

  return serverRolesReady
}

// one lock for every file, so two files never create or alter a role at the same moment
const serverRolesLock = 'brawltome_test_server_roles'

async function ensureServerRole(serverUrl: string, role: string): Promise<void> {
  const attributes = 'LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS'

  // a role left by an older run can lack the login production gives it
  const statement = `
    DO $$
    BEGIN
      PERFORM pg_advisory_xact_lock(hashtext('${serverRolesLock}'));

      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN
        CREATE ROLE ${role} ${attributes};
      ELSIF NOT (SELECT rolcanlogin FROM pg_roles WHERE rolname = '${role}') THEN
        ALTER ROLE ${role} ${attributes};
      END IF;
    END
    $$`

  try {
    await runAsAdmin(serverUrl, statement)
  } catch (error) {
    throw new Error(`create the ${role} role: ${errorMessage(error)}`, { cause: error })
  }
}

// another client on a test database, like the one a separate or restarted process opens; the caller closes it
export function openTestClient(connectionString: string): Database {
  return createDatabase(connectionString, { maxConnections: clientConnections, applicationName: testApplicationName })
}

export type PlanNode = {
  'Node Type': string
  'Relation Name'?: string
  Alias?: string
  'Index Name'?: string
  Plans?: PlanNode[]
}

// the statements a call sends, as postgres.js prepares them; without fetch_types the client's own pg_type lookup
// is not among them
export async function captureStatements(
  connectionString: string,
  run: (database: Database) => Promise<unknown>,
): Promise<string[]> {
  const statements: string[] = []

  const capturing = databaseOn(
    postgres(connectionString, { max: 1, fetch_types: false, debug: (_, query) => statements.push(query) }),
  )

  try {
    await run(capturing)
  } finally {
    await capturing.close()
  }

  return statements
}

function collectPlanNodes(node: PlanNode): PlanNode[] {
  return [node, ...(node.Plans ?? []).flatMap(collectPlanNodes)]
}

// postgres.js prepares every statement, and Postgres may run a prepared statement on a generic plan after five runs
export async function genericPlanNodes(sql: Sql, statement: string): Promise<PlanNode[]> {
  const [{ 'QUERY PLAN': plan }] = await sql.unsafe<Array<{ 'QUERY PLAN': Array<{ Plan: PlanNode }> }>>(
    `EXPLAIN (GENERIC_PLAN, FORMAT JSON) ${statement}`,
  )

  return collectPlanNodes(plan[0].Plan)
}

// the database goes even when closing the client fails, and neither failure is lost
async function closeAndDrop(
  database: Database,
  dropDatabase: () => Promise<void>,
  databaseName: string,
): Promise<void> {
  const closeError = await failureOf(() => database.close())
  const dropError = await failureOf(dropDatabase)

  if (closeError !== undefined && dropError !== undefined) {
    throw new AggregateError(
      [closeError, dropError],
      `drop test database ${databaseName}: closing the client and dropping the database both failed`,
    )
  }

  if (dropError !== undefined) {
    throw dropError
  }

  if (closeError !== undefined) {
    throw closeError
  }
}

async function failureOf(run: () => Promise<unknown>): Promise<Error | undefined> {
  try {
    await run()

    return undefined
  } catch (error) {
    return asError(error, 'test database cleanup failed')
  }
}

function testDatabaseName(label: string): string {
  if (!/^[a-z0-9_]+$/.test(label)) {
    throw new Error(`test database label ${label} may only contain a-z, 0-9 and _`)
  }

  const suffix = randomBytes(6).toString('hex')
  const databaseName = `bt_${label}_${process.pid}_${suffix}`

  if (Buffer.byteLength(databaseName) > maxNameBytes) {
    throw new Error(`test database label ${label} is too long for the ${maxNameBytes}-byte Postgres name limit`)
  }

  return databaseName
}

function withDatabaseName(serverUrl: string, databaseName: string): string {
  const url = new URL(serverUrl)

  url.pathname = `/${databaseName}`

  return url.toString()
}

// CREATE and DROP DATABASE can't run inside the database they touch, so they go through postgres
async function runAsAdmin(serverUrl: string, statement: string): Promise<void> {
  const admin = postgres(withDatabaseName(serverUrl, 'postgres'), { max: 1 })

  try {
    await admin.unsafe(statement)
  } finally {
    await admin.end()
  }
}

// a half-migrated database is useless to the test, so it goes rather than leaking
async function migrateOrDrop(
  connectionString: string,
  migrations: readonly Migration[],
  dropDatabase: () => Promise<void>,
): Promise<void> {
  try {
    await migratePostgres(connectionString, migrations)
  } catch (error) {
    await dropDatabase()
    const databaseName = new URL(connectionString).pathname.slice(1)

    throw new Error(`migrate test database ${databaseName}: ${errorMessage(error)}`, { cause: error })
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// keys() comes back sorted
export function createMemoryObjectStore(): ObjectStore & { keys(): string[] } {
  const objects = new Map<string, Uint8Array>()

  return {
    async put(key, body) {
      objects.set(key, body.slice())
    },

    async get(key) {
      return objects.get(key)?.slice() ?? null
    },

    async delete(key) {
      objects.delete(key)
    },

    keys() {
      return [...objects.keys()].sort()
    },
  }
}
