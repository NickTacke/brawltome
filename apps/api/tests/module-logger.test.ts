import { describe, expect, test } from 'bun:test'
import { createMemorySink, createTelemetry } from '@brawltome/telemetry'
import { createModuleLogger } from '../src/module-logger'

function loggedRecords() {
  const sink = createMemorySink()
  const telemetry = createTelemetry({ service: 'api', sink, drainIntervalMs: 0 })

  return { sink, telemetry, logger: createModuleLogger(telemetry.logger) }
}

describe('module logger', () => {
  test('sends the error message along as a redacted failure attribute', async () => {
    const { sink, telemetry, logger } = loggedRecords()

    logger.error('replays.insights.failed', new Error('read match 7: token=abc123 refused'), { matchId: '7' })
    await telemetry.flush(1_000)

    expect(sink.records[0]?.attributes).toEqual({ matchId: '7', failure: 'read match 7: [REDACTED] refused' })
  })

  test('caps a long message', async () => {
    const { sink, telemetry, logger } = loggedRecords()

    logger.error('esports.sync.failed', new Error('x'.repeat(2_000)))
    await telemetry.flush(1_000)

    expect(String(sink.records[0]?.attributes?.failure).length).toBe(512)
  })

  test('adds no failure when there is no error', async () => {
    const { sink, telemetry, logger } = loggedRecords()

    logger.error('esports.sync.failed', undefined, { stage: 'events' })
    await telemetry.flush(1_000)

    expect(sink.records[0]?.attributes).toEqual({ stage: 'events' })
  })
})
