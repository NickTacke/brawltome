import type { Database } from '@brawltome/foundation'
import { listPublicApiSections } from '@brawltome/foundation'
import { silentLogger } from '@brawltome/foundation/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import type { ReadArt } from '../../src/docs/player/example-replay'
import type { ApiRuntime } from '../../src/modules'
import { apiModules } from '../../src/modules'
import { createOrpcRoutes } from '../../src/orpc/mount'
import { createOrpcRouter } from '../../src/orpc/router'

// building the procedures only hands the database to them; the reference and the docs call no handler
const runtime: ApiRuntime = {
  database: {} as Database,
  logger: silentLogger,
  discovery: { metrics: null },
  player: { readBoardPlaces: async () => new Map(), searchPlayers: async () => [] },
  replays: { files: null, art: null, operatorAccountIds: [], isOpen: false },
  apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
}

export function createPublicApiApp(options: { readArt?: ReadArt } = {}): Hono {
  const router = createOrpcRouter(apiModules, runtime, {})
  const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })
  const app = new Hono()

  app.route(
    '/',
    createOrpcRoutes({
      telemetry,
      internalSecret: undefined,
      router,
      publicSections: listPublicApiSections(apiModules),
      readArt: options.readArt,
    }),
  )

  return app
}
