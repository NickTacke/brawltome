import { describe, expect, test } from 'bun:test'
import type { Migration } from '@brawltome/foundation'
import { checksumSql, migratePostgres } from '@brawltome/foundation/migrations'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import postgres from 'postgres'
import { orderedMigrations } from '../src/inventories'
import { deployedHistory } from './fixtures/deployed-history'

// what statistics/0005 moves, so that migration has something to act on under a faked history
const statisticsEffectTableStubs = [
  `CREATE TABLE refresh_operations.statistics_publication_effects (
     operation_key text PRIMARY KEY, operation_id uuid NOT NULL, lease_token bigint NOT NULL,
     created_at timestamptz NOT NULL DEFAULT clock_timestamp()
   )`,
  `CREATE TABLE refresh_operations.statistics_collection_seals (
     collection_operation_id uuid PRIMARY KEY, publication_operation_id uuid NOT NULL,
     created_at timestamptz NOT NULL DEFAULT clock_timestamp()
   )`,
  `CREATE TABLE refresh_operations.statistics_legend_meta_publication_effects (
     operation_key text PRIMARY KEY, operation_id uuid NOT NULL, lease_token bigint NOT NULL,
     created_at timestamptz NOT NULL DEFAULT clock_timestamp()
   )`,
  `CREATE TABLE refresh_operations.statistics_collection_effects (
     operation_key text PRIMARY KEY, operation_id uuid NOT NULL, kind text NOT NULL, lease_token bigint NOT NULL,
     created_at timestamptz NOT NULL DEFAULT clock_timestamp()
   )`,
  `CREATE FUNCTION refresh_operations.record_statistics_collection_effect(uuid, text, text, text, bigint)
   RETURNS text LANGUAGE sql AS $$ SELECT 'stub'::text $$`,
  `CREATE FUNCTION refresh_operations.seal_statistics_collections_for_publication(uuid, uuid[])
   RETURNS text LANGUAGE sql AS $$ SELECT 'stub'::text $$`,
  `CREATE FUNCTION refresh_operations.record_statistics_publication_effect(uuid, text, text, bigint, uuid[])
   RETURNS text LANGUAGE sql AS $$ SELECT 'stub'::text $$`,
  `CREATE FUNCTION refresh_operations.record_statistics_legend_meta_publication_effect(uuid, text, text, bigint)
   RETURNS text LANGUAGE sql AS $$ SELECT 'stub'::text $$`,
]

// what statistics/0007 truncates and fills again, with the key and trigger it drops and restores
const statisticsCohortStubs = [
  'CREATE TABLE statistics.cohort_generations (id uuid PRIMARY KEY, evidence_state text NOT NULL)',
  'CREATE TABLE statistics.cohorts (id uuid PRIMARY KEY, generation_id uuid REFERENCES statistics.cohort_generations)',
  `CREATE TABLE statistics.cohort_members (
     cohort_id uuid NOT NULL REFERENCES statistics.cohorts, brawlhalla_id bigint NOT NULL,
     PRIMARY KEY (cohort_id, brawlhalla_id)
   )`,
  `CREATE TABLE statistics.collection_operations (
     cohort_id uuid NOT NULL, brawlhalla_id bigint NOT NULL,
     FOREIGN KEY (cohort_id, brawlhalla_id) REFERENCES statistics.cohort_members (cohort_id, brawlhalla_id)
   )`,
  `CREATE FUNCTION statistics.reject_immutable_change() RETURNS trigger
   LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'stub'; END $$`,
  `CREATE TRIGGER cohort_members_truncate_immutable BEFORE TRUNCATE ON statistics.cohort_members
   FOR EACH STATEMENT EXECUTE FUNCTION statistics.reject_immutable_change()`,
]

// what statistics/0008 indexes besides the seals above
const statisticsCollectionAttemptsStub =
  'CREATE TABLE statistics.collection_attempts (effect_operation_id uuid NOT NULL)'

const connectionString = process.env.DATABASE_URL

type PlanNode = { 'Node Type': string; 'Relation Name'?: string; 'Index Name'?: string; Plans?: PlanNode[] }

function collectPlanNodes(node: PlanNode): PlanNode[] {
  return [node, ...(node.Plans ?? []).flatMap(collectPlanNodes)]
}

// createTestDatabase already runs the migration runner once, so what the runner made goes again
async function createEmptyDatabase(label: string): Promise<TestDatabase> {
  const database = await createTestDatabase({ label, modules: [] })

  try {
    await database.sql`DROP SCHEMA brawltome_migrations CASCADE`
  } catch (error) {
    await database.drop()

    throw error
  }

  return database
}

