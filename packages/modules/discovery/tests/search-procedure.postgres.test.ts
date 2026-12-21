import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createPostgresDiscovery, discoveryModule } from '@brawltome/discovery'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { createTelemetry } from '@brawltome/telemetry'
import { call } from '@orpc/server'
import { createDiscoveryProcedures } from '../api/procedures'

const internalCaller = { context: { isInternalCaller: true } }
const outsideCaller = { context: { isInternalCaller: false } }

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'discovery_search_procedure', modules: [queueModule, discoveryModule] })

  const discovery = createPostgresDiscovery(database)

  await discovery.rebuildPlayers({
    sourceVersion: 1,
    facts: [
      {
        brawlhallaId: 301,
        name: 'Renamed',
        region: 'EU',
        rating: 2100,
        viewCount: 7,
        bestLegendNameKey: 'bodvar',
        aliases: ['Comet'],
      },
      {
        brawlhallaId: 302,
        name: 'Comet Two',
        region: 'US-E',
        rating: 1500,
        viewCount: 3,
        bestLegendNameKey: null,
        aliases: [],
      },
    ],
  })

  await discovery.rebuildClans({
    sourceVersion: 1,
    facts: [{ clanId: 401, clanName: 'Comet Guild', clanXp: '900719925474099312345', memberCount: 12 }],
  })
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

describe('discovery.search', () => {
  test('returns the players and guilds the search panel shows, current names first', async () => {
    const { search } = createDiscoveryProcedures({ database, logger: silentLogger, discovery: { metrics: null } })

    expect(await call(search, { query: 'comet' }, internalCaller)).toEqual({
      players: [
        {
          brawlhallaId: 302,
          name: 'Comet Two',
          region: 'US-E',
          rating: 1500,
          viewCount: 3,
          bestLegendNameKey: null,
          matchedAlias: null,
        },
        {
          brawlhallaId: 301,
          name: 'Renamed',
          region: 'EU',
          rating: 2100,
          viewCount: 7,
          bestLegendNameKey: 'bodvar',
          matchedAlias: 'Comet',
        },
      ],
      clans: [{ clanId: 401, clanName: 'Comet Guild', clanXp: '900719925474099312345', memberCount: 12 }],
    })
  })

  test('counts each search as a hit or a miss', async () => {
    const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })

    const { search } = createDiscoveryProcedures({
      database,
      logger: silentLogger,
      discovery: { metrics: telemetry.metrics },
    })

    await call(search, { query: 'nobody' }, internalCaller)
    await call(search, { query: 'comet' }, internalCaller)
    await call(search, { query: 'renamed' }, internalCaller)

    const counter = telemetry.metrics.snapshot().find(({ name }) => name === 'search_requests_total')
    const counts = Object.fromEntries((counter?.series ?? []).map(({ labels, value }) => [labels.outcome, value]))

    expect(counts).toEqual({ hit: 2, miss: 1 })
  })

  test('answers the search when the count fails', async () => {
    const metrics = {
      add: () => {
        throw new Error('metrics unavailable')
      },
    }

    const { search } = createDiscoveryProcedures({ database, logger: silentLogger, discovery: { metrics } })

    expect(await call(search, { query: 'comet guild' }, internalCaller)).toMatchObject({
      clans: [{ clanId: 401 }],
    })
  })

  test('rejects callers from outside', async () => {
    const { search } = createDiscoveryProcedures({ database, logger: silentLogger, discovery: { metrics: null } })

    await expect(call(search, { query: 'comet' }, outsideCaller)).rejects.toThrow()
  })

  test('is served under the discovery module', () => {
    expect(discoveryModule.name).toBe('discovery')

    expect(
      Object.keys(discoveryModule.routes({ database, logger: silentLogger, discovery: { metrics: null } })),
    ).toEqual(['search'])
  })
})
