import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, openTestClient } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import type { AdmissionConfig, Lease } from '@brawltome/queue'
import { queueModule } from '@brawltome/queue'
import type {
  CohortCandidateSnapshot,
  StatisticsLegendMetaPublicationKind,
  StatisticsLegendMetaPublicationPayload,
  StatisticsPublicationKind,
  StatisticsPublicationPayload,
} from '@brawltome/statistics'
import {
  createPostgresStatistics,
  createStatisticsReservations,
  launchCohortRegions,
  statisticsModule,
} from '@brawltome/statistics'
import postgres from 'postgres'
import { createStatisticsTestJobs, createTestDeadLetters, createTestQueue, runOneWithJobs } from './fixtures/queue'
import {
  legendMetaSlice,
  readPublishedCareerWeaponUsage,
  readPublishedLegendMeta,
  seedTerminalProduct,
} from './fixtures/statistics-cohort'

let database: TestDatabase
const reservations = () => createStatisticsReservations(database)
let connectionString = ''

const admission: AdmissionConfig = {
  totalConcurrency: 4,
  interactiveReservation: 1,
  classConcurrency: {
    interactive: 2,
    'primary-monitoring': 1,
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
}

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'statistics_full_cohort',
    modules: [queueModule, playerModule, statisticsModule],
  })

  connectionString = database.connectionString
})

afterAll(async () => {
  await database?.drop()
}, 30_000)

function snapshots(generation: number): CohortCandidateSnapshot[] {
  return launchCohortRegions.map((region, regionIndex) => {
    const base = generation * 10_000_000 + regionIndex * 100_000

    return {
      snapshotId: `00000000-0000-4000-8000-${String(generation * 100 + regionIndex + 1).padStart(12, '0')}`,
      generationId: `10000000-0000-4000-8000-${String(generation).padStart(12, '0')}`,
      observedAt: generation === 1 ? '2026-08-10T00:00:00.000Z' : '2026-08-18T00:00:00.000Z',
      region,
      mode: '1v1',
      candidates: [
        ...Array.from({ length: 125 }, (_, index) => ({ brawlhallaId: base + index + 1, rating: 1680 + index })),
        ...Array.from({ length: 125 }, (_, index) => ({
          brawlhallaId: base + 125 + index + 1,
          rating: 2000 + index,
        })),
      ],
    }
  })
}

// the seeded legend rating is the member's source rating
async function observedSourceRatingAverage(generationId: string): Promise<number> {
  const sql = postgres(connectionString, { max: 1 })

  try {
    const [row] = await sql<Array<{ average: number }>>`
      SELECT round(avg(member.source_rating))::integer AS average
      FROM statistics.observations observation
      JOIN statistics.cohorts cohort ON cohort.id = observation.cohort_id
      JOIN statistics.cohort_members member
        ON member.cohort_id = observation.cohort_id AND member.brawlhalla_id = observation.brawlhalla_id
      WHERE cohort.generation_id = ${generationId} AND observation.product = 'ranked'
    `

    return row.average
  } finally {
    await sql.end()
  }
}

async function expectPostgresRejection(action: () => Promise<void>, message: string): Promise<void> {
  let failure: unknown

  try {
    await action()
  } catch (error) {
    failure = error
  }

  expect(failure).toBeInstanceOf(Error)
  expect((failure as Error).message.toLowerCase()).toContain(message.toLowerCase())
}

async function bindPublication(
  statistics: ReturnType<typeof createPostgresStatistics>,
  generationId: string,
  product: 'ranked' | 'lifetime',
) {
  const intent = (await statistics.publicationIntents()).find(
    (candidate) => candidate.generationId === generationId && candidate.product === product,
  )

  if (!intent) {
    throw new Error(`missing ${product} publication intent`)
  }

  const reserved = await reservations().reserveStatisticsPublication({
    kind: intent.kind,
    dedupeKey: intent.operationKey,
    operationKey: intent.operationKey,
    workClass: 'global-statistics',
    payload: { generationId, product },
    provenance: { source: 'statistics-publication-validation', requestedBy: 'issue-210' },
    maxAttempts: 3,
  })

  expect(await statistics.recordPublicationOperation(intent, reserved.operationId)).toBe('recorded')
  expect(await reservations().activateStatisticsPublication(reserved.operationId)).toBe('transitioned')

  return reserved.operationId
}

