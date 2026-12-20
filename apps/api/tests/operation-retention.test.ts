import { describe, expect, test } from 'bun:test'
import type { SucceededRetention } from '@brawltome/queue'
import { createOperationRetentionPlanner, readOperationRetentionRowsPerMinute } from '../src/worker/operation-retention'

type Batch = { retention: readonly SucceededRetention[]; limit: number }

function createFakes(retention: readonly SucceededRetention[]) {
  const batches: Batch[] = []
  const counted: Array<{ value: number; labels: Record<string, string> }> = []
  let nowMs = 0

  const planner = createOperationRetentionPlanner({
    retention,
    rowsPerMinute: 500,
    prune: async (batchRetention, limit) => {
      batches.push({ retention: batchRetention, limit })

      return new Map([
        ['player-discovery-projection', 300],
        ['esports-refresh', 200],
      ])
    },
    metrics: {
      add: (_name, value, labels = {}) => counted.push({ value, labels: { ...labels } }),
    },
    now: () => nowMs,
  })

  return { planner, batches, counted, advance: (ms: number) => (nowMs += ms) }
}

const retention = [
  { kind: 'player-discovery-projection', keepDays: 7 },
  { kind: 'esports-refresh', keepDays: 7 },
]

describe('operation retention planner', () => {
  test('deletes one batch of the configured size and counts it per kind', async () => {
    const { planner, batches, counted } = createFakes(retention)

    expect(await planner.tick()).toBe(500)
    expect(batches).toEqual([{ retention, limit: 500 }])

    expect(counted).toEqual([
      { value: 300, labels: { kind: 'player-discovery-projection' } },
      { value: 200, labels: { kind: 'esports-refresh' } },
    ])
  })

  test('runs at most one batch a minute', async () => {
    const { planner, batches, advance } = createFakes(retention)

    await planner.tick()
    advance(59_999)

    expect(await planner.tick()).toBe(0)

    advance(1)
    await planner.tick()

    expect(batches).toHaveLength(2)
  })

  test('does nothing while every job keeps its operations forever', async () => {
    const { planner, batches } = createFakes([])

    expect(await planner.tick()).toBe(0)
    expect(batches).toEqual([])
  })
})

describe('readOperationRetentionRowsPerMinute', () => {
  test('defaults to 2,000 rows', () => {
    expect(readOperationRetentionRowsPerMinute(undefined)).toBe(2_000)
  })

  test('refuses a value outside 1 to 20,000', () => {
    expect(() => readOperationRetentionRowsPerMinute('0')).toThrow('OPERATION_RETENTION_ROWS_PER_MINUTE')
    expect(() => readOperationRetentionRowsPerMinute('20001')).toThrow('OPERATION_RETENTION_ROWS_PER_MINUTE')
  })
})
