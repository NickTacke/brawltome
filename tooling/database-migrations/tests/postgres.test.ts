import { describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { accountsModule } from '@brawltome/accounts'
import { clanModule } from '@brawltome/clan'
import { discoveryModule } from '@brawltome/discovery'
import type { Migration } from '@brawltome/foundation'
import { checksumSql, deployedOrder, migratePostgres } from '@brawltome/foundation/migrations'
import { playerModule } from '@brawltome/player'
import { queueModule } from '@brawltome/queue'
import { rankingModule } from '@brawltome/ranking'
import { replaysModule } from '@brawltome/replays'
import { requestAdmissionModule } from '@brawltome/request-admission'
import { statisticsModule } from '@brawltome/statistics'
import postgres from 'postgres'
import { orderedMigrations } from '../src/inventories'
import { replayAnalysisModule } from '../src/replay-analysis'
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

const deployedGlobalHistory = [
  ['players/0001', '9fff6573583618708c9c931a59389543124d9848ac747012682ea278eda23bc4'],
  ['players/0002', 'fc28d5cfebc3578e98941194f7d3a82f49acb66048c522c60579bc5952b8d813'],
  ['players/0003', 'dfad48739d880c7e48b92d47968549ffa18800969d64709b4700e1a1bddf870c'],
  ['refresh-operations/0001', '1f32e6322472955d54595762e3089c9adb07ec0727270cbbdd0c5feb5404e4f2'],
  ['refresh-operations/0002', 'eeb157f26cb2e5a263953f7405ff908beaa65b3dd368a73d4b480e822b3a3dbd'],
  ['refresh-operations/0003', '4f5d57a9827939268a0bea1574e9724cc37e93904582288afdfd7d862e639cf2'],
  ['refresh-operations/0004', '34ab6f76aa894f80e8f9316742b6c8a23e44f816768e5967c887817dc1a8c7bc'],
  ['refresh-operations/0005', 'cc91f02a20ef0e3489a981552e71c01aedbbe19c7facf24e3c420d4ab2622abb'],
  ['refresh-operations/0006', '9cedc673d6c7508bcb157585e05c7f74854f26b7527f78f1fb58cc72346d7b23'],
  ['request-admission/0001', 'c5a231d4c495e6fd0077527ca681fc0b9d87acc19ee775b141f6dace81783fff'],
  ['request-admission/0002', 'dc0ce038a0793f9f61a08f3fd6faba4385a3721910798ec266cc7a94b7666e37'],
  ['accounts/0001', '35221acf208c770f80f551d62a6c7698e4a3c03fb4aa5c87b83ab9c442232354'],
  ['accounts/0002', '0267bc15fea9cf27bf8d08434e9c7cb3f8c054beb9274619a770236f116bf99c'],
  ['rankings/0001', 'd3c91ddf8a99e6a5a39b88eaad3813f9e65c693346fe1bf054b5fe6f4901b701'],
  ['clans/0001', 'f258dd4e3e46c8bcaa917f3f42a3d4a9925963374453e7c7c7b70565ea502700'],
  ['refresh-operations/0007', '7e8aafa5721bef24c28a00dfcee3d39d6cc90aecbdc77abf70401cb5cb8cf6e7'],
  ['refresh-operations/0008', '4155f341183e7f277b73a12a38eb24b219193a634cb253b583faf875c0c7a282'],
  ['accounts/0003', '3b6a89bd5b60420ac04471559c2b8a8e27495b52135e176438910de3611696a3'],
  ['refresh-operations/0009', '8c91d27975f4f672485a354c6486980f5aaac597ef9d29662b7b9476d6b3dc60'],
  ['rankings/0002', 'ad02e3418fd523a88541aec0c6b1d0c1c38f87b3c4a20bd76f5dfb64e3bbb9bd'],
  ['players/0004', '52476706ae067d30e57b1b33beb80254b511adbffb1b4f7c74d1371f5931df7c'],
  ['players/0005', '4d2f348303b8be6e467479c9f4cbb00bdbb343f643c04ae408fd218fdfa9e1c4'],
  ['refresh-operations/0010', '951803dec9356108ebc1f786b55816a1baa10f118c4dc014b45ccd49f7c3dfbd'],
  ['discovery/0001', 'c3b9e880208831ee1be1fe8a27c733f0ec17e4df03435e39d811d264e9b51707'],
  ['accounts/0004', 'fb0dd41d2bb7175980963b13c4e809617cdd267dfe72170df594665ced443f33'],
] as const

const deployedPulseGlobalHistory = [
  ...deployedGlobalHistory,
  ['players/0006', '8416e791b342e49758d657379e2943e08b55d3d3295652ea3175908fa5eb81d6'],
  ['refresh-operations/0011', '538e16caf6c1ae189d2610648055c26964f153d66c4d2502611848fdfeaf7443'],
] as const

const deployedMonitoringGlobalHistory = [
  ...deployedPulseGlobalHistory,
  ['refresh-operations/0012', '46b5a4dcb1b6f5b324492bf46f06338febdc6956497fbd796309b161c205d15b'],
] as const

const deployedPrePlayersImportGlobalHistory = [
  ...deployedMonitoringGlobalHistory,
  ['clans/0002', 'a2a148ba624a2b44f8efbebc8fd6026ef5e6fabbce7870acab7acb43e6353037'],
  ['discovery/0002', '4c220d9f563c8164f4d4a38c2eb910f554a050eac2f11fc7222b24da33c45a42'],
  ['refresh-operations/0013', '690956f941c78e993df758033df5574b06ba89ada6ff6e2f499ef804b5207c00'],
  ['statistics/0001', '3eaeb7aeeffdcd02b673cc8ec595f7008be756d330db0aaf4427ebb3511c4298'],
  ['refresh-operations/0014', '362cad045add7a167396a82fb703ddf45fb8de7ee1c3f641cdf2b887c72fe6b1'],
  ['accounts/0005', '979f9c419e6d6ec189ad92c7cf1385002fd30584285aab2220fd42560ef8c8c5'],
] as const

// each test builds its own database: they check what migratePostgres applies, often to a partial history
describe.skipIf(!connectionString)('PostgreSQL migration runner', () => {
  test('every module keeps its deployed migrations first and in their deployed order', () => {
    const inventories = [
      accountsModule.migrations,
      playerModule.migrations,
      clanModule.migrations,
      rankingModule.migrations,
      discoveryModule.migrations,
      queueModule.migrations,
      statisticsModule.migrations,
      requestAdmissionModule.migrations,
      replayAnalysisModule.migrations,
      replaysModule.migrations,
    ]

    for (const inventory of inventories) {
      const identities = inventory.map(({ identity }): string => identity)
      const deployedIdentities = deployedOrder.filter((identity) => identities.includes(identity))

      expect(identities.slice(0, deployedIdentities.length)).toEqual(deployedIdentities)
    }
  })

  test('preserves the complete pre-Clans global history as an applied prefix', async () => {
    const oldGlobalInventory = [
      ...playerModule.migrations.slice(0, 3),
      ...queueModule.migrations.slice(0, 6),
      ...requestAdmissionModule.migrations.slice(0, 2),
      ...accountsModule.migrations.slice(0, 2),
      rankingModule.migrations[0],
    ]

    expect(orderedMigrations.slice(0, oldGlobalInventory.length)).toEqual(oldGlobalInventory)

    expect(orderedMigrations.slice(oldGlobalInventory.length, deployedOrder.length)).toEqual([
      clanModule.migrations[0],
      queueModule.migrations[6],
      queueModule.migrations[7],
      accountsModule.migrations[2],
      queueModule.migrations[8],
      rankingModule.migrations[1],
      playerModule.migrations[3],
      playerModule.migrations[4],
      queueModule.migrations[9],
      discoveryModule.migrations[0],
      accountsModule.migrations[3],
      playerModule.migrations[5],
      queueModule.migrations[10],
      queueModule.migrations[11],
      clanModule.migrations[1],
      discoveryModule.migrations[1],
      queueModule.migrations[12],
      statisticsModule.migrations[0],
      queueModule.migrations[13],
      accountsModule.migrations[4],
      playerModule.migrations[6],
      statisticsModule.migrations[1],
      queueModule.migrations[14],
      clanModule.migrations[2],
      rankingModule.migrations[2],
      accountsModule.migrations[5],
      statisticsModule.migrations[2],
      queueModule.migrations[15],
      statisticsModule.migrations[3],
      requestAdmissionModule.migrations[2],
      discoveryModule.migrations[2],
      accountsModule.migrations[6],
      rankingModule.migrations[3],
      rankingModule.migrations[4],
      playerModule.migrations[7],
      rankingModule.migrations[5],
      playerModule.migrations[8],
      playerModule.migrations[9],
      clanModule.migrations[3],
      playerModule.migrations[10],
      playerModule.migrations[11],
      playerModule.migrations[12],
      replayAnalysisModule.migrations[0],
      accountsModule.migrations[7],
      accountsModule.migrations[8],
      rankingModule.migrations[6],
      rankingModule.migrations[7],
      playerModule.migrations[13],
      playerModule.migrations[14],
      queueModule.migrations[16],
      rankingModule.migrations[8],
      queueModule.migrations[17],
      queueModule.migrations[18],
      playerModule.migrations[15],
      rankingModule.migrations[9],
      rankingModule.migrations[10],
      rankingModule.migrations[11],
      playerModule.migrations[16],
      queueModule.migrations[19],
      queueModule.migrations[20],
      queueModule.migrations[21],
      queueModule.migrations[22],
      playerModule.migrations[17],
      queueModule.migrations[23],
      queueModule.migrations[24],
      playerModule.migrations[18],
      playerModule.migrations[19],
      queueModule.migrations[25],
      discoveryModule.migrations[3],
      discoveryModule.migrations[4],
    ])

    const databaseName = `brawltome_clan_prefix_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      expect(await migratePostgres(databaseUrl.toString(), oldGlobalInventory)).toBe(oldGlobalInventory.length)

      expect(await migratePostgres(databaseUrl.toString(), orderedMigrations)).toBe(
        orderedMigrations.length - oldGlobalInventory.length,
      )
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  }, 15_000)

  test('preserves the fixed 34-row pre-Players-import history and appends later migrations', async () => {
    expect(
      orderedMigrations
        .slice(0, deployedPrePlayersImportGlobalHistory.length)
        .map(({ identity, checksum }) => [identity, checksum]),
    ).toEqual(deployedPrePlayersImportGlobalHistory.map((entry) => [...entry]))

    const oldGlobalInventory = orderedMigrations.slice(0, deployedPrePlayersImportGlobalHistory.length)

    expect(deployedGlobalHistory).toHaveLength(25)
    expect(deployedPulseGlobalHistory).toHaveLength(27)
    expect(deployedMonitoringGlobalHistory).toHaveLength(28)
    expect(deployedPrePlayersImportGlobalHistory).toHaveLength(34)
    expect(deployedOrder).toHaveLength(84)

    expect(orderedMigrations.slice(deployedPrePlayersImportGlobalHistory.length, deployedOrder.length)).toEqual([
      playerModule.migrations[6],
      statisticsModule.migrations[1],
      queueModule.migrations[14],
      clanModule.migrations[2],
      rankingModule.migrations[2],
      accountsModule.migrations[5],
      statisticsModule.migrations[2],
      queueModule.migrations[15],
      statisticsModule.migrations[3],
      requestAdmissionModule.migrations[2],
      discoveryModule.migrations[2],
      accountsModule.migrations[6],
      rankingModule.migrations[3],
      rankingModule.migrations[4],
      playerModule.migrations[7],
      rankingModule.migrations[5],
      playerModule.migrations[8],
      playerModule.migrations[9],
      clanModule.migrations[3],
      playerModule.migrations[10],
      playerModule.migrations[11],
      playerModule.migrations[12],
      replayAnalysisModule.migrations[0],
      accountsModule.migrations[7],
      accountsModule.migrations[8],
      rankingModule.migrations[6],
      rankingModule.migrations[7],
      playerModule.migrations[13],
      playerModule.migrations[14],
      queueModule.migrations[16],
      rankingModule.migrations[8],
      queueModule.migrations[17],
      queueModule.migrations[18],
      playerModule.migrations[15],
      rankingModule.migrations[9],
      rankingModule.migrations[10],
      rankingModule.migrations[11],
      playerModule.migrations[16],
      queueModule.migrations[19],
      queueModule.migrations[20],
      queueModule.migrations[21],
      queueModule.migrations[22],
      playerModule.migrations[17],
      queueModule.migrations[23],
      queueModule.migrations[24],
      playerModule.migrations[18],
      playerModule.migrations[19],
      queueModule.migrations[25],
      discoveryModule.migrations[3],
      discoveryModule.migrations[4],
    ])

    const databaseName = `brawltome_deployed_prefix_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      expect(await migratePostgres(databaseUrl.toString(), oldGlobalInventory)).toBe(oldGlobalInventory.length)

      expect(await migratePostgres(databaseUrl.toString(), orderedMigrations)).toBe(
        orderedMigrations.length - oldGlobalInventory.length,
      )
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  }, 15_000)

  test('appends canonical ranked, career, discovery, and pulse state after the applied Players prefix', async () => {
    const databaseName = `brawltome_player_prefix_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      // the migrations that move tables out of the queue need its migrations too, and this test loads only Players,
      // so it stops before the first of them: every later migration is built on it
      const firstNeedingQueue = playerModule.migrations.findIndex((migration: Migration) => migration.requires?.length)
      const playerMigrations = playerModule.migrations.slice(0, firstNeedingQueue)

      expect(await migratePostgres(databaseUrl.toString(), playerMigrations.slice(0, 2))).toBe(2)

      expect(await migratePostgres(databaseUrl.toString(), playerMigrations)).toBe(playerMigrations.length - 2)

      const client = postgres(databaseUrl.toString(), { max: 1 })

      try {
        const [rankedProfiles] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.ranked_profiles')::text AS table_name
        `

        const [careerProfiles] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.career_profiles')::text AS table_name
        `

        const [rankedPulseState] = await client<Array<{ table_name: string | null }>>`
          SELECT to_regclass('players.ranked_v1_pulse_state')::text AS table_name
        `

        expect(rankedProfiles.table_name).toBe('players.ranked_profiles')
        expect(careerProfiles.table_name).toBe('players.career_profiles')
        expect(rankedPulseState.table_name).toBe('players.ranked_v1_pulse_state')
      } finally {
        await client.end()
      }
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  })

  test('reconciles only evidenced mojibake career names and enqueues affected player facts idempotently', async () => {
    const databaseName = `bt_player_names_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      const prefix = playerModule.migrations.slice(0, 10)

      expect(await migratePostgres(databaseUrl.toString(), prefix)).toBe(prefix.length)
      const client = postgres(databaseUrl.toString(), { max: 1 })

      try {
        await client`
          INSERT INTO players.career_profiles
            (brawlhalla_id, player_name, checked_at, last_success_at, xp, level, xp_percentage,
             games, wins, match_time, damage_bomb, damage_mine, damage_spikeball, damage_sidekick,
             snowball_hits, bomb_kos, mine_kos, spikeball_kos, sidekick_kos, snowball_kos)
          SELECT seed.brawlhalla_id, seed.player_name, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z',
                 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
          FROM (VALUES
            (1001, 'MÃ¼ller'),
            (1002, 'Ã©'),
            (1003, 'MÃ\u0083Â¼ller')
          ) AS seed(brawlhalla_id, player_name)
        `

        await client`
          INSERT INTO players.legacy_profile_discovery
            (brawlhalla_id, player_name, rating, best_legend, observed_at, archive_checksum)
          VALUES
            (1001, 'Müller', NULL, NULL, '2025-01-01T00:00:00Z', ${'0'.repeat(64)}),
            (1003, 'MÃ¼ller', NULL, NULL, '2025-01-01T00:00:00Z', ${'2'.repeat(64)}),
            (2002, 'é', NULL, NULL, '2025-01-01T00:00:00Z', ${'3'.repeat(64)})
        `

        await client`
          INSERT INTO players.discovery_aliases
            (brawlhalla_id, normalized_alias, display_alias, observed_at)
          VALUES (1001, 'mã¼ller', 'MÃ¼ller', '2025-01-01T00:00:00Z')
        `

        await client`DELETE FROM players.discovery_outbox`

        const [baseline] = await client<Array<{ source_version: string }>>`
          SELECT source_version FROM players.discovery_state WHERE singleton
        `

        expect(await migratePostgres(databaseUrl.toString(), playerModule.migrations.slice(0, 11))).toBe(1)

        const careers = await client<Array<{ brawlhalla_id: number; player_name: string; last_success_at: string }>>`
          SELECT brawlhalla_id, player_name, last_success_at::text
          FROM players.career_profiles ORDER BY brawlhalla_id
        `

        expect([...careers]).toEqual([
          { brawlhalla_id: 1001, player_name: 'Müller', last_success_at: '2026-01-01 00:00:00+00' },
          { brawlhalla_id: 1002, player_name: 'Ã©', last_success_at: '2026-01-01 00:00:00+00' },
          { brawlhalla_id: 1003, player_name: 'MÃ\u0083Â¼ller', last_success_at: '2026-01-01 00:00:00+00' },
        ])

        const aliases = await client`SELECT * FROM players.discovery_aliases`

        expect([...aliases]).toEqual([])

        const outbox = await client<Array<{ brawlhalla_id: number; source_version: string }>>`
          SELECT brawlhalla_id, source_version FROM players.discovery_outbox ORDER BY brawlhalla_id
        `

        expect(outbox.map(({ brawlhalla_id }) => brawlhalla_id)).toEqual([1001])

        expect(new Set(outbox.map(({ source_version }) => source_version))).toEqual(
          new Set([(Number(baseline.source_version) + 1).toString()]),
        )

        const [before] = await client<Array<{ event_count: number; source_version: string }>>`
          SELECT (SELECT count(*)::integer FROM players.discovery_outbox) AS event_count, source_version
          FROM players.discovery_state WHERE singleton
        `

        await client.unsafe(playerModule.migrations[10].sql)

        const [after] = await client<Array<{ event_count: number; source_version: string }>>`
          SELECT (SELECT count(*)::integer FROM players.discovery_outbox) AS event_count, source_version
          FROM players.discovery_state WHERE singleton
        `

        expect(after).toEqual(before)
      } finally {
        await client.end()
      }
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  }, 15_000)

  test('appends interactive, leaderboard, lease-fence, clan, and dead-letter migrations after a scheduling prefix', async () => {
    const databaseName = `brawltome_migration_prefix_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      expect(await migratePostgres(databaseUrl.toString(), queueModule.migrations.slice(0, 2))).toBe(2)

      expect(await migratePostgres(databaseUrl.toString(), queueModule.migrations)).toBe(
        queueModule.migrations.length - 2,
      )

      const client = postgres(databaseUrl.toString(), { max: 1 })

      try {
        const history = await client<Array<{ identity: string }>>`
          SELECT identity FROM brawltome_migrations.history ORDER BY ordinal
        `

        expect(history.map(({ identity }) => identity)).toEqual(queueModule.migrations.map(({ identity }) => identity))
      } finally {
        await client.end()
      }
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  })

  test('backfills active player resource identity when adding Primary monitoring', async () => {
    const databaseName = `bt_primary_upgrade_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      expect(await migratePostgres(databaseUrl.toString(), queueModule.migrations.slice(0, 11))).toBe(11)
      const client = postgres(databaseUrl.toString(), { max: 1 })

      try {
        const operationIds = [randomUUID(), randomUUID()]

        for (const [index, operationId] of operationIds.entries()) {
          await client`
            INSERT INTO refresh_operations.operations
              (id, effect_operation_id, kind, dedupe_key, operation_key, work_class, payload, provenance,
               status, max_attempts, reservation_token, reservation_expires_at)
            VALUES
              (${operationId}, ${operationId}, 'interactive-player-refresh', ${`legacy-dedupe-${index}`},
               ${`legacy-operation-${index}`}, 'interactive',
               ${client.json({ brawlhallaId: 42, staleSections: ['ranked', 'stats'] })},
               ${client.json({ source: 'migration-test' })}, 'awaiting_admission', 3, ${randomUUID()},
               clock_timestamp() + interval '1 minute')
          `
        }

        expect(await migratePostgres(databaseUrl.toString(), queueModule.migrations)).toBe(
          queueModule.migrations.length - 11,
        )

        const operations = await client<Array<{ resource_key: string; status: string; error_code: string | null }>>`
          SELECT resource_key, status, last_error->>'code' AS error_code
          FROM queue.operations
          WHERE id IN ${client(operationIds)}
          ORDER BY status
        `

        expect(
          operations.map(({ resource_key, status, error_code }) => ({ resource_key, status, error_code })),
        ).toEqual([
          { resource_key: 'player:42', status: 'awaiting_admission', error_code: null },
          { resource_key: 'player:42', status: 'dead_letter', error_code: 'superseded_player_refresh' },
        ])
      } finally {
        await client.end()
      }
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  }, 15_000)

  test('appends the active lease fence after an applied leaderboard prefix', async () => {
    const databaseName = `brawltome_lease_fence_prefix_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      expect(await migratePostgres(databaseUrl.toString(), queueModule.migrations.slice(0, 5))).toBe(5)
      expect(await migratePostgres(databaseUrl.toString(), queueModule.migrations.slice(0, 6))).toBe(1)
      const client = postgres(databaseUrl.toString(), { max: 1 })

      try {
        const [activeLeaseFence] = await client<Array<{ function_name: string | null }>>`
          SELECT to_regprocedure(
            'refresh_operations.acquire_active_lease(uuid,text,bigint)'
          )::text AS function_name
        `

        const [interactiveSectionFence] = await client<Array<{ function_name: string | null }>>`
          SELECT to_regprocedure(
            'refresh_operations.commit_interactive_section_if_owned(uuid,text,bigint,text)'
          )::text AS function_name
        `

        expect(activeLeaseFence.function_name).toContain('acquire_active_lease')
        expect(interactiveSectionFence.function_name).toContain('commit_interactive_section_if_owned')
      } finally {
        await client.end()
      }
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  })

  test('drops redundant snapshot row indexes while keeping the standing uniqueness constraint', async () => {
    const databaseName = `brawltome_ranking_indexes_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      expect(await migratePostgres(databaseUrl.toString(), rankingModule.migrations.slice(0, 6))).toBe(6)
      const client = postgres(databaseUrl.toString(), { max: 1 })

      try {
        const snapshotRowIndexes = async () =>
          (
            await client<Array<{ indexname: string }>>`
              SELECT indexname FROM pg_indexes
              WHERE schemaname = 'rankings' AND tablename = 'snapshot_rows'
              ORDER BY indexname
            `
          ).map(({ indexname }) => indexname)

        expect(await snapshotRowIndexes()).toEqual([
          'rankings_snapshot_rows_mode_standing',
          'rankings_snapshot_rows_standing',
          'snapshot_rows_pkey',
          'snapshot_rows_snapshot_id_standing_key',
          'snapshot_rows_snapshot_identity_key',
        ])

        expect(await migratePostgres(databaseUrl.toString(), rankingModule.migrations.slice(0, 8))).toBe(2)

        expect(await snapshotRowIndexes()).toEqual([
          'snapshot_rows_pkey',
          'snapshot_rows_snapshot_id_standing_key',
          'snapshot_rows_snapshot_identity_key',
        ])

        const [standingConstraint] = await client<Array<{ definition: string }>>`
          SELECT pg_get_constraintdef(oid) AS definition
          FROM pg_constraint
          WHERE conrelid = 'rankings.snapshot_rows'::regclass
            AND conname = 'snapshot_rows_snapshot_id_standing_key'
        `

        expect(standingConstraint.definition).toBe('UNIQUE (snapshot_id, standing)')
      } finally {
        await client.end()
      }
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  })

  test('indexes career legends in best-legend order and lets the discovery facts query use it', async () => {
    const databaseName = `brawltome_legends_index_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      expect(await migratePostgres(databaseUrl.toString(), orderedMigrations)).toBe(orderedMigrations.length)
      const client = postgres(databaseUrl.toString(), { max: 1 })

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
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  }, 60_000)

  test('applies only what follows production history, whatever the input order', async () => {
    const databaseName = `brawltome_deployed_history_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      const client = postgres(databaseUrl.toString(), { max: 1 })

      try {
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
            brawlhalla_id integer, rating integer, games integer, history_source text, legacy_source_key text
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

      expect(await migratePostgres(databaseUrl.toString(), [...deployedMigrations].reverse())).toBe(0)

      const undeployedCount = orderedMigrations.length - deployedHistory.length

      expect(await migratePostgres(databaseUrl.toString(), [...orderedMigrations].reverse())).toBe(undeployedCount)
    } finally {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  })

  test('serializes fresh runners, applies once, reruns as a no-op, and rolls back failures', async () => {
    const databaseName = `brawltome_migrations_${process.pid}_${randomUUID().replaceAll('-', '')}`
    const adminUrl = new URL(connectionString as string)

    adminUrl.pathname = '/postgres'
    const databaseUrl = new URL(connectionString as string)

    databaseUrl.pathname = `/${databaseName}`
    const admin = postgres(adminUrl.toString(), { max: 1 })

    await admin.unsafe(`CREATE DATABASE "${databaseName}"`)
    try {
      const applications = await Promise.all([
        migratePostgres(databaseUrl.toString(), orderedMigrations),
        migratePostgres(databaseUrl.toString(), orderedMigrations),
      ])

      expect(applications.sort((left, right) => left - right)).toEqual([0, orderedMigrations.length])
      expect(await migratePostgres(databaseUrl.toString(), orderedMigrations)).toBe(0)

      const failingSql = 'CREATE TABLE players.rollback_probe (id integer); SELECT * FROM players.missing_table;'

      const failingMigration: Migration = {
        identity: 'players/0021',
        predecessor: 'players/0020',
        checksum: checksumSql(failingSql),
        sql: failingSql,
      }

      await expect(migratePostgres(databaseUrl.toString(), [...orderedMigrations, failingMigration])).rejects.toThrow()

      const client = postgres(databaseUrl.toString(), { max: 1 })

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
      await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`)
      await admin.end()
    }
  }, 30_000)
})
