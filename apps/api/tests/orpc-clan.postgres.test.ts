import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import { clanModule } from '@brawltome/clan'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { RouterClient } from '@orpc/server'
import { Hono } from 'hono'
import { createOrpcRoutes } from '../src/orpc/mount'
import type { OrpcRouter } from '../src/orpc/router'
import { createOrpcRouter } from '../src/orpc/router'
import type { ClanScenario } from './fixtures/clans'
import {
  completeClan,
  identityOnlyClan,
  legacyClan,
  profileOnlyClan,
  seedClan,
  sparseMembersClan,
  unpublishedProfileClan,
} from './fixtures/clans'

const secret = 'orpc-clan-test-secret'
const unknownClanId = 999_999
const internalHeaders = { 'x-internal-secret': secret }
const wrongSecretHeaders = { 'x-internal-secret': `${secret}-wrong` }

const refusedCallers = [
  { caller: 'no secret', headers: {} },
  { caller: 'a wrong secret', headers: wrongSecretHeaders },
]

const storedScenarios = [completeClan, legacyClan, sparseMembersClan, profileOnlyClan]
const nullScenarios = [identityOnlyClan, unpublishedProfileClan]
const scenarios: ClanScenario[] = [...storedScenarios, ...nullScenarios]

// a member of a stored clan, a player in no clan, and a member of a clan that has no profile
const memberships = [
  { playerId: 30, membership: { clanId: 101, clanName: 'Complete Clan', tier: 5, weekRank: null } },
  { playerId: 8_888_888, membership: null },
  { playerId: 61, membership: null },
]

let database: TestDatabase
let app: Hono

beforeAll(async () => {
  database = await createTestDatabase({ label: 'orpc_clan', modules: [...apiKeysTestModules, clanModule] })

  for (const scenario of scenarios) {
    await seedClan(database, scenario.clan)
  }

  const router = createOrpcRouter(
    [clanModule],
    {
      database,
      logger: silentLogger,
      apiKeys: { admitClient: async () => ({ outcome: 'admitted' as const }), usageReaders: [] },
    },
    {},
  )

  const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })

  app = new Hono()
  app.route('/', createOrpcRoutes({ telemetry, router, internalSecret: secret }))
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

// the clan reads are internal, so callers send the secret unless a test says otherwise
function createRpcClient(headers: Record<string, string> = internalHeaders): RouterClient<OrpcRouter> {
  const link = new RPCLink({
    url: 'http://api.test/rpc',
    headers,
    fetch: async (request) => app.fetch(request),
  })

  return createORPCClient(link)
}

async function fetchJson(
  path: string,
  headers: Record<string, string> = internalHeaders,
): Promise<{ status: number; body: unknown }> {
  const response = await app.fetch(new Request(`http://api.test${path}`, { headers }))

  return { status: response.status, body: await response.json() }
}

describe('clan.byId over oRPC', () => {
  test('returns every stored clan with its members ordered by xp, then player id', async () => {
    const client = createRpcClient()

    for (const scenario of storedScenarios) {
      const rpcProfile = await client.clan.byId({ id: scenario.clan.clanId })

      expect(rpcProfile).not.toBeNull()
      expect(rpcProfile).toEqual(scenario.expected)
    }
  })

  test('returns null for a clan never stored, never fetched, or stored without a profile', async () => {
    const client = createRpcClient()

    for (const clanId of [...nullScenarios.map(({ clan }) => clan.clanId), unknownClanId]) {
      expect(await client.clan.byId({ id: clanId })).toBeNull()
    }
  })

  test('serves the same payload at GET /v1/clans/{id}', async () => {
    const answers = scenarios.map(({ clan, expected }) => ({ clanId: clan.clanId, expected }))

    for (const { clanId, expected } of [...answers, { clanId: unknownClanId, expected: null }]) {
      expect(await fetchJson(`/v1/clans/${clanId}`)).toEqual({ status: 200, body: expected })
    }
  })

  test('rejects an id the contract does not accept', async () => {
    const client = createRpcClient()

    // @ts-expect-error the typed client knows the input is a clan id
    await expect(client.clan.byId({ id: 'one' })).rejects.toMatchObject({ code: 'BAD_REQUEST', status: 400 })

    expect((await fetchJson('/v1/clans/0')).status).toBe(400)
  })
})

