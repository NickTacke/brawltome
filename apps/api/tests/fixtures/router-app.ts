import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { createOrpcRoutes } from '../../src/orpc/mount'

type RoutesOptions = Parameters<typeof createOrpcRoutes>[0]
type RouterAppOptions = Omit<RoutesOptions, 'telemetry'> & Partial<Pick<RoutesOptions, 'telemetry'>>

// an app that serves only the given router; pass telemetry to read what the calls recorded
export function createRouterApp(options: RouterAppOptions): Hono {
  const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })

  return new Hono().route('/', createOrpcRoutes({ telemetry, ...options }))
}
