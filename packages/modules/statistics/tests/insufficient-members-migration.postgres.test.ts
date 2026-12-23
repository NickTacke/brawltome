import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Migration } from '@brawltome/foundation'
import { migratePostgres, orderMigrations } from '@brawltome/foundation/migrations'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { playerTestModules } from '@brawltome/player/testing'
import { statisticsModule } from '../index'
import { dropInsufficientCohortMembers } from '../migrations/0007-drop-insufficient-cohort-members'

const connectionString = process.env.DATABASE_URL

const dropOrdinal = statisticsModule.migrations.indexOf(dropInsufficientCohortMembers)

// statistics up to 0006, the schema the old generations stored their members in
const statisticsBeforeTheDrop = {
  ...statisticsModule,
  migrations: statisticsModule.migrations.slice(0, dropOrdinal),
}

type EvidenceState = 'ready' | 'insufficient-evidence'
type Cell = { generationId: string | null; region: string; bracket: string; selectedPlayers: number }

type Member = {
  cohortId: string
  brawlhallaId: number
  ordinal: number
  sourceRating: number
  selectionHash: string
}

type RowCounts = { generations: number; cohorts: number; operations: number }

describe.skipIf(!connectionString)('statistics 0007 drops the members of insufficient generations', () => {
  let database: TestDatabase
  let appliedCount: number
  let keptCohortIds: Set<string>
  let droppedCohortId: string
  let membersBefore: Member[]
  let countsBefore: RowCounts
  let schemaBefore: unknown

  beforeAll(async () => {
    database = await createTestDatabase({
      label: 'statistics_insufficient_members',
      modules: [...playerTestModules, statisticsBeforeTheDrop],
    })

    const readyGenerationId = await insertGeneration('ready')
    const insufficientGenerationId = await insertGeneration('insufficient-evidence')

    // the tracer has no generation and too few players, and the collector still reads it
    const tracerCohortId = await insertCohort({
      generationId: null,
      region: 'EU',
      bracket: 'Diamond+',
      selectedPlayers: 50,
    })

    const readyCohortId = await insertCohort({
      generationId: readyGenerationId,
      region: 'EU',
      bracket: 'Diamond+',
      selectedPlayers: 125,
    })

    // before 2026-11-09 an insufficient generation stored the members of every cell, the full ones too
    droppedCohortId = await insertCohort({
      generationId: insufficientGenerationId,
      region: 'EU',
      bracket: 'Diamond+',
      selectedPlayers: 125,
    })

    await insertCohort({
      generationId: insufficientGenerationId,
      region: 'BRZ',
      bracket: 'Platinum',
      selectedPlayers: 3,
    })

    keptCohortIds = new Set([tracerCohortId, readyCohortId])

    await insertCollectionOperations([...keptCohortIds])

    // production grants the runtime role every table through default privileges
    await database.sql`GRANT SELECT, INSERT ON statistics.cohort_members TO brawltome_runtime`

    membersBefore = await members()
    countsBefore = await rowCounts()
    schemaBefore = await memberSchema()

    const throughTheDrop = orderMigrations([
      ...playerTestModules.flatMap((module): readonly Migration[] => module.migrations),
      ...statisticsModule.migrations.slice(0, dropOrdinal + 1),
    ])

    appliedCount = await migratePostgres(database.connectionString, throughTheDrop)
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  async function insertGeneration(evidenceState: EvidenceState): Promise<string> {
    const id = randomUUID()

    await database.sql`
      INSERT INTO statistics.cohort_generations
        (id, methodology_version, source_generation_id, source_observed_at, observation_window_starts_at,
         observation_window_ends_at, source_domain, quota_units_per_window, quota_window_seconds,
         requests_per_player, max_attempts_per_request, selected_players, planned_requests,
         maximum_source_attempts, minimum_capacity_seconds, observation_window_seconds, evidence_state)
      VALUES (${id}, 'full-launch-cohort-v2', ${randomUUID()}, now(), now(), now() + interval '7 days',
        'brawlhalla-v1', 150, 900, 2, 3, 0, 0, 0, 0, 604800, ${evidenceState})
    `

    return id
  }

  // a cohort with three members, whatever its own state says
  async function insertCohort(cell: Cell): Promise<string> {
    const id = randomUUID()
    const evidenceState: EvidenceState = cell.selectedPlayers >= 125 ? 'ready' : 'insufficient-evidence'
    const tracerKey = cell.generationId ? `${cell.generationId}:${cell.region}:${cell.bracket}` : 'eu-diamond-plus'

    await database.sql`
      INSERT INTO statistics.cohorts
        (id, generation_id, tracer_key, methodology_version, source_snapshot_id, source_generation_id,
         source_observed_at, region, bracket, sample_cap, minimum_evidence_players, eligible_players,
         selected_players, evidence_state)
      VALUES (${id}, ${cell.generationId}, ${tracerKey}, 'full-launch-cohort-v2', ${randomUUID()}, ${randomUUID()},
        now(), ${cell.region}, ${cell.bracket}, 750, 125, ${cell.selectedPlayers}, ${cell.selectedPlayers},
        ${evidenceState})
    `

    await database.sql`
      INSERT INTO statistics.cohort_members (cohort_id, brawlhalla_id, ordinal, source_rating, selection_hash)
      SELECT ${id}::uuid, ordinal, ordinal, 2000, repeat(ordinal::text, 64) FROM generate_series(1, 3) ordinal
    `

    return id
  }

  async function insertCollectionOperations(cohortIds: string[]): Promise<void> {
    await database.sql`
      INSERT INTO statistics.collection_operations (cohort_id, brawlhalla_id, product, operation_id)
      SELECT cohort_id, brawlhalla_id, product, gen_random_uuid()
      FROM statistics.cohort_members CROSS JOIN unnest(ARRAY['ranked', 'lifetime']) product
      WHERE cohort_id = ANY(${cohortIds}::uuid[])
    `
  }

  async function members(): Promise<Member[]> {
    const rows = await database.sql<Member[]>`
      SELECT cohort_id AS "cohortId", brawlhalla_id::integer AS "brawlhallaId", ordinal,
             source_rating AS "sourceRating", selection_hash AS "selectionHash"
      FROM statistics.cohort_members ORDER BY cohort_id, brawlhalla_id
    `

    return [...rows]
  }

  async function rowCounts(): Promise<RowCounts> {
    const [counts] = await database.sql<RowCounts[]>`
      SELECT (SELECT count(*)::integer FROM statistics.cohort_generations) AS generations,
             (SELECT count(*)::integer FROM statistics.cohorts) AS cohorts,
             (SELECT count(*)::integer FROM statistics.collection_operations) AS operations
    `

    return counts
  }

  // the keys on and to the table, its own triggers with whether they fire, its indexes and its grants
  async function memberSchema(): Promise<unknown> {
    const [schema] = await database.sql`
      SELECT
        ARRAY(SELECT conname || ' ' || pg_get_constraintdef(oid) FROM pg_constraint
              WHERE conrelid = 'statistics.cohort_members'::regclass
                 OR confrelid = 'statistics.cohort_members'::regclass
              ORDER BY 1) AS constraints,
        ARRAY(SELECT pg_get_triggerdef(oid) || ' ' || tgenabled::text FROM pg_trigger
              WHERE tgrelid = 'statistics.cohort_members'::regclass AND NOT tgisinternal
              ORDER BY 1) AS triggers,
        ARRAY(SELECT indexdef FROM pg_indexes
              WHERE schemaname = 'statistics' AND tablename = 'cohort_members'
              ORDER BY 1) AS indexes,
        (SELECT relacl::text FROM pg_class WHERE oid = 'statistics.cohort_members'::regclass) AS grants
    `

    return schema
  }

  test('keeps the members of ready generations and the tracer, and drops the rest', async () => {
    const keptMembers = membersBefore.filter(({ cohortId }) => keptCohortIds.has(cohortId))

    expect(appliedCount).toBe(1)
    expect(membersBefore).toHaveLength(12)
    expect(keptMembers).toHaveLength(6)
    expect(await members()).toEqual(keptMembers)
  })

  test('keeps every generation, cohort and collection operation', async () => {
    expect(countsBefore).toEqual({ generations: 2, cohorts: 4, operations: 12 })
    expect(await rowCounts()).toEqual(countsBefore)
  })

  test('leaves the keys, triggers, indexes and grants as they were', async () => {
    expect(await memberSchema()).toEqual(schemaBefore)
  })

  test('still refuses a collection operation for a member that is gone', async () => {
    const insert = database.sql`
      INSERT INTO statistics.collection_operations (cohort_id, brawlhalla_id, product, operation_id)
      VALUES (${droppedCohortId}, 1, 'ranked', ${randomUUID()})
    `

    await expect(insert).rejects.toThrow('collection_operations_cohort_id_brawlhalla_id_fkey')
  })

  test('still refuses to change, delete or truncate a member', async () => {
    const changes = [
      () => database.sql`UPDATE statistics.cohort_members SET source_rating = source_rating + 1`,
      () => database.sql`DELETE FROM statistics.cohort_members`,
      () => database.sql`TRUNCATE statistics.cohort_members CASCADE`,
    ]

    for (const change of changes) {
      await expect(change()).rejects.toThrow('statistics cohort evidence is immutable')
    }

    expect(await members()).toHaveLength(6)
  })
})
