import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, openTestClient } from '@brawltome/foundation/testing'
import {
  createInteractivePlayerRefreshJob,
  createPostgresCareerPlayers,
  createPostgresRankedPlayers,
  interactivePlayerRefreshContract,
  reconcilePrimaryMonitoring,
} from '@brawltome/player'
import { playerTestModules } from '@brawltome/player/testing'
import { createPostgresRefreshOperations } from '@brawltome/queue'
import { createPostgresRequestAdmission, requestAdmissionModule } from '@brawltome/request-admission'
import postgres from 'postgres'
import { runOneWithJobs } from './fixtures/queue'

let database: TestDatabase
let connectionString = ''

const admission = {
  totalConcurrency: 4,
  interactiveReservation: 1,
  classConcurrency: {
    interactive: 2,
    'primary-monitoring': 2,
    leaderboard: 1,
    'global-statistics': 1,
    projection: 1,
    maintenance: 1,
  },
  backgroundWeights: {
    'primary-monitoring': 8,
    leaderboard: 4,
    'global-statistics': 2,
    projection: 4,
    maintenance: 1,
  },
} as const

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'primary_monitoring',
    modules: [...playerTestModules, requestAdmissionModule],
  })

  connectionString = database.connectionString
})

afterAll(async () => {
  await database?.drop()
})

const rankedSnapshot = (brawlhallaId: number) => ({
  name: 'Primary Ada',
  brawlhalla_id: brawlhallaId,
  rating: 1700,
  peak_rating: 1750,
  tier: 'Platinum 1',
  wins: 20,
  games: 40,
  region: 'US-E',
  global_rank: 100,
  region_rank: 20,
  legends: [],
  '2v2': [],
})

const careerSnapshot = (brawlhallaId: number) => ({
  brawlhalla_id: brawlhallaId,
  name: 'Primary Ada',
  xp: 100,
  level: 2,
  xp_percentage: 0.5,
  games: 40,
  wins: 20,
  damagebomb: '0',
  damagemine: '0',
  damagespikeball: '0',
  damagesidekick: '0',
  hitsnowball: 0,
  kobomb: 0,
  komine: 0,
  kospikeball: 0,
  kosidekick: 0,
  kosnowball: 0,
  legends: [],
})

