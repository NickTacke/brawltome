import { createDatabase, listPublicApiSections } from '@brawltome/foundation'
import type { ReplayApiRuntime } from '@brawltome/replay-api'
import { apiModules } from './modules'
import { REST_PREFIX } from './orpc/mount'
import { generatePublicDocument } from './orpc/reference'
import { createOrpcRouter } from './orpc/router'

// postgres.js connects on the first query, and generating the document runs none
const database = createDatabase('postgres://localhost/public-openapi', {
  maxConnections: 1,
  applicationName: 'public-openapi',
})

const runtime: ReplayApiRuntime = {
  database,
  logger: { error: () => undefined },
  replayApi: { admitApiClient: async () => ({ outcome: 'admitted' }) },
}

// prints the document /docs/openapi.json serves, for the published api client to generate its types from
const router = createOrpcRouter(apiModules, runtime, {})
const document = await generatePublicDocument(router, listPublicApiSections(apiModules), REST_PREFIX)

process.stdout.write(`${JSON.stringify(document, null, 2)}\n`)
await database.close()
