import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { ClanProjectionSource } from '@brawltome/discovery'
import { createPostgresDiscovery, discoveryModule } from '@brawltome/discovery'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { captureStatements, createTestDatabase, genericPlanNodes } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { searchClans } from '../db/search-clans'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({
    label: 'discovery_cross_kind_search',
    modules: [queueModule, discoveryModule],
  })
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

const player = (brawlhallaId: number, name: string) => ({
  brawlhallaId,
  name,
  region: null,
  rating: 2000,
  viewCount: 10,
  bestLegendNameKey: null,
  aliases: [],
})

const clan = (clanId: number, clanName: string, clanXp: string, memberCount = 0) => ({
  clanId,
  clanName,
  clanXp,
  memberCount,
})

describe('Discovery cross-kind search', () => {
  test('returns type-distinct overlapping identities and ranks clans by exactness, numeric XP, then stable identity', async () => {
    const discovery = createPostgresDiscovery(database)

    await discovery.rebuildPlayers({ sourceVersion: 1, facts: [player(42, 'Shared Prefix')] })

    await discovery.rebuildClans({
      sourceVersion: 1,
      pendingEventCount: 0,
      oldestPendingAt: null,
      facts: [
        clan(42, 'Shared', '10', 2),
        clan(9, 'Shared', '900719925474099312345', 3),
        clan(7, 'Shared Prefix', '999999999999999999999', 4),
        clan(5, 'Shared', '900719925474099312345', 5),
        clan(11, 'Shared Two', '999999999999999999999', 6),
        clan(13, 'Shared Three', '999999999999999999999', 7),
        clan(15, 'Shared Four', '999999999999999999999', 8),
      ],
    })

    const result = await discovery.search('  SHARED  ')

    expect(result.players).toEqual([expect.objectContaining({ brawlhallaId: 42, name: 'Shared Prefix' })])

    expect(result.clans).toEqual([
      { clanId: 5, clanName: 'Shared', clanXp: '900719925474099312345', memberCount: 5 },
      { clanId: 9, clanName: 'Shared', clanXp: '900719925474099312345', memberCount: 3 },
      { clanId: 42, clanName: 'Shared', clanXp: '10', memberCount: 2 },
      { clanId: 7, clanName: 'Shared Prefix', clanXp: '999999999999999999999', memberCount: 4 },
      { clanId: 11, clanName: 'Shared Two', clanXp: '999999999999999999999', memberCount: 6 },
    ])

    expect(result.clans).toHaveLength(5)
  })

  test('concurrent Clan reconciliation and delivery converge on the same current owner fact', async () => {
    const discovery = createPostgresDiscovery(database)
    const currentFact = clan(42, 'Concurrent Current', '12345678901234567890', 9)
    const eventId = randomUUID()
    const acknowledged: string[] = []

    const source: ClanProjectionSource = {
      pendingEvents: async () => [{ eventId, clanId: 42, sourceVersion: 5, fact: currentFact }],
      acknowledgeEvents: async (eventIds) => {
        acknowledged.push(...eventIds)
      },
      snapshot: async () => ({
        sourceVersion: 5,
        pendingEventCount: 1,
        oldestPendingAt: new Date('2024-01-01T00:00:00.000Z'),
        facts: [currentFact],
      }),
      lag: async () => 1,
    }

    await Promise.all([discovery.deliverPendingClans(source, 100), discovery.reconcileClans(source)])
    expect(acknowledged).toEqual([eventId])

    expect((await discovery.search('concurrent')).clans).toEqual([
      { clanId: 42, clanName: 'Concurrent Current', clanXp: '12345678901234567890', memberCount: 9 },
    ])
  })

  test('finds clan names by the prefix index on the generic plan', async () => {
    await database.sql`
      INSERT INTO discovery.terms
        (entity_kind, generation_id, entity_id, term_kind, display_term, normalized_term,
         canonical_name, clan_xp, member_count)
      SELECT 'clan', generation_id, 100000 + value, 'canonical',
             'Noise Clan ' || value, 'noise clan ' || lpad(value::text, 6, '0'), 'Noise Clan ' || value, value, 0
      FROM discovery.generations, generate_series(1, 15000) AS value
      WHERE entity_kind = 'clan' AND active
    `

    await database.sql`ANALYZE discovery.terms`

    const [statement, ...others] = await captureStatements(database.connectionString, (client) =>
      searchClans(client.sql, 'shared'),
    )

    expect(others).toEqual([])
    const nodes = await genericPlanNodes(database.sql, statement)

    expect(nodes.flatMap((node) => node['Index Name'] ?? [])).toContain('discovery_terms_prefix')
    expect(nodes.filter((node) => node['Node Type'] === 'Seq Scan' && node['Relation Name'] === 'terms')).toEqual([])
  })
})
