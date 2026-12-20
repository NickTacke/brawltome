import { describe, expect, test } from 'bun:test'
import { createMemorySink, createTelemetry } from '@brawltome/telemetry'
import { logFailureTo } from '../../src/lib/log-failure'

describe('logFailureTo', () => {
  test('sends the error message along as a redacted failure attribute', async () => {
    const sink = createMemorySink()
    const telemetry = createTelemetry({ service: 'web', sink, drainIntervalMs: 0 })

    logFailureTo(telemetry.logger, 'web.queue.load_failed', new Error('recent activity: bearer abc123 refused'), {
      mode: '1v1',
    })

    await telemetry.flush(1_000)

    expect(sink.records[0]?.attributes).toEqual({ mode: '1v1', failure: 'recent activity: [REDACTED] refused' })
  })
})
