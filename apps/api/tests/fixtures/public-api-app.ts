import type { Database } from '@brawltome/foundation'
import { listPublicApiSections } from '@brawltome/foundation'
import { silentLogger } from '@brawltome/foundation/testing'
import type { Hono } from 'hono'
import type { ReadArt } from '../../src/docs/player/example-replay'
import type { ApiRuntime } from '../../src/modules'
import { apiModules } from '../../src/modules'
import { createOrpcRouter } from '../../src/orpc/router'
import { createRouterApp } from './router-app'

// building the procedures only hands the database to them; the tests that use this call no handler that would read it
export const idleApiRuntime: ApiRuntime = {
  database: {} as Database,
  logger: silentLogger,
  discovery: { metrics: null },
  player: { readBoardPlaces: async () => new Map(), searchPlayers: async () => [] },
  replays: { files: null, art: null, operatorAccountIds: [], isOpen: false },
  apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
}

export function createPublicApiApp(options: { readArt?: ReadArt } = {}): Hono {
  const router = createOrpcRouter(apiModules, idleApiRuntime, {})

  return createRouterApp({
    internalSecret: undefined,
    router,
    publicSections: listPublicApiSections(apiModules),
    readArt: options.readArt,
  })
}
