import { createDatabase } from '@brawltome/foundation'
import { BuildAlreadySeenError } from '../build-rereads'
import { BuildCommandError, runBuildCommand } from '../build-rereads-cli'

// the replay-build command, against the database DATABASE_URL names; see build-rereads-cli.ts

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  console.error('replay-build: DATABASE_URL is required')
  process.exit(1)
}

const database = createDatabase(databaseUrl, { maxConnections: 1, applicationName: 'brawltome-replay-build' })

try {
  await runBuildCommand(process.argv.slice(2), { sql: database.sql, print: (line) => console.log(line) })
} catch (error) {
  if (!(error instanceof BuildCommandError || error instanceof BuildAlreadySeenError)) {
    throw error
  }

  console.error(`replay-build: ${error.message}`)
  process.exitCode = 1
} finally {
  await database.close()
}
