import { describe, expect, test } from 'bun:test'
import { proofEffectState } from '@brawltome/accounts'
import type { DiscoveryJobDependencies } from '@brawltome/discovery'
import type { JobDefinition, Lease } from '@brawltome/queue'
import { workClasses } from '@brawltome/queue'
import { createTelemetry } from '@brawltome/telemetry'
import type {
  WorkerAccountsDependencies,
  WorkerClanDependencies,
  WorkerPlayerDependencies,
  WorkerStatisticsDependencies,
} from '../src/worker/job-list'
import { createStatisticsJobs, createWorkerJobs } from '../src/worker/job-list'
import {
  idleClanWeeklySnapshotDependencies,
  idleEsportsDependencies,
  idleLeaderboardDependencies,
  idleStatisticsDependencies,
} from './fixtures/queue'

const idleClanDependencies: WorkerClanDependencies = {
  clans: {} as WorkerClanDependencies['clans'],
  createBrawlhallaClient: () => ({}) as ReturnType<WorkerClanDependencies['createBrawlhallaClient']>,
  weeklySnapshot: idleClanWeeklySnapshotDependencies,
}

const evidenceResolver = { resolve: async () => null }

const idleAccountsDependencies: WorkerAccountsDependencies = {
  accounts: { resolvePrimaryPlayerVerification: async () => ({}) as never },
  createEvidenceResolver: () => evidenceResolver,
  primaryMonitoring: { readSnapshot: async () => ({ observedAt: new Date(0), targets: [] }) },
}

const idlePlayerDependencies: WorkerPlayerDependencies = {
  rankedPlayers: {} as WorkerPlayerDependencies['rankedPlayers'],
  careerPlayers: {} as WorkerPlayerDependencies['careerPlayers'],
  createBrawlhallaClient: () => ({}) as ReturnType<WorkerPlayerDependencies['createBrawlhallaClient']>,
  resolveLegendReference: () => null,
  verifyName: async () => undefined,
}

function buildWorkerJobs(
  clan: WorkerClanDependencies = idleClanDependencies,
  accounts: WorkerAccountsDependencies = idleAccountsDependencies,
  player: WorkerPlayerDependencies = idlePlayerDependencies,
  telemetry = createTelemetry({ service: 'worker', drainIntervalMs: 0 }),
) {
  const jobs = createWorkerJobs({
    ranking: { expireGenerations: async () => ({ outcome: 'lease-lost' }) },
    leaderboards: idleLeaderboardDependencies,
    isRankingRetentionEnabled: true,
    telemetry,
    discovery: {
      work: {} as DiscoveryJobDependencies['work'],
      checks: {} as DiscoveryJobDependencies['checks'],
      playerSource: {} as DiscoveryJobDependencies['playerSource'],
      clanSource: {} as DiscoveryJobDependencies['clanSource'],
      leaseActive: async () => true,
    },
    clan,
    accounts,
    player,
    statistics: idleStatisticsDependencies,
    esports: idleEsportsDependencies,
  })

  return { jobs }
}

function jobOfKind(jobs: Array<JobDefinition<unknown>>, kind: string): JobDefinition<unknown> {
  const job = jobs.find((candidate) => candidate.kind === kind)

  if (!job) {
    throw new Error(`job list has no job for ${kind}`)
  }

  return job
}

function leaseWithPayload(kind: string, payload: unknown): Lease<unknown> {
  return {
    operationId: 'operation',
    effectOperationId: 'effect',
    effectCreatedAt: new Date(0).toISOString(),
    operationKey: `${kind}:test`,
    kind,
    workClass: 'projection',
    payload,
    provenance: { source: 'test' },
    leaseOwner: 'worker',
    leaseToken: 1,
    attemptNumber: 1,
    maxAttempts: 3,
    scheduleWindowAt: null,
  }
}

function proofLease(operationKey: string): Lease<unknown> {
  return { ...leaseWithPayload('proof', { value: 'attempt' }), operationKey, workClass: 'interactive' }
}

function createProofQueueSpy() {
  const steps: string[] = []

  const queue = {
    commitProofEffect: async () => {
      steps.push('commit effect')

      return 'applied'
    },
    complete: async () => {
      steps.push('complete')

      return 'transitioned'
    },
  }

  return { queue, steps }
}

