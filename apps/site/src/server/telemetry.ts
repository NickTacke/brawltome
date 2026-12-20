import '@tanstack/react-start/server-only'
import type { Telemetry, TelemetryAttributes, TelemetrySink } from '@brawltome/telemetry'
import { createFanoutSink, createJsonConsoleSink, createOtlpHttpSink, createTelemetry } from '@brawltome/telemetry'

// json lines on stdout, and to the collector as well where one is configured, as the other services log
function createSiteSink(): TelemetrySink {
  const consoleSink = createJsonConsoleSink()
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()

  if (!endpoint) {
    return consoleSink
  }

  const authorization = process.env.OTEL_EXPORTER_OTLP_AUTHORIZATION?.trim()
  const headers = authorization ? { authorization } : undefined

  try {
    return createFanoutSink([consoleSink, createOtlpHttpSink({ endpoint, headers })])
  } catch {
    return consoleSink
  }
}

// the dev server loads this module again on every change; one telemetry keeps one drain timer. infra/app/site-server.ts
// reads it from here to flush it on shutdown
const globalTelemetry = globalThis as typeof globalThis & { __brawltomeSiteTelemetry?: Telemetry }

export const siteTelemetry =
  globalTelemetry.__brawltomeSiteTelemetry ??
  createTelemetry({ service: 'site', sink: createSiteSink(), capacity: 500, drainIntervalMs: 1_000 })

globalTelemetry.__brawltomeSiteTelemetry = siteTelemetry

// the logger keeps only an error's kind, so the message, which says what failed for which page, goes along with it
export function logFailure(event: string, error: unknown, attributes?: TelemetryAttributes): void {
  const failure = error instanceof Error ? error.message : 'unknown failure'

  siteTelemetry.logger.error(event, error, { ...attributes, failure })
}
