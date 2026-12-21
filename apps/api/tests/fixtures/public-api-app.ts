import type { Database } from '@brawltome/foundation'
import { listPublicApiSections } from '@brawltome/foundation'
import { silentLogger } from '@brawltome/foundation/testing'
import type { ReplayApiRuntime } from '@brawltome/replay-api'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { apiModules } from '../../src/modules'
import { createOrpcRoutes } from '../../src/orpc/mount'
import { createOrpcRouter } from '../../src/orpc/router'

// building the procedures only hands the database to them; the reference and the docs call no handler
const runtime: ReplayApiRuntime = {
  database: {} as Database,
  logger: silentLogger,
  replayApi: { admitApiClient: async () => ({ outcome: 'admitted' }) },
}

export function createPublicApiApp(): Hono {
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
    }),
  )

  return app
}
