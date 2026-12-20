import type { Telemetry, TelemetryAttributes } from '@brawltome/telemetry'

// the logger keeps only an error's kind, so the message, which says what failed for which page, goes along as a
// `failure` attribute; attributes pass the logger's redaction and length cap
export function logFailureTo(
  logger: Pick<Telemetry['logger'], 'error'>,
  event: string,
  error: unknown,
  attributes?: TelemetryAttributes,
): void {
  const failure = error instanceof Error ? error.message : 'unknown failure'

  logger.error(event, error, { ...attributes, failure })
}
