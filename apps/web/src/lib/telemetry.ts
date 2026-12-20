import 'server-only'
import type { TelemetryAttributes } from '@brawltome/telemetry'
import { logFailureTo } from './log-failure'
import { webTelemetry } from './web-telemetry-registry'

export { webTelemetry } from './web-telemetry-registry'

export function logFailure(event: string, error: unknown, attributes?: TelemetryAttributes): void {
  logFailureTo(webTelemetry.logger, event, error, attributes)
}
