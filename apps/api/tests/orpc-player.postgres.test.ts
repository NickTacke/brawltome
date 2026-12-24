import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { playerModule } from '@brawltome/player'
import { playerTestModules } from '@brawltome/player/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { createOrpcRoutes } from '../src/orpc/mount'
import { createOrpcRouter } from '../src/orpc/router'

const secret = 'orpc-player-test-secret'
const internalHeaders = { 'x-internal-secret': secret }
const knownPlayerId = 42
const checkedAt = '2026-11-01T12:30:00.000Z'

const refusedCallers: Array<{ caller: string; headers: Record<string, string> }> = [
  { caller: 'no secret', headers: {} },
  { caller: 'a wrong secret', headers: { 'x-internal-secret': `${secret}-wrong` } },
]

let database: TestDatabase
let app: Hono

async function getCareer(id: number | string, headers: Record<string, string> = internalHeaders) {
  const response = await app.fetch(new Request(`http://api.test/v1/players/${id}/career`, { headers }))

  return { status: response.status, body: await response.json() }
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'orpc_player', modules: playerTestModules })

  await database.sql`
    INSERT INTO players.career_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, snapshot_source, xp, level, xp_percentage,
       games, wins, match_time, damage_bomb, damage_mine, damage_spikeball, damage_sidekick,
       snowball_hits, bomb_kos, mine_kos, spikeball_kos, sidekick_kos, snowball_kos)
    VALUES
      (${knownPlayerId}, 'Known', ${checkedAt}, ${checkedAt}, 'v0-player-snapshot', 10, 1, 0, 5, 3, 600,
       0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
  `

  const runtime = {
    database,
    logger: silentLogger,
    apiKeys: { admitClient: async () => ({ outcome: 'admitted' as const }), usageReaders: [] },
    player: { readBoardPlaces: async () => new Map(), searchPlayers: async () => [] },
  }

  const router = createOrpcRouter([playerModule], runtime, {})
  const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })

  app = new Hono()
  app.route('/', createOrpcRoutes({ telemetry, router, internalSecret: secret }))
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

describe('player.careerById over oRPC', () => {
  test('serves the career profile at GET /v1/players/{id}/career', async () => {
    expect(await getCareer(knownPlayerId)).toMatchObject({
      status: 200,
      body: { brawlhallaId: knownPlayerId, lastSuccessAt: checkedAt },
    })
  })

  test('rejects an id that is not a number with a 400', async () => {
    expect((await getCareer('known')).status).toBe(400)
  })

  for (const { caller, headers } of refusedCallers) {
    test(`refuses ${caller} with 403`, async () => {
      expect(await getCareer(knownPlayerId, headers)).toMatchObject({ status: 403, body: { code: 'FORBIDDEN' } })
    })
  }

  test('is listed in the OpenAPI document with the internal secret', async () => {
    const response = await app.fetch(new Request('http://api.test/openapi.json'))

    const document = (await response.json()) as {
      paths: Record<string, Record<string, { operationId?: string; security?: unknown }>>
    }

    expect(Object.keys(document.paths).sort()).toEqual([
      '/ladders',
      '/ladders/{mode}',
      '/legends/meta',
      '/legends/most-played',
      '/players',
      '/players/search',
      '/players/{id}',
      '/players/{id}/career',
      '/players/{id}/history',
      '/seasons',
      '/status',
    ])

    expect(document.paths['/players/{id}/career'].get.operationId).toBe('player.careerById')
    expect(document.paths['/players/{id}/career'].get.security).toEqual([{ internalSecret: [] }])
  })
})
