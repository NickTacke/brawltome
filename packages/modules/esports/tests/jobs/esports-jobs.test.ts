import { describe, expect, test } from 'bun:test'
import type { Database } from '@brawltome/foundation'
import type { Lease } from '@brawltome/queue'
import { createTelemetry } from '@brawltome/telemetry'
import { createEsportsJobs } from '../../jobs/esports-jobs'

function refreshLease(): Lease<unknown> {
  return {
    operationId: 'operation',
    effectOperationId: 'effect',
    effectCreatedAt: new Date(0).toISOString(),
    operationKey: 'esports-refresh:test',
    kind: 'esports-refresh',
    workClass: 'interactive',
    payload: { brawlhallaId: 42 },
    provenance: { source: 'test' },
    leaseOwner: 'worker',
    leaseToken: 1,
    attemptNumber: 1,
    maxAttempts: 3,
    scheduleWindowAt: null,
  }
}

describe('createEsportsJobs', () => {
  test('builds the refresh and sets backfill jobs', () => {
    const telemetry = createTelemetry({ service: 'worker', drainIntervalMs: 0 })
    const jobs = createEsportsJobs({ database: {} as Database, telemetry })

    expect(jobs.map((job) => job.kind)).toEqual(['esports-refresh', 'esports-sets-backfill'])
  })

  test('the refresh counts its brawltools calls as source calls', async () => {
    const telemetry = createTelemetry({ service: 'worker', drainIntervalMs: 0 })
    const [refreshJob] = createEsportsJobs({ database: {} as Database, telemetry })

    const realFetch = globalThis.fetch
    const admittedDomains: string[] = []

    // a 429 ends the run before it reaches the database
    globalThis.fetch = (async () => new Response('slow down', { status: 429 })) as unknown as typeof fetch

    const tools = {
      signal: new AbortController().signal,
      createSourceAdmitter: () => async (domain: string) => {
        admittedDomains.push(domain)
      },
    }

    try {
      await expect(refreshJob.run(refreshLease(), tools as never)).rejects.toThrow('rate limited')
    } finally {
      globalThis.fetch = realFetch
    }

    const sourceMetrics = telemetry.metrics.snapshot().find(({ name }) => name === 'source_calls_total')

    expect(admittedDomains).toEqual(['brawltools'])
    expect(sourceMetrics?.series.map((series) => series.labels)).toEqual([{ domain: 'brawltools', outcome: 'failed' }])
  })
})
