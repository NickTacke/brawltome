import { describe, expect, test } from 'bun:test'
import { readDiscoveryConfig } from '../config'

describe('readDiscoveryConfig', () => {
  test('uses the production defaults', () => {
    expect(readDiscoveryConfig({})).toEqual({
      projectionBatchSize: 500,
      reconciliationIntervalMs: 60 * 60 * 1000,
      reconciliationFailureBackoffMs: 5 * 60 * 1000,
      reconciliationMaxFailureBackoffMs: 60 * 60 * 1000,
    })
  })

  test('bounds the projection batch and reconciliation interval', () => {
    expect(() => readDiscoveryConfig({ DISCOVERY_PROJECTION_BATCH_SIZE: '1001' })).toThrow(
      'DISCOVERY_PROJECTION_BATCH_SIZE',
    )

    expect(() => readDiscoveryConfig({ DISCOVERY_RECONCILIATION_INTERVAL_MS: '59999' })).toThrow(
      'DISCOVERY_RECONCILIATION_INTERVAL_MS',
    )
  })

  test('keeps the failure backoff ceiling at or above its base', () => {
    expect(() => readDiscoveryConfig({ DISCOVERY_RECONCILIATION_FAILURE_BACKOFF_MS: '59999' })).toThrow(
      'DISCOVERY_RECONCILIATION_FAILURE_BACKOFF_MS',
    )

    expect(() =>
      readDiscoveryConfig({
        DISCOVERY_RECONCILIATION_FAILURE_BACKOFF_MS: '600000',
        DISCOVERY_RECONCILIATION_MAX_FAILURE_BACKOFF_MS: '599999',
      }),
    ).toThrow('DISCOVERY_RECONCILIATION_MAX_FAILURE_BACKOFF_MS')

    // a base above the hour raises the default ceiling with it
    expect(
      readDiscoveryConfig({ DISCOVERY_RECONCILIATION_FAILURE_BACKOFF_MS: String(2 * 60 * 60 * 1000) })
        .reconciliationMaxFailureBackoffMs,
    ).toBe(2 * 60 * 60 * 1000)
  })
})
