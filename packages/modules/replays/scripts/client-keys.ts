import { homedir } from 'node:os'
import { join } from 'node:path'
import { SiteHasKeyError } from '@brawltome/api-keys'
import { createDatabase } from '@brawltome/foundation'
import { ClientCommandError, runClientCommand } from '../client-keys-cli'

// the replay-api client command, against the database DATABASE_URL names; see client-keys-cli.ts for its commands

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  console.error('replay-api-client: DATABASE_URL is required')
  process.exit(1)
}

const database = createDatabase(databaseUrl, { maxConnections: 1, applicationName: 'brawltome-replay-api-client' })
const keyFolder = join(homedir(), '.config', 'brawltome', 'replay-api-keys')

try {
  await runClientCommand(process.argv.slice(2), {
    sql: database.sql,
    keyFolder,
    print: (line) => console.log(line),
  })
} catch (error) {
  if (!(error instanceof ClientCommandError || error instanceof SiteHasKeyError)) {
    throw error
  }

  console.error(`replay-api-client: ${error.message}`)
  process.exitCode = 1
} finally {
  await database.close()
}