describe('clan.membershipByPlayerId over oRPC', () => {
  test('returns the clan of a member, and null for a player in no clan or in a clan without a profile', async () => {
    const client = createRpcClient()

    for (const { playerId, membership } of memberships) {
      expect(await client.clan.membershipByPlayerId({ id: playerId })).toEqual(membership)
    }
  })

  test('serves the same payload at GET /v1/players/{id}/clan', async () => {
    for (const { playerId, membership } of memberships) {
      expect(await fetchJson(`/v1/players/${playerId}/clan`)).toEqual({ status: 200, body: membership })
    }
  })
})

describe('clan.standingById over oRPC', () => {
  test('returns the standing of a stored clan at /rpc and at GET /v1/clans/{id}/standing', async () => {
    const client = createRpcClient()

    const topStanding = {
      guildPointsRank: 1,
      lifetimeXpRank: 1,
      lastWeekPoints: null,
      lastWeekRank: null,
      tier: 5,
      weekRank: null,
    }

    expect(await client.clan.standingById({ id: completeClan.clan.clanId })).toEqual(topStanding)

    expect(await fetchJson(`/v1/clans/${completeClan.clan.clanId}/standing`)).toEqual({
      status: 200,
      body: topStanding,
    })
  })

  test('has no guild points rank for a clan with no guild points', async () => {
    const client = createRpcClient()

    expect(await client.clan.standingById({ id: legacyClan.clan.clanId })).toEqual({
      guildPointsRank: null,
      lifetimeXpRank: 4,
      lastWeekPoints: null,
      lastWeekRank: null,
      tier: 1,
      weekRank: null,
    })
  })

  test('returns null where clan.byId returns null', async () => {
    const client = createRpcClient()

    for (const clanId of [...nullScenarios.map(({ clan }) => clan.clanId), unknownClanId]) {
      expect(await client.clan.standingById({ id: clanId })).toBeNull()
      expect(await fetchJson(`/v1/clans/${clanId}/standing`)).toEqual({ status: 200, body: null })
    }
  })

  test('rejects an id the contract does not accept', async () => {
    expect((await fetchJson('/v1/clans/0/standing')).status).toBe(400)
  })
})

describe('clan.rankedList over oRPC', () => {
  test('returns the first page at /rpc and at GET /v1/clans', async () => {
    const client = createRpcClient()
    const list = await client.clan.rankedList({ page: 1 })

    expect(list.entries[0]).toMatchObject({ rank: 1, clanId: completeClan.clan.clanId })
    expect(list.totalRows).toBe(storedScenarios.length)
    expect(await fetchJson('/v1/clans?page=1')).toEqual({ status: 200, body: list })
  })

  test('returns no entries past the last page', async () => {
    expect(await fetchJson('/v1/clans?page=2')).toMatchObject({
      status: 200,
      body: { page: 2, hasMore: false, entries: [] },
    })
  })

  test('rejects a page the contract does not accept', async () => {
    expect((await fetchJson('/v1/clans?page=0')).status).toBe(400)
    expect((await fetchJson('/v1/clans')).status).toBe(400)
  })
})

describe('the guild board over oRPC', () => {
  test('returns the first page at /rpc and at GET /v1/clans/board', async () => {
    const client = createRpcClient()
    const board = await client.clan.board({ order: 'xp', page: 1 })

    expect(board.entries[0]?.place).toBe(1)
    expect(board.totalRows).toBe(storedScenarios.length)
    expect(await fetchJson('/v1/clans/board?order=xp&page=1')).toEqual({ status: 200, body: board })
  })

  test('finds a guild by its place at /rpc and at GET /v1/clans/board/find', async () => {
    const client = createRpcClient()
    const found = await client.clan.findOnBoard({ order: 'xp', text: '#1' })

    expect(found[0]?.place).toBe(1)
    expect(await fetchJson('/v1/clans/board/find?order=xp&text=%231')).toEqual({ status: 200, body: found })
  })

  test('rejects an order the contract does not know', async () => {
    expect((await fetchJson('/v1/clans/board?order=name&page=1')).status).toBe(400)
    expect((await fetchJson('/v1/clans/board/find?order=xp&text=')).status).toBe(400)
  })
})

