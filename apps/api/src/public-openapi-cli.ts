import { createDatabase, listPublicApiSections } from '@brawltome/foundation'
import type { ApiRuntime } from './modules'
import { apiModules } from './modules'
import { REST_PREFIX } from './orpc/mount'
import { generatePublicDocument } from './orpc/reference'
import { createOrpcRouter } from './orpc/router'

// postgres.js connects on the first query, and generating the document runs none
const database = createDatabase('postgres://localhost/public-openapi', {
  maxConnections: 1,
  applicationName: 'public-openapi',
})

const runtime: ApiRuntime = {
  database,
  logger: { error: () => undefined },
  discovery: { metrics: null },
  player: { readBoardPlaces: async () => new Map(), searchPlayers: async () => [] },
  replays: { files: null, art: null, operatorAccountIds: [], isOpen: false },
  apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
}

// prints the document /docs/openapi.json serves, for the published api client to generate its types from
const router = createOrpcRouter(apiModules, runtime, {})
const document = await generatePublicDocument(router, listPublicApiSections(apiModules), REST_PREFIX)

process.stdout.write(`${JSON.stringify(document, null, 2)}\n`)
await database.close()
