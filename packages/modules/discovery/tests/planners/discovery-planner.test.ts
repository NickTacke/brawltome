import { expect, test } from 'bun:test'
import { createDiscoveryPlanner } from '../../planners/discovery-planner'

const minuteMs = 60_000

test('holds off an owner after its reconciliation is dead-lettered, twice as long the second time', async () => {
  const clock = { now: 0 }
  const statuses = new Map<string, string>()
  const enqueued: string[] = []

  const planner = createDiscoveryPlanner({
    config: {
      projectionBatchSize: 25,
      reconciliationIntervalMs: 60 * minuteMs,
      reconciliationFailureBackoffMs: 5 * minuteMs,
      reconciliationMaxFailureBackoffMs: 60 * minuteMs,
    },
    operations: {
      accept: async ({ dedupeKey }) => {
        enqueued.push(dedupeKey)

        return { outcome: 'accepted', operationId: `operation-${enqueued.length}` }
      },
      operationStatus: async (operationId) => statuses.get(operationId) ?? null,
    },
    sources: { player: { lag: async () => 0 }, clan: { lag: async () => 0 } },
    checks: { reconciliationDue: async (owner) => owner === 'player' },
    now: () => clock.now,
  })

  expect(await planner.tick()).toBe(1)

  statuses.set('operation-1', 'dead_letter')
  expect(await planner.tick()).toBe(0)

  clock.now = 5 * minuteMs - 1
  expect(await planner.tick()).toBe(0)

  clock.now = 5 * minuteMs
  expect(await planner.tick()).toBe(1)

  statuses.set('operation-2', 'dead_letter')
  expect(await planner.tick()).toBe(0)

  clock.now = 15 * minuteMs - 1
  expect(await planner.tick()).toBe(0)

  clock.now = 15 * minuteMs
  expect(await planner.tick()).toBe(1)

  expect(enqueued).toEqual([
    'discovery:player:reconciliation',
    'discovery:player:reconciliation',
    'discovery:player:reconciliation',
  ])
})