describe('the internal secret on the oRPC clan reads', () => {
  for (const { caller, headers } of refusedCallers) {
    test(`refuses ${caller} over /rpc with FORBIDDEN`, async () => {
      const client = createRpcClient(headers)
      const forbidden = { code: 'FORBIDDEN', status: 403 }

      await expect(client.clan.byId({ id: completeClan.clan.clanId })).rejects.toMatchObject(forbidden)
      await expect(client.clan.membershipByPlayerId({ id: 30 })).rejects.toMatchObject(forbidden)
      await expect(client.clan.standingById({ id: completeClan.clan.clanId })).rejects.toMatchObject(forbidden)
      await expect(client.clan.rankedList({ page: 1 })).rejects.toMatchObject(forbidden)
      await expect(client.clan.board({ order: 'xp', page: 1 })).rejects.toMatchObject(forbidden)
      await expect(client.clan.findOnBoard({ order: 'xp', text: 'a' })).rejects.toMatchObject(forbidden)
    })

    test(`refuses ${caller} over /v1 with 403`, async () => {
      const clan = await fetchJson(`/v1/clans/${completeClan.clan.clanId}`, headers)
      const membership = await fetchJson('/v1/players/30/clan', headers)
      const standing = await fetchJson(`/v1/clans/${completeClan.clan.clanId}/standing`, headers)
      const rankedList = await fetchJson('/v1/clans?page=1', headers)

      expect(clan).toMatchObject({ status: 403, body: { code: 'FORBIDDEN' } })
      expect(membership).toMatchObject({ status: 403, body: { code: 'FORBIDDEN' } })
      expect(standing).toMatchObject({ status: 403, body: { code: 'FORBIDDEN' } })
      expect(rankedList).toMatchObject({ status: 403, body: { code: 'FORBIDDEN' } })
    })
  }

  test('still serves /v1/status without a secret', async () => {
    expect(await fetchJson('/v1/status', {})).toEqual({ status: 200, body: { status: 'ready' } })
  })
})

describe('the OpenAPI document with the clan module loaded', () => {
  test('lists the clan reads next to status', async () => {
    const { body } = await fetchJson('/openapi.json', {})
    const document = body as { paths: Record<string, Record<string, { operationId?: string }>> }

    expect(Object.keys(document.paths).sort()).toEqual([
      '/clans',
      '/clans/board',
      '/clans/board/find',
      '/clans/{id}',
      '/clans/{id}/standing',
      '/guilds',
      '/guilds/{id}',
      '/players/{id}/clan',
      '/status',
    ])

    expect(document.paths['/clans'].get.operationId).toBe('clan.rankedList')
    expect(document.paths['/clans/{id}'].get.operationId).toBe('clan.byId')
    expect(document.paths['/clans/{id}/standing'].get.operationId).toBe('clan.standingById')
    expect(document.paths['/players/{id}/clan'].get.operationId).toBe('clan.membershipByPlayerId')
  })

  test('declares the internal secret on the clan reads and none on status', async () => {
    const { body } = await fetchJson('/openapi.json', {})

    const document = body as {
      components: { securitySchemes: Record<string, unknown> }
      paths: Record<string, Record<string, { security?: unknown }>>
    }

    expect(document.components.securitySchemes).toEqual({
      internalSecret: { type: 'apiKey', in: 'header', name: 'x-internal-secret' },
      discordInternalSecret: { type: 'apiKey', in: 'header', name: 'x-discord-internal-secret' },
      apiKey: { type: 'http', scheme: 'bearer' },
    })

    expect(document.paths['/clans'].get.security).toEqual([{ internalSecret: [] }])
    expect(document.paths['/clans/{id}'].get.security).toEqual([{ internalSecret: [] }])
    expect(document.paths['/clans/{id}/standing'].get.security).toEqual([{ internalSecret: [] }])
    expect(document.paths['/players/{id}/clan'].get.security).toEqual([{ internalSecret: [] }])
    expect(document.paths['/status'].get.security).toBeUndefined()
  })
})
