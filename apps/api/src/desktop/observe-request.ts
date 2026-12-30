import type { Telemetry } from '@brawltome/telemetry'
import type { MiddlewareHandler } from 'hono'
import type { DesktopEnvironment } from './require-desktop-version'

export type DesktopTelemetry = Pick<Telemetry, 'metrics' | 'logger'>

type DesktopEndpoint =
  | 'lobby'
  | 'valhallans'
  | 'link'
  | 'link_token'
  | 'session'
  | 'sign_out'
  | 'replay'
  | 'replay_status'
type RequestOutcome =
  | 'ok'
  | 'update_required'
  | 'rate_limited'
  | 'invalid'
  | 'signed_out'
  | 'not_allowed'
  | 'not_found'
  | 'failed'

const outcomesByStatus = new Map<number, RequestOutcome>([
  [200, 'ok'],
  [204, 'ok'],
  [400, 'invalid'],
  [401, 'signed_out'],
  [403, 'not_allowed'],
  [404, 'not_found'],
  [426, 'update_required'],
  [429, 'rate_limited'],
])

export function observeRequest(
  telemetry: DesktopTelemetry,
  endpoint: DesktopEndpoint,
): MiddlewareHandler<DesktopEnvironment> {
  return async (context, next) => {
    const startedMs = performance.now()
    // stays 500 when a later handler throws instead of answering
    let status = 500

    try {
      await next()
      status = context.res.status
    } finally {
      const outcome = outcomesByStatus.get(status) ?? 'failed'

      telemetry.metrics.add('desktop_requests_total', 1, { endpoint, outcome })
      telemetry.metrics.observe('desktop_request_duration_ms', performance.now() - startedMs, { endpoint })
    }
  }
}