describe('Primary Player monitoring', () => {
  test('refreshes only verified ownership through one replica-safe full scheduled operation', async () => {
    const accounts = createPostgresAccounts(database)

    const signedIn = await accounts.accounts.signInWithDiscord({
      providerAccountId: `primary-monitoring-${randomUUID()}`,
      displayName: 'Ada',
      avatarHash: null,
    })

    const attempt = await accounts.accounts.beginPrimaryPlayerVerification({
      accountId: signedIn.account.id,
      steamId: '76561198000000000',
      idempotencyKey: randomUUID(),
    })

    const brawlhallaId = 919208

    await accounts.accounts.resolvePrimaryPlayerVerification(attempt.id, {
      resolve: async () => ({
        brawlhallaId,
        name: 'Primary Ada',
        checkedAt: new Date(),
        source: 'brawlhalla-v0-steam-search',
      }),
    })

    // two replicas, then a restart: each process gets a client of its own
    const replicaClients = [openTestClient(database.connectionString), openTestClient(database.connectionString)]

    const operationsA = createPostgresRefreshOperations(
      { database: replicaClients[0] },
      { contracts: [], jobs: [interactivePlayerRefreshContract] },
    )

    const operationsB = createPostgresRefreshOperations(
      { database: replicaClients[1] },
      { contracts: [], jobs: [interactivePlayerRefreshContract] },
    )

    const snapshot = await accounts.primaryMonitoring.readSnapshot()

    const reconciled = await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        reconcilePrimaryMonitoring(index % 2 ? replicaClients[0] : replicaClients[1], snapshot),
      ),
    )

    expect(reconciled.reduce((sum, result) => sum + result.created, 0)).toBe(1)

    const control = postgres(connectionString, { max: 1 })

    await control`
      UPDATE queue.schedules
      SET next_due_at = clock_timestamp() - interval '2 seconds',
          first_due_at = clock_timestamp() - interval '2 seconds'
      WHERE resource_key = ${`player:${brawlhallaId}`} AND enabled
    `

    const materialized = await Promise.all(
      Array.from({ length: 12 }, (_, index) => (index % 2 ? operationsA : operationsB).materializeDueSchedules(1)),
    )

    expect(materialized.reduce((sum, result) => sum + result.occurrencesCreated, 0)).toBe(1)

    const sourceAdmission = createPostgresRequestAdmission(database, {
      authenticatedIpLimit: 120,
      sourceLimits: { 'brawlhalla-v0': 180, 'brawlhalla-v1': 180 },
    })

    const rankedPlayers = createPostgresRankedPlayers(database)
    const careerPlayers = createPostgresCareerPlayers(database)
    let rankedCalls = 0
    let careerCalls = 0

    const refreshJob = createInteractivePlayerRefreshJob({
      rankedPlayers,
      careerPlayers,
      isPrimaryMonitoringTarget: async (assignmentId, targetBrawlhallaId) => {
        const current = await accounts.primaryMonitoring.readSnapshot()

        return current.targets.some(
          (target) => target.assignmentId === assignmentId && target.brawlhallaId === targetBrawlhallaId,
        )
      },
      createAdmittedSource: (admitSource) => ({
        getRanked: async (_id, options) => {
          expect(options.caller).toBe('background')
          await admitSource('brawlhalla-v0')
          options.onAttempt()
          rankedCalls++

          return rankedSnapshot(brawlhallaId)
        },
        getStats: async (_id, options) => {
          expect(options.caller).toBe('background')
          await admitSource('brawlhalla-v0')
          options.onAttempt()
          careerCalls++

          return careerSnapshot(brawlhallaId)
        },
      }),
    })

    const run = (operations: typeof operationsA, workerId: string) =>
      runOneWithJobs(operations, workerId, {
        leaseMs: 10_000,
        retryDelayMs: 1,
        admission,
        sourceAdmission,
        jobs: [refreshJob],
      })

    const executions = await Promise.all([run(operationsA, 'replica-a'), run(operationsB, 'replica-b')])

    expect(executions.filter(Boolean)).toHaveLength(1)
    expect({ rankedCalls, careerCalls }).toEqual({ rankedCalls: 1, careerCalls: 1 })

    expect((await sourceAdmission.inspectCurrentUsage()).domains).toEqual([
      { domain: 'brawlhalla-v0', used: 2, limit: 180 },
      { domain: 'brawlhalla-v1', used: 0, limit: 180 },
    ])

    const rankedProfile = await rankedPlayers.byId(brawlhallaId)
    const careerProfile = await careerPlayers.byId(brawlhallaId)

    expect(rankedProfile?.snapshot?.oneVsOne.rating).toBe(1700)
    expect(careerProfile?.snapshot?.account.level).toBe(2)

    await control`DELETE FROM accounts.primary_players WHERE account_id = ${signedIn.account.id}`
    const afterRemoval = await accounts.primaryMonitoring.readSnapshot()

    expect(afterRemoval.targets).toEqual([])
    expect(await reconcilePrimaryMonitoring(replicaClients[0], afterRemoval)).toEqual({ created: 0, retired: 1 })

    const replacementAttempt = await accounts.accounts.beginPrimaryPlayerVerification({
      accountId: signedIn.account.id,
      steamId: '76561198000000001',
      idempotencyKey: randomUUID(),
    })

    await accounts.accounts.resolvePrimaryPlayerVerification(replacementAttempt.id, {
      resolve: async () => ({
        brawlhallaId: brawlhallaId + 1,
        name: 'Primary Grace',
        checkedAt: new Date(),
        source: 'brawlhalla-v0-steam-search',
      }),
    })

    const afterReassignment = await accounts.primaryMonitoring.readSnapshot()

    expect(afterReassignment.targets.map(({ brawlhallaId: id }) => id)).toEqual([brawlhallaId + 1])
    expect(await reconcilePrimaryMonitoring(replicaClients[1], afterReassignment)).toEqual({ created: 1, retired: 0 })
    await control`DELETE FROM accounts.primary_players WHERE account_id = ${signedIn.account.id}`

    expect(
      await reconcilePrimaryMonitoring(replicaClients[0], await accounts.primaryMonitoring.readSnapshot()),
    ).toEqual({
      created: 0,
      retired: 1,
    })

    await Promise.all([control.end(), ...replicaClients.map((client) => client.close())])

    const restartedControl = postgres(connectionString, { max: 1 })

    const [enabled] = await restartedControl`
      SELECT count(*)::int AS count
      FROM queue.schedules
      WHERE enabled AND provenance ->> 'source' = 'primary-player-monitoring'
    `

    expect(enabled.count).toBe(0)
    await restartedControl.end()
  })
})