async function bindLegendMetaPublication(
  statistics: ReturnType<typeof createPostgresStatistics>,
  generationId: string,
  maxAttempts = 3,
) {
  const intent = (await statistics.legendMetaPublicationIntents()).find(
    (candidate) => candidate.generationId === generationId,
  )

  if (!intent) {
    throw new Error('missing Legend Meta publication intent')
  }

  const reserved = await reservations().reserveStatisticsLegendMetaPublication({
    kind: intent.kind,
    dedupeKey: intent.operationKey,
    operationKey: intent.operationKey,
    workClass: 'global-statistics',
    payload: { generationId },
    provenance: { source: 'statistics-legend-meta-publication', requestedBy: 'issue-211' },
    maxAttempts,
  })

  await statistics.recordLegendMetaPublicationOperation(intent, reserved.operationId)
  expect(await reservations().activateStatisticsLegendMetaPublication(reserved.operationId)).toBe('transitioned')

  return reserved.operationId
}

async function bindPublicationFixture(generationId: string, product: 'ranked' | 'lifetime') {
  const operationKey = `statistics:${generationId}:publication:${product}`

  const reserved = await reservations().reserveStatisticsPublication({
    kind: 'statistics-publication',
    dedupeKey: operationKey,
    operationKey,
    workClass: 'global-statistics',
    payload: { generationId, product },
    provenance: { source: 'statistics-publication-ordering-fixture', requestedBy: 'issue-211' },
    maxAttempts: 1,
  })

  const sql = postgres(connectionString, { max: 1 })

  try {
    await sql`
      INSERT INTO statistics.publication_operations (generation_id, product, operation_id)
      VALUES (${generationId}, ${product}, ${reserved.operationId})
    `
  } finally {
    await sql.end()
  }

  return reserved.operationId
}

async function insertAcceptedPublicationFixture(input: {
  generationId: string
  operationId: string
  product: 'ranked' | 'lifetime'
  templateGenerationId: string
}) {
  const sql = postgres(connectionString, { max: 1 })

  try {
    await sql`
      INSERT INTO statistics.publication_decisions
        (id, generation_id, product, effect_operation_id, operation_key, lease_token,
         decision, reasons, progress, observation_window, capacity_envelope)
      SELECT ${randomUUID()}, ${input.generationId}, ${input.product}, ${input.operationId},
             ${`statistics:${input.generationId}:publication:${input.product}`}, 1,
             'accepted', '[]'::jsonb, progress, observation_window, capacity_envelope
      FROM statistics.publication_decisions
      WHERE generation_id = ${input.templateGenerationId} AND product = ${input.product}
    `
  } finally {
    await sql.end()
  }
}

type PublicationLease = Lease<StatisticsPublicationPayload> & { kind: StatisticsPublicationKind }

type LegendMetaPublicationLease = Lease<StatisticsLegendMetaPublicationPayload> & {
  kind: StatisticsLegendMetaPublicationKind
}

function legendMetaAuthorization(lease: LegendMetaPublicationLease) {
  return {
    operationId: lease.operationId,
    effectOperationId: lease.effectOperationId,
    operationKey: lease.operationKey,
    kind: lease.kind,
    leaseOwner: lease.leaseOwner,
    leaseToken: lease.leaseToken,
    generationId: lease.payload.generationId,
  }
}

function publicationAuthorization(lease: PublicationLease) {
  return {
    operationId: lease.operationId,
    effectOperationId: lease.effectOperationId,
    operationKey: lease.operationKey,
    kind: lease.kind,
    leaseOwner: lease.leaseOwner,
    leaseToken: lease.leaseToken,
    generationId: lease.payload.generationId,
    product: lease.payload.product,
  }
}

