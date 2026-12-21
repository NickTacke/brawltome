import { describe, expect, test } from 'bun:test'
import type { DiscoveryJobDependencies } from '@brawltome/discovery'
import type { JobDefinition, Lease } from '@brawltome/queue'
import { checkAdmissionReservingContracts, checkJobKinds, jobContracts, operationKinds } from '../src/job-contracts'
import type {
  WorkerAccountsDependencies,
  WorkerClanDependencies,
  WorkerPlayerDependencies,
} from '../src/worker/job-list'
import { createWorkerJobs } from '../src/worker/job-list'
import {
  idleClanWeeklySnapshotDependencies,
  idleEsportsDependencies,
  idleRankingDependencies,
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
  proofEffects: { commit: async () => 'applied' },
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
) {
  const jobs = createWorkerJobs({
    ranking: idleRankingDependencies,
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

describe('worker job list', () => {
  test('a job exists for every kind the queue has ever held', () => {
    // a kind that drops off this list would have its live rows dead-lettered at the next claim
    const kindsInProduction = [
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

  test('has a job for every job contract and no job without one, so the worker starts', () => {
    expect(() => checkJobKinds(buildWorkerJobs().jobs)).not.toThrow()
  })

  test('refuses jobs that differ from the job contracts, naming the kinds', () => {
    const [firstKind, ...otherKinds] = operationKinds
    const jobsWithoutFirst = otherKinds.map((kind) => ({ kind }))
    const jobsWithExtra = [...operationKinds, 'kind-without-contract'].map((kind) => ({ kind }))

    expect(() => checkJobKinds(jobsWithoutFirst)).toThrow(`start worker: contracts without a job: ${firstKind}`)
    expect(() => checkJobKinds(jobsWithExtra)).toThrow('start worker: jobs without a contract: kind-without-contract')
  })

  test('reserves admission for player and clan refreshes, so the worker activates them once admitted', () => {
    const reservingKinds = jobContracts.filter(({ reservesAdmission }) => reservesAdmission).map(({ kind }) => kind)

    expect(reservingKinds.toSorted()).toEqual(['clan-refresh', 'interactive-player-refresh'])
    expect(() => checkAdmissionReservingContracts(jobContracts)).not.toThrow()
  })

  test('refuses to start when no job contract reserves admission', () => {
    const withoutReserving = jobContracts.filter(({ reservesAdmission }) => !reservesAdmission)

    expect(() => checkAdmissionReservingContracts(withoutReserving)).toThrow(
      'start worker: no job contract reserves admission',
    )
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
})
