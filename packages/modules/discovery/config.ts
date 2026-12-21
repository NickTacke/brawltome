import { parseBoundedInteger } from '@brawltome/foundation'

type Env = Record<string, string | undefined>

export type DiscoveryConfig = {
  projectionBatchSize: number
  reconciliationIntervalMs: number
  reconciliationFailureBackoffMs: number
  reconciliationMaxFailureBackoffMs: number
}

export function readDiscoveryConfig(env: Env): DiscoveryConfig {
  // after a dead-lettered discovery reconciliation, wait 5 minutes (doubling per consecutive failure, capped at an
  // hour) before enqueueing another one instead of enqueueing again on every scheduler tick
  const reconciliationFailureBackoffMs = parseBoundedInteger(env.DISCOVERY_RECONCILIATION_FAILURE_BACKOFF_MS, {
    name: 'DISCOVERY_RECONCILIATION_FAILURE_BACKOFF_MS',
    fallback: 5 * 60 * 1000,
    minimum: 60_000,
    maximum: 24 * 60 * 60 * 1000,
  })

  return {
    projectionBatchSize: parseBoundedInteger(env.DISCOVERY_PROJECTION_BATCH_SIZE, {
      name: 'DISCOVERY_PROJECTION_BATCH_SIZE',
      fallback: 500,
      minimum: 1,
      maximum: 1_000,
    }),
    reconciliationIntervalMs: parseBoundedInteger(env.DISCOVERY_RECONCILIATION_INTERVAL_MS, {
      name: 'DISCOVERY_RECONCILIATION_INTERVAL_MS',
      fallback: 60 * 60 * 1000,
      minimum: 60_000,
      maximum: 24 * 60 * 60 * 1000,
    }),
    reconciliationFailureBackoffMs,
    reconciliationMaxFailureBackoffMs: parseBoundedInteger(env.DISCOVERY_RECONCILIATION_MAX_FAILURE_BACKOFF_MS, {
      name: 'DISCOVERY_RECONCILIATION_MAX_FAILURE_BACKOFF_MS',
      fallback: Math.max(60 * 60 * 1000, reconciliationFailureBackoffMs),
      minimum: reconciliationFailureBackoffMs,
      maximum: 24 * 60 * 60 * 1000,
    }),
  }
}
