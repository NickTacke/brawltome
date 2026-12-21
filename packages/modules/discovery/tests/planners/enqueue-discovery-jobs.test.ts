import { describe, expect, test } from 'bun:test'
import type { AcceptOperationInput, AcceptOperationResult } from '@brawltome/queue'
import type { DiscoveryEnqueueDependencies } from '../../planners/enqueue-discovery-jobs'
import { enqueueDiscoveryJobs } from '../../planners/enqueue-discovery-jobs'

type Call = [string, ...unknown[]]

type FakeOptions = {
  playerLag?: number
  clanLag?: number
  reconciliationDue?: boolean
  backoffAllows?: boolean
  acceptOutcome?: AcceptOperationResult['outcome']
}

function createFakes(options: FakeOptions = {}) {
  const calls: Call[] = []
  const accepted: Array<AcceptOperationInput<unknown>> = []
  const dueChecks: Array<{ owner: string; intervalMs: number }> = []

  const dependencies: DiscoveryEnqueueDependencies = {
    config: { projectionBatchSize: 25, reconciliationIntervalMs: 60_000 },
    operations: {
      accept: async (input) => {
        calls.push(['accept', input.job.kind, input.dedupeKey, input.payload, input.provenance])
        accepted.push(input)

        return { outcome: options.acceptOutcome ?? 'accepted', operationId: `operation-${accepted.length}` }
      },
    },
    sources: {
      player: { lag: async () => options.playerLag ?? 0 },
      clan: { lag: async () => options.clanLag ?? 0 },
    },
    checks: {
      reconciliationDue: async (owner, intervalMs) => {
        calls.push(['reconciliation-due', owner])
        dueChecks.push({ owner, intervalMs })

        return options.reconciliationDue ?? false
      },
    },
    reconciliationBackoff: {
      shouldEnqueue: async () => options.backoffAllows ?? true,
      recordEnqueued: (owner, operationId) => calls.push(['record-enqueued', owner, operationId]),
    },
  }

  return { dependencies, calls, accepted, dueChecks }
}

function callNames(calls: Call[]): string[] {
  return calls.map(([name]) => name)
}

function keyWithUuid(prefix: string) {
  return expect.stringMatching(new RegExp(`^${prefix}:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`))
}

describe('enqueue discovery jobs', () => {
  test('enqueues a projection only when lag is above zero', async () => {
    const idle = createFakes({ playerLag: 0, clanLag: 0 })

    expect(await enqueueDiscoveryJobs(idle.dependencies)).toBe(0)
    expect(callNames(idle.calls)).not.toContain('accept')

    const lagging = createFakes({ playerLag: 3, clanLag: 0 })

    expect(await enqueueDiscoveryJobs(lagging.dependencies)).toBe(1)

    expect(lagging.calls.filter(([name]) => name === 'accept')).toEqual([
      [
        'accept',
        'player-discovery-projection',
        'discovery:player:pending',
        { batchSize: 25 },
        { source: 'projection-delivery', requestedBy: 'issue-200' },
      ],
    ])
  })

  test('enqueues a projection for each owner that lags, player first', async () => {
    const fakes = createFakes({ playerLag: 1, clanLag: 2 })

    expect(await enqueueDiscoveryJobs(fakes.dependencies)).toBe(2)

    expect(fakes.calls.filter(([name]) => name === 'accept').map(([, kind]) => kind)).toEqual([
      'player-discovery-projection',
      'clan-discovery-projection',
    ])
  })

  test('enqueues a reconciliation when due and the backoff allows it', async () => {
    const fakes = createFakes({ reconciliationDue: true })

    expect(await enqueueDiscoveryJobs(fakes.dependencies)).toBe(2)

    expect(fakes.calls).toEqual([
      ['reconciliation-due', 'player'],
      ['accept', 'discovery-reconciliation', 'discovery:player:reconciliation', { owner: 'player' }, expect.anything()],
      ['record-enqueued', 'player', 'operation-1'],
      ['reconciliation-due', 'clan'],
      ['accept', 'discovery-reconciliation', 'discovery:clan:reconciliation', { owner: 'clan' }, expect.anything()],
      ['record-enqueued', 'clan', 'operation-2'],
    ])
  })

  test('holds off the reconciliation while the backoff says to wait', async () => {
    const fakes = createFakes({ reconciliationDue: true, backoffAllows: false })

    expect(await enqueueDiscoveryJobs(fakes.dependencies)).toBe(0)
    expect(callNames(fakes.calls)).not.toContain('accept')
  })

  test('accepts exactly these operations, projection before reconciliation for each owner', async () => {
    const { dependencies, accepted } = createFakes({ playerLag: 1, clanLag: 1, reconciliationDue: true })

    expect(await enqueueDiscoveryJobs(dependencies)).toBe(4)

    expect(accepted.map(({ job, ...operation }) => ({ kind: job.kind, ...operation }))).toEqual([
      {
        kind: 'player-discovery-projection',
        dedupeKey: 'discovery:player:pending',
        operationKey: keyWithUuid('discovery:player'),
        workClass: 'projection',
        payload: { batchSize: 25 },
        provenance: { source: 'projection-delivery', requestedBy: 'issue-200' },
      },
      {
        kind: 'discovery-reconciliation',
        dedupeKey: 'discovery:player:reconciliation',
        operationKey: keyWithUuid('discovery:player:reconciliation'),
        workClass: 'projection',
        payload: { owner: 'player' },
        provenance: { source: 'owner-fact-reconciliation', requestedBy: 'issue-200' },
      },
      {
        kind: 'clan-discovery-projection',
        dedupeKey: 'discovery:clan:pending',
        operationKey: keyWithUuid('discovery:clan'),
        workClass: 'projection',
        payload: { batchSize: 25 },
        provenance: { source: 'projection-delivery', requestedBy: 'issue-200' },
      },
      {
        kind: 'discovery-reconciliation',
        dedupeKey: 'discovery:clan:reconciliation',
        operationKey: keyWithUuid('discovery:clan:reconciliation'),
        workClass: 'projection',
        payload: { owner: 'clan' },
        provenance: { source: 'owner-fact-reconciliation', requestedBy: 'issue-200' },
      },
    ])
  })

  test('enqueues nothing without lag and with no reconciliation due', async () => {
    const { dependencies, accepted, dueChecks } = createFakes()

    expect(await enqueueDiscoveryJobs(dependencies)).toBe(0)
    expect(accepted).toEqual([])

    expect(dueChecks).toEqual([
      { owner: 'player', intervalMs: 60_000 },
      { owner: 'clan', intervalMs: 60_000 },
    ])
  })

  test('counts no operation that was already active, but still records the reconciliation', async () => {
    const fakes = createFakes({ playerLag: 1, reconciliationDue: true, acceptOutcome: 'already-active' })

    expect(await enqueueDiscoveryJobs(fakes.dependencies)).toBe(0)

    expect(fakes.calls.filter(([name]) => name === 'record-enqueued')).toEqual([
      ['record-enqueued', 'player', 'operation-2'],
      ['record-enqueued', 'clan', 'operation-3'],
    ])
  })
})