describe('worker job list', () => {
  test('a job exists for every kind the queue has ever held', () => {
    // a kind that drops off this list would have its live rows dead-lettered at the next claim
    const kindsInProduction = [
      'proof',
      'primary-player-verification',
      'interactive-player-refresh',
      'clan-refresh',
      'clan-weekly-snapshot',
      'ranked-player-pulse',
      'player-name-verification',
      'leaderboard-1v1',
      'leaderboard-2v2',
      'leaderboard-solo-2v2',
      'leaderboard-3v3',
      'leaderboard-deep-crawl',
      'ranking-retention',
      'player-discovery-projection',
      'clan-discovery-projection',
      'discovery-reconciliation',
      'statistics-ranked-collection',
      'statistics-lifetime-collection',
      'statistics-publication',
      'statistics-legend-meta-publication',
      'esports-refresh',
      'esports-sets-backfill',
    ]

    const jobKinds = buildWorkerJobs().jobs.map((job) => job.kind)

    expect(jobKinds.toSorted()).toEqual(kindsInProduction.toSorted())
  })

  test('clan refresh builds its Brawlhalla client around the admission of the running section', async () => {
    const admittedDomains: string[] = []

    const { jobs } = buildWorkerJobs({
      clans: {
        prepareRefreshEffect: async () => 'execute',
        recordProfileCheck: async () => true,
      } as unknown as WorkerClanDependencies['clans'],
      createBrawlhallaClient: (beforeRequest) => ({
        getGuildStatsV1: async () => {
          await beforeRequest?.({ domain: 'brawlhalla-v1', path: '/guild' })

          return null
        },
        getGuildMembersV1: async () => null,
      }),
      weeklySnapshot: idleClanWeeklySnapshotDependencies,
    })

    const tools = {
      queue: {
        renewWithAuthority: async () => ({ outcome: 'renewed', leaseExpiresAt: new Date(Date.now() + 60_000) }),
        beginInteractiveSection: async () => 'execute',
      },
      leaseMs: 1_000,
      signal: new AbortController().signal,
      createSourceAdmitter: () => async (domain: string) => {
        admittedDomains.push(domain)
      },
      watchLease: () => () => {},
    }

    const lease = leaseWithPayload('clan-refresh', { clanId: 77, staleSections: ['profile'] })

    await expect(jobOfKind(jobs, 'clan-refresh').run(lease, tools as never)).rejects.toThrow(
      'ambiguous guild stats 404',
    )

    expect(admittedDomains).toEqual(['brawlhalla-v1'])
  })

  test('player refresh builds its Brawlhalla client around the running section and checks the assignment', async () => {
    const assignmentId = crypto.randomUUID()
    const admittedDomains: string[] = []
    const rankedCallers: string[] = []
    const checkedSnapshots: string[] = []

    const accounts: WorkerAccountsDependencies = {
      ...idleAccountsDependencies,
      primaryMonitoring: {
        readSnapshot: async () => {
          checkedSnapshots.push('read')

          return {
            observedAt: new Date(0),
            targets: [{ assignmentId, brawlhallaId: 42, verifiedAt: new Date(0) }],
          }
        },
      },
    }

    const player: WorkerPlayerDependencies = {
      ...idlePlayerDependencies,
      rankedPlayers: {
        recordChecked: async () => 'no-op',
      } as unknown as WorkerPlayerDependencies['rankedPlayers'],
      createBrawlhallaClient: (beforeRequest) =>
        ({
          getPlayerRanked: async (_id: number, options: { caller: string }) => {
            await beforeRequest?.({ domain: 'brawlhalla-v0', path: '/player/42/ranked' })
            rankedCallers.push(options.caller)

            return null
          },
        }) as unknown as ReturnType<WorkerPlayerDependencies['createBrawlhallaClient']>,
    }

    const { jobs } = buildWorkerJobs(idleClanDependencies, accounts, player)

    const tools = {
      queue: { renew: async () => 'renewed', beginInteractiveSection: async () => 'execute' },
      leaseMs: 1_000,
      signal: new AbortController().signal,
      createSourceAdmitter: () => async (domain: string) => {
        admittedDomains.push(domain)
      },
      watchLease: () => () => {},
    }

    const lease = {
      ...leaseWithPayload('interactive-player-refresh', {
        assignmentId,
        brawlhallaId: 42,
        staleSections: ['ranked'],
      }),
      workClass: 'primary-monitoring' as const,
    }

    await expect(jobOfKind(jobs, 'interactive-player-refresh').run(lease, tools as never)).rejects.toThrow(
      'V0 ranked snapshot unavailable for player 42',
    )

    expect(admittedDomains).toEqual(['brawlhalla-v0'])
    expect(rankedCallers).toEqual(['background'])
    expect(checkedSnapshots.length).toBeGreaterThanOrEqual(2)
  })

  test('the ranked pulse reaches the V1 endpoints through the admitted client', async () => {
    const calls: string[] = []

    const player: WorkerPlayerDependencies = {
      ...idlePlayerDependencies,
      rankedPlayers: {
        recordPulseChecked: async () => 'no-op',
      } as unknown as WorkerPlayerDependencies['rankedPlayers'],
      createBrawlhallaClient: (beforeRequest) =>
        ({
          getPlayerStatsV1Payload: async (_id: number, mode: string) => {
            await beforeRequest?.({ domain: 'brawlhalla-v1', path: '/player/42' })
            calls.push(mode)

            return null
          },
          getPlayerTeamsV1Payload: async () => {
            calls.push('teams')

            return null
          },
        }) as unknown as ReturnType<WorkerPlayerDependencies['createBrawlhallaClient']>,
    }

    const { jobs } = buildWorkerJobs(idleClanDependencies, idleAccountsDependencies, player)
    const admittedSections: string[] = []

    const tools = {
      queue: { complete: async () => 'transitioned' },
      leaseMs: 1_000,
      signal: new AbortController().signal,
      createSourceAdmitter: (section: string) => async () => {
        admittedSections.push(section)
      },
      watchLease: () => () => {},
    }

    const lease = leaseWithPayload('ranked-player-pulse', { brawlhallaId: 42 })

    expect(await jobOfKind(jobs, 'ranked-player-pulse').run(lease, tools as never)).toBe('succeeded')
    expect(calls).toEqual(['ranked_1v1', 'teams'])
    expect(admittedSections).toEqual(['ranked-pulse'])
  })

  test('the esports refresh counts its brawltools calls as source calls', async () => {
    const telemetry = createTelemetry({ service: 'worker', drainIntervalMs: 0 })

    const { jobs } = buildWorkerJobs(idleClanDependencies, idleAccountsDependencies, idlePlayerDependencies, telemetry)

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

    const lease = leaseWithPayload('esports-refresh', { brawlhallaId: 42 })

    try {
      await expect(jobOfKind(jobs, 'esports-refresh').run(lease, tools as never)).rejects.toThrow('rate limited')
    } finally {
      globalThis.fetch = realFetch
    }

    const sourceMetrics = telemetry.metrics.snapshot().find(({ name }) => name === 'source_calls_total')

    expect(admittedDomains).toEqual(['brawltools'])
    expect(sourceMetrics?.series.map((series) => series.labels)).toEqual([{ domain: 'brawltools', outcome: 'failed' }])
  })

  test('a plain proof commits its effect without verifying a primary player', async () => {
    const verifiedAttempts: string[] = []

    const { jobs } = buildWorkerJobs(idleClanDependencies, {
      ...idleAccountsDependencies,
      accounts: {
        resolvePrimaryPlayerVerification: async (attemptId) => {
          verifiedAttempts.push(attemptId)

          return {} as never
        },
      },
    })

    const { queue, steps } = createProofQueueSpy()

    expect(await jobOfKind(jobs, 'proof').run(proofLease('proof:plain'), { queue } as never)).toBe('succeeded')
    expect(verifiedAttempts).toEqual([])
    expect(steps).toEqual(['commit effect', 'complete'])
  })

  test('a proof with a primary-player key verifies the attempt before committing its effect', async () => {
    const { queue, steps } = createProofQueueSpy()
    const resolvedWith: unknown[] = []

    const { jobs } = buildWorkerJobs(idleClanDependencies, {
      ...idleAccountsDependencies,
      accounts: {
        resolvePrimaryPlayerVerification: async (attemptId, resolver) => {
          steps.push(`verify ${attemptId}`)
          resolvedWith.push(resolver)

          return {} as never
        },
      },
    })

    const outcome = await jobOfKind(jobs, 'proof').run(proofLease('primary-player:attempt'), { queue } as never)

    expect(outcome).toBe('succeeded')
    expect(steps).toEqual(['verify attempt', 'commit effect', 'complete'])
    expect(resolvedWith).toEqual([evidenceResolver])
  })

  test('both kinds run the Steam verification', async () => {
    const leasesWithResolvers: Array<[string, unknown]> = []

    const accounts: WorkerAccountsDependencies = {
      accounts: {
        resolvePrimaryPlayerVerification: async (attemptId, resolver) => {
          leasesWithResolvers.push([attemptId, resolver])

          return {} as never
        },
      },
      createEvidenceResolver: () => evidenceResolver,
      primaryMonitoring: { readSnapshot: async () => ({ observedAt: new Date(0), targets: [] }) },
    }

    const { jobs } = buildWorkerJobs(idleClanDependencies, accounts)

    const proofKey = proofLease('primary-player:attempt')
    const verificationLease = { ...proofKey, kind: 'primary-player-verification' }

    const proofQueue = createProofQueueSpy()
    const verificationQueue = createProofQueueSpy()

    await jobOfKind(jobs, 'proof').run(proofKey, { queue: proofQueue.queue } as never)

    await jobOfKind(jobs, 'primary-player-verification').run(verificationLease, {
      queue: verificationQueue.queue,
    } as never)

    expect(leasesWithResolvers).toEqual([
      ['attempt', evidenceResolver],
      ['attempt', evidenceResolver],
    ])

    expect(proofQueue.steps).toEqual(['commit effect', 'complete'])
    expect(verificationQueue.steps).toEqual(['commit effect', 'complete'])
  })

  test('the proof job reads the proof effect table on an expired lease', async () => {
    const { jobs } = buildWorkerJobs()
    const proof = jobOfKind(jobs, 'proof')

    expect(proof.workClasses).toEqual(workClasses)
    expect(proof.failureCode).toBe('proof_execution_failed')
    expect(proof.effectState).toBe(proofEffectState)
    expect(jobOfKind(jobs, 'primary-player-verification').effectState).toBe(proofEffectState)
  })

  test('statistics jobs reach the worker source admission and evidence collector', async () => {
    const collected: string[] = []
    const reservationKeys: string[] = []

    const statistics = {
      preflightCollection: async () => 'missing',
      preflightCollectionAttempt: async () => 'allowed',
      recordCollectionAttempt: async () => 'recorded',
      commitObservation: async () => 'applied',
    } as unknown as WorkerStatisticsDependencies['statistics']

    const jobs = createStatisticsJobs({
      statistics,
      sourceAdmission: {
        admitSource: async (input) => {
          reservationKeys.push(input.reservationKey)

          return { outcome: 'admitted' }
        },
      },
      collectEvidence: async (lease) => {
        collected.push(lease.kind)

        return {} as never
      },
      collectionPace: { waitMsForTurn: () => 0 },
    })

    expect(jobs.map((job) => job.kind)).toEqual([
      'statistics-ranked-collection',
      'statistics-lifetime-collection',
      'statistics-publication',
      'statistics-legend-meta-publication',
    ])

    expect(jobs.every((job) => job.workClasses.length === 1 && job.workClasses[0] === 'global-statistics')).toBe(true)

    const lease = leaseWithPayload('statistics-ranked-collection', { cohortId: 'cohort', brawlhallaId: 42 })

    const tools = {
      queue: { renew: async () => 'renewed', complete: async () => 'transitioned' },
      leaseMs: 1_000,
      retryDelayMs: 10,
      signal: new AbortController().signal,
      createSourceAdmitter: () => async () => {},
      watchLease: () => () => {},
    }

    expect(await jobOfKind(jobs, 'statistics-ranked-collection').run(lease, tools as never)).toBe('succeeded')
    expect(collected).toEqual(['statistics-ranked-collection'])
    expect(reservationKeys).toEqual([`${lease.operationId}:${lease.attemptNumber}:statistics-ranked-collection`])
  })
})