// each test builds its own database: they check what migratePostgres applies to an empty or a faked history
describe.skipIf(!connectionString)('PostgreSQL migration runner', () => {
  test('indexes career legends in best-legend order and lets the discovery facts query use it', async () => {
    const database = await createTestDatabase({ label: 'legends_index', modules: [] })

    try {
      expect(await migratePostgres(database.connectionString, orderedMigrations)).toBe(orderedMigrations.length)
      const client = postgres(database.connectionString, { max: 1 })

      try {
        const [index] = await client<Array<{ indexdef: string }>>`
          SELECT indexdef FROM pg_indexes
          WHERE schemaname = 'players' AND tablename = 'career_legends'
            AND indexname = 'players_career_legends_best_order'
        `

        expect(index?.indexdef).toBe(
          'CREATE INDEX players_career_legends_best_order ON players.career_legends USING btree (brawlhalla_id, xp DESC, level DESC, ordinal) INCLUDE (legend_name_key)',
        )

        await client.begin(async (tx) => {
          await tx.unsafe('SET LOCAL session_replication_role = replica')

          await tx.unsafe(`
            INSERT INTO players.career_legends (
              brawlhalla_id, ordinal, legend_id, legend_name_key, xp, level, xp_percentage, games, wins,
              match_time, kos, falls, suicides, team_kos, damage_dealt, damage_taken, damage_unarmed,
              ko_unarmed, damage_thrown_item, ko_thrown_item, damage_gadgets, ko_gadgets,
              damage_weapon_one, ko_weapon_one, time_held_weapon_one, damage_weapon_two, ko_weapon_two,
              time_held_weapon_two
            )
            SELECT p, l, l + 1, 'legend' || l, (p * 7 + l * 13) % 100000, l % 100, 0, 0, 0,
              0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
            FROM generate_series(1, 20000) AS p, generate_series(0, 29) AS l
          `)
        })

        await client.unsafe('VACUUM (ANALYZE) players.career_legends')

        const ids = Array.from({ length: 1000 }, (_, position) => 1 + position * 20)

        const [{ 'QUERY PLAN': plan }] = await client<Array<{ 'QUERY PLAN': Array<{ Plan: PlanNode }> }>>`
          EXPLAIN (FORMAT JSON)
          SELECT DISTINCT ON (brawlhalla_id) brawlhalla_id, legend_name_key
          FROM players.career_legends
          WHERE brawlhalla_id IN ${client(ids)}
          ORDER BY brawlhalla_id, xp DESC, level DESC, ordinal
        `

        const nodes = collectPlanNodes(plan[0].Plan)

        expect(
          nodes.filter((node) => node['Node Type'] === 'Seq Scan' && node['Relation Name'] === 'career_legends'),
        ).toEqual([])

        expect(
          nodes.some(
            (node) =>
              node['Node Type'] === 'Index Only Scan' && node['Index Name'] === 'players_career_legends_best_order',
          ),
        ).toBe(true)

        expect(nodes.filter((node) => node['Node Type'] === 'Sort')).toEqual([])
      } finally {
        await client.end()
      }
    } finally {
      await database.drop()
    }
  }, 60_000)

  test('applies only what follows production history, whatever the input order', async () => {
    const database = await createEmptyDatabase('deployed_history')

    try {
      const client = postgres(database.connectionString, { max: 1 })

      try {
        // written out in the shape production has, so a runner that expects another shape fails here
        await client`CREATE SCHEMA brawltome_migrations`

        await client`
          CREATE TABLE brawltome_migrations.history (
            ordinal integer PRIMARY KEY,
            identity text NOT NULL UNIQUE,
            predecessor text,
            checksum char(64) NOT NULL,
            applied_at timestamptz NOT NULL DEFAULT now()
          )
        `

        for (const [index, row] of deployedHistory.entries()) {
          await client`
            INSERT INTO brawltome_migrations.history (ordinal, identity, predecessor, checksum)
            VALUES (${index + 1}, ${row.identity}, ${row.predecessor}, ${row.checksum})
          `
        }

        // the history above is faked, so what a pending migration moves or alters has to exist by hand
        await client`CREATE SCHEMA refresh_operations`
        await client`CREATE SCHEMA players`
        await client`CREATE SCHEMA accounts`
        await client`CREATE SCHEMA rankings`
        await client`CREATE SCHEMA statistics`
        await client`CREATE SCHEMA clans`
        await client`CREATE TABLE clans.clans (clan_id integer PRIMARY KEY)`
        await client`CREATE TABLE accounts.users (id uuid PRIMARY KEY)`
        await client`CREATE TABLE accounts.preferences (account_id uuid PRIMARY KEY)`
        await client`CREATE TABLE players.ranked_profiles (brawlhalla_id integer PRIMARY KEY, region text)`
        await client`CREATE TABLE players.ranked_v1_pulse_state (brawlhalla_id integer PRIMARY KEY)`
        await client`CREATE TABLE players.ranked_v1_fixed_team_pulses (brawlhalla_id integer PRIMARY KEY)`

        for (const [table, ids] of [
          ['leaderboard_ranked_observations', 'brawlhalla_id integer'],
          ['leaderboard_solo_queue_observations', 'brawlhalla_id integer'],
          ['leaderboard_team_observations', 'brawlhalla_id_one integer, brawlhalla_id_two integer'],
        ]) {
          await client.unsafe(`
            CREATE TABLE players.${table} (
              ${ids}, region text, rating integer, peak_rating integer, tier text, wins integer, games integer,
              observed_at timestamptz
            )
          `)
        }

        await client`
          CREATE TABLE players.ranked_rating_history (
            id bigint, brawlhalla_id integer, rating integer, tier text, wins integer, games integer,
            recorded_at timestamptz, history_source text, legacy_source_key text
          )
        `

        await client`
          CREATE TRIGGER players_legacy_history_immutable BEFORE UPDATE ON players.ranked_rating_history
          FOR EACH ROW EXECUTE FUNCTION suppress_redundant_updates_trigger()
        `

        await client`
          CREATE TABLE refresh_operations.operations (
            id uuid PRIMARY KEY,
            kind text NOT NULL CONSTRAINT operations_kind_check CHECK (true),
            work_class text NOT NULL,
            payload jsonb NOT NULL CONSTRAINT operations_payload_by_kind CHECK (true),
            status text NOT NULL,
            created_at timestamptz NOT NULL,
            completed_at timestamptz,
            effect_operation_id uuid NOT NULL,
            origin_schedule_occurrence_id uuid
          )
        `

        await client`
          CREATE TABLE refresh_operations.schedule_occurrences (
            id uuid PRIMARY KEY,
            operation_id uuid REFERENCES refresh_operations.operations (id),
            deduplicated_to_operation_id uuid REFERENCES refresh_operations.operations (id)
          )
        `

        await client`
          CREATE TABLE refresh_operations.schedules (
            id uuid PRIMARY KEY,
            kind text NOT NULL CONSTRAINT schedules_kind_check CHECK (true),
            payload jsonb NOT NULL CONSTRAINT schedules_payload_by_kind CHECK (true)
          )
        `

        await client`
          CREATE TABLE refresh_operations.interactive_refresh_effects (
            operation_id uuid NOT NULL,
            section text NOT NULL CONSTRAINT interactive_refresh_effects_section_check CHECK (true)
          )
        `

        await client`
          CREATE TABLE refresh_operations.primary_monitoring_reconciliation (
            singleton boolean PRIMARY KEY,
            observed_at timestamptz NOT NULL
          )
        `

        for (const statement of statisticsEffectTableStubs) {
          await client.unsafe(statement)
        }

        for (const statement of statisticsCohortStubs) {
          await client.unsafe(statement)
        }

        await client.unsafe(statisticsCollectionAttemptsStub)

        await client`
          CREATE TABLE refresh_operations.leaderboard_effects (
            operation_key text PRIMARY KEY,
            operation_id uuid NOT NULL REFERENCES refresh_operations.operations (id),
            operation_kind text NOT NULL,
            lease_token bigint NOT NULL,
            created_at timestamptz NOT NULL DEFAULT clock_timestamp()
          )
        `

        await client`
          CREATE TABLE refresh_operations.leaderboard_deep_crawl_progress (
            region text PRIMARY KEY,
            window_at timestamptz NOT NULL,
            next_page integer NOT NULL,
            total_pages integer NOT NULL,
            updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
          )
        `

        await client`
          CREATE TABLE refresh_operations.leaderboard_deep_crawl_mode_progress (
            mode text NOT NULL,
            region text NOT NULL,
            window_at timestamptz NOT NULL,
            next_page integer NOT NULL,
            total_pages integer NOT NULL,
            updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
            PRIMARY KEY (mode, region)
          )
        `

        await client`
          CREATE FUNCTION refresh_operations.record_leaderboard_effect(uuid, text, text, text, bigint)
          RETURNS text LANGUAGE sql AS $$ SELECT 'stub'::text $$
        `

        await client`
          CREATE TABLE refresh_operations.proof_effects (
            operation_key text PRIMARY KEY,
            operation_id uuid NOT NULL,
            lease_token bigint NOT NULL,
            effect_value jsonb NOT NULL,
            created_at timestamptz NOT NULL DEFAULT clock_timestamp()
          )
        `

        await client`
          CREATE TABLE rankings.generations (
            id uuid PRIMARY KEY,
            operation_id uuid NOT NULL UNIQUE
          )
        `
      } finally {
        await client.end()
      }

      const deployedMigrations = orderedMigrations.slice(0, deployedHistory.length)

      expect(await migratePostgres(database.connectionString, [...deployedMigrations].reverse())).toBe(0)

      const undeployedCount = orderedMigrations.length - deployedHistory.length

      expect(await migratePostgres(database.connectionString, [...orderedMigrations].reverse())).toBe(undeployedCount)
    } finally {
      await database.drop()
    }
  })

  test('serializes fresh runners, applies once, reruns as a no-op, and rolls back failures', async () => {
    const database = await createEmptyDatabase('migrations')

    try {
      const applications = await Promise.all([
        migratePostgres(database.connectionString, orderedMigrations),
        migratePostgres(database.connectionString, orderedMigrations),
      ])

      expect(applications.sort((left, right) => left - right)).toEqual([0, orderedMigrations.length])
      expect(await migratePostgres(database.connectionString, orderedMigrations)).toBe(0)

      const failingSql = 'CREATE TABLE players.rollback_probe (id integer); SELECT * FROM players.missing_table;'

      const failingMigration: Migration = {
        identity: 'players/0021',
        predecessor: 'players/0020',
        checksum: checksumSql(failingSql),
        sql: failingSql,
      }

      await expect(
        migratePostgres(database.connectionString, [...orderedMigrations, failingMigration]),
      ).rejects.toThrow()

      const client = postgres(database.connectionString, { max: 1 })

      try {
        const history = await client<Array<{ identity: string; checksum: string }>>`
          SELECT identity, checksum
          FROM brawltome_migrations.history
          ORDER BY ordinal
        `

        const [schema] = await client<Array<{ exists: boolean }>>`
          SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'players') AS exists
        `

        const [refreshOperationsSchema] = await client<Array<{ exists: boolean }>>`
          SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'queue') AS exists
        `

        const [requestAdmissionSchema] = await client<Array<{ exists: boolean }>>`
          SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'request_admission') AS exists
        `

        const [clansSchema] = await client<Array<{ exists: boolean }>>`
          SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'clans') AS exists
        `

        const [playerRefreshEffects] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.interactive_refresh_effects')::text AS table_name
        `

        const [rankedProfiles] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.ranked_profiles')::text AS table_name
        `

        const [rankedSoloQueue] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.ranked_solo_queue')::text AS table_name
        `

        const [careerProfiles] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.career_profiles')::text AS table_name
        `

        const [rankedPulseState] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.ranked_v1_pulse_state')::text AS table_name
        `

        const [rankedFixedTeamPulses] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.ranked_v1_fixed_team_pulses')::text AS table_name
        `

        const [activeLeaseFence] = await client<Array<{ function_name: string | null }>>`
          SELECT to_regprocedure(
            'queue.acquire_active_lease(uuid,text,bigint)'
          )::text AS function_name
        `

        const [interactiveSectionFence] = await client<Array<{ function_name: string | null }>>`
          SELECT to_regprocedure(
            'queue.commit_interactive_section_if_owned(uuid,text,bigint,text)'
          )::text AS function_name
        `

        const [statisticsEffectFence] = await client<Array<{ function_name: string | null }>>`
          SELECT to_regprocedure(
            'statistics.record_statistics_collection_effect(uuid,text,text,text,bigint)'
          )::text AS function_name
        `

        const [rollbackProbe] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.rollback_probe')::text AS table_name
        `

        expect(history.map(({ identity, checksum }) => ({ identity, checksum: checksum.trim() }))).toEqual(
          orderedMigrations.map(({ identity, checksum }) => ({ identity, checksum })),
        )

        expect(schema.exists).toBe(true)
        expect(refreshOperationsSchema.exists).toBe(true)
        expect(requestAdmissionSchema.exists).toBe(true)
        expect(clansSchema.exists).toBe(true)
        expect(playerRefreshEffects.table_name).toBe('players.interactive_refresh_effects')
        expect(rankedProfiles.table_name).toBe('players.ranked_profiles')
        expect(rankedSoloQueue.table_name).toBe('players.ranked_solo_queue')
        expect(careerProfiles.table_name).toBe('players.career_profiles')
        expect(rankedPulseState.table_name).toBeNull()
        expect(rankedFixedTeamPulses.table_name).toBeNull()
        expect(activeLeaseFence.function_name).toContain('acquire_active_lease')
        expect(interactiveSectionFence.function_name).toContain('commit_interactive_section_if_owned')
        expect(statisticsEffectFence.function_name).toContain('record_statistics_collection_effect')
        expect(rollbackProbe.table_name).toBeNull()
      } finally {
        await client.end()
      }
    } finally {
      await database.drop()
    }
  }, 30_000)
})