describe('Statistics full launch cohort publication', () => {
  test('persists 18 cells, fences immutable product decisions, retains prior valid, and replays without duplication', async () => {
    // the statistics side restarts below, so it gets a client of its own to close and reopen
    let statisticsClient = openTestClient(database.connectionString)
    let statistics = createPostgresStatistics(statisticsClient)
    const concurrent = createPostgresStatistics(database)
    const operations = createTestQueue({ database })

    const [first, duplicate] = await Promise.all([
      statistics.reconcileLaunchCohort(snapshots(1)),
      concurrent.reconcileLaunchCohort(snapshots(1)),
    ])

    expect(duplicate.generationId).toBe(first.generationId)
    expect(first.cells).toHaveLength(18)
    expect(first.cells.every((cell) => cell.selectedPlayers === 125 && cell.state === 'ready')).toBe(true)
    expect(first.selectedPlayers).toBe(2_250)

    expect(first.progress.ranked).toMatchObject({
      product: 'ranked',
      selectedPlayers: 2_250,
      operations: 0,
      sourceAttempts: 0,
      successes: 0,
    })

    expect(first.progress.ranked.cells).toHaveLength(18)
    expect(first.progress.lifetime).toMatchObject({ product: 'lifetime', selectedPlayers: 2_250, successes: 0 })
    expect(first.observationWindow.startsAt).not.toBe(first.sourceObservedAt)

    expect(
      new Date(first.observationWindow.endsAt).getTime() - new Date(first.observationWindow.startsAt).getTime(),
    ).toBe(7 * 24 * 60 * 60 * 1_000)

    expect(first.capacityEnvelope).toMatchObject({
      plannedRequests: 4_500,
      maximumSourceAttempts: 13_500,
      quotaUnitsPerWindow: 150,
      quotaWindowSeconds: 900,
    })

    expect(await statistics.collectionIntents()).toHaveLength(500)

    await seedTerminalProduct(connectionString, first, 'ranked', 119)
    await seedTerminalProduct(connectionString, first, 'lifetime', 119)
    expect(await statistics.collectionIntents()).toEqual([])

    const replayControl = postgres(connectionString, { max: 1 })
    const replayOperations = createTestDeadLetters(database)

    try {
      const bindings = await replayControl<
        Array<{ cohort_id: string; brawlhalla_id: string | number; operation_id: string }>
      >`
        SELECT collection.cohort_id, collection.brawlhalla_id, collection.operation_id
        FROM statistics.collection_operations collection
        JOIN statistics.cohorts cohort ON cohort.id = collection.cohort_id
        WHERE cohort.generation_id = ${first.generationId} AND collection.product = 'ranked'
        ORDER BY collection.cohort_id, collection.brawlhalla_id
        LIMIT 2
      `

      await expectPostgresRejection(async () => {
        await replayControl`
          INSERT INTO statistics.collection_attempts
            (cohort_id, brawlhalla_id, product, operation_id, effect_operation_id, attempt_number, lease_token)
          VALUES (${bindings[0].cohort_id}, ${bindings[0].brawlhalla_id}, 'ranked',
            ${bindings[1].operation_id}, ${bindings[1].operation_id}, 999, 1)
        `
      }, 'collection attempt operation identity conflicts')

      await expectPostgresRejection(async () => {
        await replayControl`
          INSERT INTO statistics.publication_operations (generation_id, product, operation_id)
          VALUES (${first.generationId}, 'ranked', ${bindings[0].operation_id})
        `
      }, 'publication operation identity conflicts')

      const [rankedRoot] = await replayControl<Array<{ id: string }>>`
        SELECT operation.id
        FROM queue.operations operation
        JOIN statistics.collection_operations collection ON collection.operation_id = operation.effect_operation_id
        JOIN statistics.cohorts cohort ON cohort.id = collection.cohort_id
        WHERE cohort.generation_id = ${first.generationId}
          AND collection.product = 'ranked' AND operation.status = 'dead_letter'
          AND operation.replayed_from_operation_id IS NULL
        LIMIT 1
      `

      const firstReplay = await replayOperations.replayDeadLetter({
        operationId: rankedRoot.id,
        actorId: 'operator:statistics-210',
        reason: 'prepare descendant replay race',
      })

      if (!firstReplay.replayOperationId) {
        throw new Error('first replay operation missing')
      }

      await replayControl`
        UPDATE queue.operations SET status = 'dead_letter', completed_at = clock_timestamp()
        WHERE id = ${firstReplay.replayOperationId}
      `

      await replayControl.unsafe(`
        CREATE FUNCTION queue.pause_statistics_descendant_replay() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.replayed_from_operation_id IS NOT NULL THEN PERFORM pg_sleep(0.2); END IF;
          RETURN NEW;
        END;
        $$;
        CREATE TRIGGER pause_statistics_descendant_replay
        BEFORE INSERT ON queue.operations
        FOR EACH ROW EXECUTE FUNCTION queue.pause_statistics_descendant_replay();
      `)

      const rankedIntent = (await statistics.publicationIntents()).find(({ product }) => product === 'ranked')

      if (!rankedIntent) {
        throw new Error('ranked publication intent missing')
      }

      const reserved = await reservations().reserveStatisticsPublication({
        kind: rankedIntent.kind,
        dedupeKey: rankedIntent.operationKey,
        operationKey: rankedIntent.operationKey,
        workClass: 'global-statistics',
        payload: { generationId: rankedIntent.generationId, product: rankedIntent.product },
        provenance: { source: 'statistics-publication-validation', requestedBy: 'issue-210' },
        maxAttempts: 3,
      })

      const descendantReplay = replayOperations.replayDeadLetter({
        operationId: firstReplay.replayOperationId,
        actorId: 'operator:statistics-210',
        reason: 'race publication sealing',
      })

      await Bun.sleep(50)

      const [replayed, sealResult] = await Promise.all([
        descendantReplay,
        statistics.recordPublicationOperation(rankedIntent, reserved.operationId),
      ])

      expect(sealResult).toBe('collection-active')
      if (!replayed.replayOperationId) {
        throw new Error('descendant replay operation missing')
      }

      await replayControl`
        UPDATE queue.operations SET status = 'dead_letter', completed_at = clock_timestamp()
        WHERE id = ${replayed.replayOperationId}
      `
    } finally {
      await replayControl.unsafe(`
        DROP TRIGGER IF EXISTS pause_statistics_descendant_replay ON queue.operations;
        DROP FUNCTION IF EXISTS queue.pause_statistics_descendant_replay();
      `)

      await replayControl.end()
    }

    await bindPublication(statistics, first.generationId, 'ranked')
    await bindPublication(statistics, first.generationId, 'lifetime')

    const sealedControl = postgres(connectionString, { max: 1 })

    const [lifetimePublication] = await sealedControl<Array<{ operation_id: string }>>`
      SELECT operation_id FROM statistics.publication_operations
      WHERE generation_id = ${first.generationId} AND product = 'lifetime'
    `

    await expectPostgresRejection(async () => {
      await sealedControl`
        INSERT INTO statistics.publication_decisions
          (id, generation_id, product, effect_operation_id, operation_key, lease_token, decision,
           reasons, progress, observation_window, capacity_envelope)
        VALUES (${randomUUID()}, ${first.generationId}, 'lifetime', ${lifetimePublication.operation_id},
          'statistics:wrong:publication:lifetime', 1, 'rejected',
          '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb)
      `
    }, 'publication decision operation identity conflicts')

    const [sealedCollection] = await sealedControl<Array<{ id: string }>>`
      SELECT operation.id
      FROM queue.operations operation
      JOIN statistics.collection_operations collection ON collection.operation_id = operation.effect_operation_id
      JOIN statistics.cohorts cohort ON cohort.id = collection.cohort_id
      WHERE cohort.generation_id = ${first.generationId}
        AND collection.product = 'ranked' AND operation.status = 'dead_letter'
      LIMIT 1
    `

    await sealedControl.end()
    const sealedDeadLetters = createTestDeadLetters(database)

    await expect(
      sealedDeadLetters.replayDeadLetter({
        operationId: sealedCollection.id,
        actorId: 'operator:statistics-210',
        reason: 'must not race publication validation',
      }),
    ).rejects.toThrow('sealed by publication validation')

    const expired = (await operations.claim(
      'expired-publication',
      20,
      admission,
      'statistics-publication',
    )) as PublicationLease | null

    if (expired?.kind !== 'statistics-publication') {
      throw new Error('publication lease missing')
    }

    await Bun.sleep(35)

    const replacement = (await operations.claim(
      'replacement-publication',
      10_000,
      admission,
      'statistics-publication',
    )) as PublicationLease | null

    if (replacement?.kind !== 'statistics-publication') {
      throw new Error('replacement lease missing')
    }

    expect((await statistics.validateAndPublish(publicationAuthorization(expired))).result).toBe('lease-lost')

    const concurrentPublication = await Promise.all([
      statistics.validateAndPublish(publicationAuthorization(replacement)),
      concurrent.validateAndPublish(publicationAuthorization(replacement)),
    ])

    expect(concurrentPublication.map(({ result }) => result).sort()).toEqual(['already-applied', 'applied'])
    const accepted = concurrentPublication.find(({ result }) => result === 'applied')

    expect(accepted?.decision).toMatchObject({
      outcome: 'accepted',
      progress: {
        selectedPlayers: 2_250,
        operations: 2_250,
        sourceAttempts: 2_250,
        successes: 2_142,
      },
      observationWindow: first.observationWindow,
      capacityEnvelope: first.capacityEnvelope,
    })

    expect(accepted?.decision?.progress.cells).toHaveLength(18)

    expect(
      accepted?.decision?.progress.cells.every(
        (cell) => cell.operations === 125 && cell.sourceAttempts === 125 && cell.successes === 119,
      ),
    ).toBe(true)

    await operations.complete(replacement)

    const careerLease = (await operations.claim(
      'career-publication-worker',
      10_000,
      admission,
      'statistics-publication',
    )) as PublicationLease | null

    if (careerLease?.kind !== 'statistics-publication') {
      throw new Error('Career publication lease missing')
    }

    const concurrentCareerPublication = await Promise.all([
      statistics.validateAndPublish(publicationAuthorization(careerLease)),
      concurrent.validateAndPublish(publicationAuthorization(careerLease)),
    ])

    expect(concurrentCareerPublication.map(({ result }) => result).sort()).toEqual(['already-applied', 'applied'])
    expect(concurrentCareerPublication.find(({ result }) => result === 'applied')?.decision?.outcome).toBe('accepted')
    await operations.complete(careerLease)
    const completedFirst = await statistics.getLaunchCohort(first.generationId)

    expect(completedFirst?.decisions).toHaveLength(2)

    expect(completedFirst?.progress.ranked).toMatchObject({
      operations: 2_250,
      sourceAttempts: 2_250,
      successes: 2_142,
    })

    expect(completedFirst?.progress.lifetime).toMatchObject({
      operations: 2_250,
      sourceAttempts: 2_250,
      successes: 2_142,
    })

    const legendMetaOperationId = await bindLegendMetaPublication(statistics, first.generationId, 2)

    const expiredLegendMeta = (await operations.claim(
      'expired-legend-meta',
      20,
      admission,
      'statistics-legend-meta-publication',
    )) as LegendMetaPublicationLease | null

    if (expiredLegendMeta?.kind !== 'statistics-legend-meta-publication') {
      throw new Error('Legend Meta publication lease missing')
    }

    await Bun.sleep(35)

    const replacementLegendMeta = (await operations.claim(
      'replacement-legend-meta',
      10_000,
      admission,
      'statistics-legend-meta-publication',
    )) as LegendMetaPublicationLease | null

    if (replacementLegendMeta?.kind !== 'statistics-legend-meta-publication') {
      throw new Error('replacement Legend Meta publication lease missing')
    }

    expect((await statistics.buildAndPublishLegendMeta(legendMetaAuthorization(expiredLegendMeta))).result).toBe(
      'lease-lost',
    )

    const concurrentLegendMeta = await Promise.all([
      statistics.buildAndPublishLegendMeta(legendMetaAuthorization(replacementLegendMeta)),
      concurrent.buildAndPublishLegendMeta(legendMetaAuthorization(replacementLegendMeta)),
    ])

    expect(concurrentLegendMeta.map(({ result }) => result).sort()).toEqual(['already-applied', 'applied'])

    expect(concurrentLegendMeta.find(({ result }) => result === 'applied')?.decision).toMatchObject({
      generationId: first.generationId,
      outcome: 'accepted',
      reasons: [],
    })

    const recoveryControl = postgres(connectionString, { max: 1 })

    await recoveryControl`
      UPDATE queue.operations
      SET lease_expires_at = clock_timestamp() - interval '1 millisecond'
      WHERE id = ${legendMetaOperationId}
    `

    await recoveryControl.end()

    expect(
      await operations.claim('legend-meta-effect-recovery', 10_000, admission, 'statistics-legend-meta-publication'),
    ).toBeNull()

    expect((await operations.inspect(legendMetaOperationId)).operation).toMatchObject({
      status: 'succeeded',
      attempt_count: 2,
    })

    const legendMeta = await readPublishedLegendMeta(connectionString, first.generationId)

    expect(legendMeta).toMatchObject({
      generationId: first.generationId,
      methodologyVersion: 'current-season-legend-meta-v2',
      season: { scope: 'current-season', identity: null, source: 'brawlhalla-v1-ranked-1v1' },
    })

    const allLegendMeta = legendMetaSlice(legendMeta, 'all', 'all')

    expect(allLegendMeta).toMatchObject({
      selectedPlayers: 2_250,
      observedPlayers: 2_142,
      observedLegendGames: 21_420,
      coverage: { numerator: 2_142, denominator: 2_250, basisPoints: 9_520 },
    })

    expect(legendMeta.cohortCells).toHaveLength(18)
    expect(legendMeta.cohortCells.every(({ status }) => status === 'covered')).toBe(true)

    expect(allLegendMeta.rows.find(({ legend }) => legend.legendId === 3)).toMatchObject({
      rank: 1,
      eligible: true,
      playerCount: 2_142,
      gameCount: 21_420,
      winCount: 10_710,
      medianRating: 1_902,
      averageLegendRating: await observedSourceRatingAverage(first.generationId),
      pickShare: { numerator: 21_420, denominator: 21_420, basisPoints: 10_000 },
      adoption: { numerator: 2_142, denominator: 2_142, basisPoints: 10_000 },
      winRate: { numerator: 10_710, denominator: 21_420, basisPoints: 5_000 },
    })

    // every seeded player reports legend 4 at the default 750 with no games
    expect(allLegendMeta.rows.find(({ legend }) => legend.legendId === 4)).toMatchObject({
      playerCount: 0,
      averageLegendRating: null,
      eligible: false,
    })

    expect(legendMetaSlice(legendMeta, 'EU', 'Platinum')).toMatchObject({
      selectedPlayers: 125,
      observedPlayers: 119,
      observedLegendGames: 1_190,
      coverage: { numerator: 119, denominator: 125, basisPoints: 9_520 },
    })

    const career = await readPublishedCareerWeaponUsage(connectionString, first.generationId, {
      region: 'all',
      bracket: 'all',
    })

    expect(career).toMatchObject({
      cohort_methodology_version: first.methodologyVersion,
      methodology_version: 'career-weapon-usage-v1',
      selected_players: 2_250,
      successful_observations: 2_142,
      total_held_seconds: '11566800',
    })

    expect(career?.rows.find(({ weapon }) => weapon === 'Hammer')).toEqual({
      weapon: 'Hammer',
      observed_players: 2_142,
      held_time_seconds: '7711200',
      contributor_count: 2_142,
      qualifying_held_seconds: '7711200',
      median_damage_numerator: '10',
      median_damage_denominator: '1',
      median_kos_numerator: '1',
      median_kos_denominator: '1',
      comparison_eligible: true,
      comparison_reasons: [],
    })

    expect(career?.rows.find(({ weapon }) => weapon === 'Sword')).toMatchObject({
      observed_players: 2_142,
      held_time_seconds: '3855600',
      median_damage_numerator: '0',
      median_damage_denominator: '1',
      median_kos_numerator: '0',
      median_kos_denominator: '1',
    })

    expect(
      await readPublishedCareerWeaponUsage(connectionString, first.generationId, {
        region: 'EU',
        bracket: 'Diamond+',
      }),
    ).toMatchObject({ selected_players: 125, successful_observations: 119 })

    for (const statement of [
      "UPDATE statistics.publication_decisions SET decision = 'rejected'",
      'DELETE FROM statistics.publication_decisions',
      'TRUNCATE statistics.publication_decisions',
      "UPDATE statistics.legend_meta_publication_decisions SET decision = 'rejected'",
      'DELETE FROM statistics.legend_meta_publication_decisions',
      'TRUNCATE statistics.legend_meta_publication_decisions',
      'DELETE FROM statistics.legend_meta_publication_operations',
      'TRUNCATE statistics.legend_meta_publication_operations, statistics.legend_meta_publication_decisions',
      'UPDATE statistics.career_weapon_usage_snapshots SET published_at = clock_timestamp()',
      'UPDATE statistics.career_weapon_usage_scopes SET selected_players = selected_players + 1',
      'UPDATE statistics.career_weapon_usage_rows SET held_time_seconds = held_time_seconds + 1',
      `INSERT INTO statistics.career_weapon_usage_rows
        (snapshot_id, region, bracket, weapon, observed_players, held_time_seconds,
         contributor_count, qualifying_held_seconds, comparison_eligible, comparison_reasons)
       SELECT snapshot_id, region, bracket, 'Fabricated', 0, 0, 0, 0, false,
              '["contributors-below-30"]'::jsonb
       FROM statistics.career_weapon_usage_scopes WHERE region = 'all' AND bracket = 'all' LIMIT 1`,
      'TRUNCATE statistics.career_weapon_usage_rows',
    ]) {
      const mutation = Bun.spawn(['psql', connectionString, '-v', 'ON_ERROR_STOP=1', '-c', statement], {
        stdout: 'pipe',
        stderr: 'pipe',
      })

      const [exitCode, stderr] = await Promise.all([
        mutation.exited,
        new Response(mutation.stderr).text(),
        new Response(mutation.stdout).text(),
      ])

      expect(exitCode).not.toBe(0)
      expect(stderr).toContain('statistics cohort evidence is immutable')
    }

    const secondSnapshots = snapshots(2)
    const duplicatedPlayerId = secondSnapshots[1]?.candidates[0]?.brawlhallaId

    if (!duplicatedPlayerId || !secondSnapshots[0]?.candidates[124]) {
      throw new Error('duplicate fixture missing')
    }

    secondSnapshots[0].candidates[124].brawlhallaId = duplicatedPlayerId
    expect(await statistics.reconcileLaunchCohort(secondSnapshots)).toMatchObject({ generationId: first.generationId })
    expect((await statistics.reconciliationState()).launch?.isNextGenerationDue).toBe(false)

    const dayMs = 24 * 60 * 60 * 1_000
    const nextInterval = createPostgresStatistics(database, { now: () => new Date(Date.now() + 7 * dayMs) })

    expect((await nextInterval.reconciliationState()).launch?.isNextGenerationDue).toBe(true)

    const second = await nextInterval.reconcileLaunchCohort(secondSnapshots)

    expect(second.generationId).not.toBe(first.generationId)
    await seedTerminalProduct(connectionString, second, 'ranked', 118)
    await seedTerminalProduct(connectionString, second, 'lifetime', 119)
    const rejectedOperationId = await bindPublication(statistics, second.generationId, 'ranked')

    await bindPublication(statistics, second.generationId, 'lifetime')

    expect(
      await runOneWithJobs(operations, 'rejected-publication-worker', {
        leaseMs: 10_000,
        retryDelayMs: 0,
        admission,
        jobs: createStatisticsTestJobs(statistics),
      }),
    ).toBe(true)

    expect(
      await runOneWithJobs(operations, 'rejected-career-publication-worker', {
        leaseMs: 10_000,
        retryDelayMs: 0,
        admission,
        jobs: createStatisticsTestJobs(statistics),
      }),
    ).toBe(true)

    const publication = await statistics.getPublication('ranked')

    expect(publication).toMatchObject({
      stale: true,
      active: { generationId: first.generationId, outcome: 'accepted' },
      latestDecision: { generationId: second.generationId, outcome: 'rejected' },
    })

    expect(publication?.latestDecision.reasons).toContainEqual({ code: 'overall-coverage-below-95-percent' })

    expect((await statistics.getPublication('lifetime'))?.latestDecision).toMatchObject({
      generationId: second.generationId,
      outcome: 'rejected',
      reasons: [{ code: 'career-weapon-duplicate-player', brawlhallaId: duplicatedPlayerId }],
    })

    expect(
      await readPublishedCareerWeaponUsage(connectionString, second.generationId, { region: 'all', bracket: 'all' }),
    ).toBeNull()

    const third = await createPostgresStatistics(database, {
      now: () => new Date(Date.now() + 14 * dayMs),
    }).reconcileLaunchCohort(snapshots(3))

    const thirdRankedOperationId = await bindPublicationFixture(third.generationId, 'ranked')

    await insertAcceptedPublicationFixture({
      generationId: third.generationId,
      operationId: thirdRankedOperationId,
      product: 'ranked',
      templateGenerationId: first.generationId,
    })

    await bindLegendMetaPublication(statistics, third.generationId)

    const acceptedThirdLegendMeta = (await operations.claim(
      'accepted-third-legend-meta',
      10_000,
      admission,
      'statistics-legend-meta-publication',
    )) as LegendMetaPublicationLease | null

    if (acceptedThirdLegendMeta?.kind !== 'statistics-legend-meta-publication') {
      throw new Error('third Legend Meta publication lease missing')
    }

    expect(await statistics.buildAndPublishLegendMeta(legendMetaAuthorization(acceptedThirdLegendMeta))).toMatchObject({
      result: 'applied',
      decision: { generationId: third.generationId, outcome: 'accepted' },
    })

    await operations.complete(acceptedThirdLegendMeta)

    await bindLegendMetaPublication(statistics, second.generationId)

    const rejectedLegendMeta = (await operations.claim(
      'rejected-legend-meta',
      10_000,
      admission,
      'statistics-legend-meta-publication',
    )) as LegendMetaPublicationLease | null

    if (rejectedLegendMeta?.kind !== 'statistics-legend-meta-publication') {
      throw new Error('rejected Legend Meta publication lease missing')
    }

    expect(await statistics.buildAndPublishLegendMeta(legendMetaAuthorization(rejectedLegendMeta))).toMatchObject({
      result: 'applied',
      decision: {
        generationId: second.generationId,
        outcome: 'rejected',
        reasons: [{ code: 'ranked-publication-rejected' }],
        snapshotId: null,
      },
    })

    await operations.complete(rejectedLegendMeta)

    const thirdLegendMeta = await readPublishedLegendMeta(connectionString, third.generationId)

    expect(thirdLegendMeta).toMatchObject({
      generationId: third.generationId,
      methodologyVersion: 'current-season-legend-meta-v2',
    })

    expect(thirdLegendMeta.cohortCells).toHaveLength(18)

    // the third generation's cohort is selected but never observed
    expect(legendMetaSlice(thirdLegendMeta, 'all', 'all')).toMatchObject({
      selectedPlayers: 2_250,
      observedPlayers: 0,
      observedLegendGames: 0,
    })

    const control = postgres(connectionString, { max: 1 })

    await control`
      UPDATE queue.operations
      SET status = 'dead_letter', lease_owner = NULL, lease_expires_at = NULL,
          completed_at = clock_timestamp()
      WHERE id = ${rejectedOperationId}
    `

    await control.end()
    const deadLetters = createTestDeadLetters(database)

    const replay = await deadLetters.replayDeadLetter({
      operationId: rejectedOperationId,
      actorId: 'operator:statistics-210',
      reason: 'verify immutable publication replay',
    })

    expect(replay.outcome).toBe('replayed')

    expect(
      await runOneWithJobs(operations, 'publication-replay-worker', {
        leaseMs: 10_000,
        retryDelayMs: 0,
        admission,
        jobs: createStatisticsTestJobs(statistics),
      }),
    ).toBe(true)

    expect((await statistics.getLaunchCohort(second.generationId))?.decisions).toHaveLength(2)

    await statisticsClient.close()
    statisticsClient = openTestClient(database.connectionString)
    statistics = createPostgresStatistics(statisticsClient)
    expect((await statistics.getPublication('ranked'))?.active?.generationId).toBe(third.generationId)

    await statisticsClient.close()
  }, 120_000)
})
