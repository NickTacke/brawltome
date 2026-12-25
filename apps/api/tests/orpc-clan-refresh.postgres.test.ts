import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import { clanModule, createPostgresClans } from '@brawltome/clan'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { call } from '@orpc/server'
import type { OrpcContext } from '../src/orpc/context'
import type { DiscordBotDependencies } from '../src/orpc/discord-bot'
import { createDiscordBotProcedures } from '../src/orpc/discord-bot'
import {
  completeClan,
  identityOnlyClan,
  plainClan,
  plainClanResponse,
  profileOnlyClan,
  seedClan,
} from './fixtures/clans'

const now = Date.parse('2026-08-10T12:00:00.000Z')
const oneHourMs = 60 * 60 * 1_000
const unknownClanId = 999_999
const discordUserId = '123456789012345678'

// these clans exist only for the stale and fresh refresh cases
const freshAt = new Date(now - oneHourMs + 1)
const boundaryAt = new Date(now - oneHourMs)
const justStaleAt = new Date(now - oneHourMs - 1)
const freshClan = plainClan(201, 'Fresh Clan', freshAt, freshAt)
const boundaryClan = plainClan(202, 'Boundary Clan', boundaryAt, boundaryAt)
const rosterStaleClan = plainClan(203, 'Roster Stale', boundaryAt, justStaleAt)
const profileStaleClan = plainClan(204, 'Profile Stale', justStaleAt, boundaryAt)

const context: OrpcContext = {
  telemetry: createTelemetry({ service: 'api', drainIntervalMs: 0 }),
  clientIp: '203.0.113.1',
  userAgent: '',
  isBot: false,
  isInternalCaller: true,
  isDiscordBot: true,
}

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'orpc_clan_refresh', modules: [...apiKeysTestModules, clanModule] })

  for (const scenario of [completeClan, profileOnlyClan, identityOnlyClan]) {
    await seedClan(database, scenario.clan)
  }

  for (const clan of [freshClan, boundaryClan, rosterStaleClan, profileStaleClan]) {
    await seedClan(database, clan)
  }
}, 20_000)

afterAll(async () => {
  await database?.drop()
})

function createHarness() {
  const operationId = crypto.randomUUID()
  const reservations: Array<{ dedupeKey: string; clanId: number; staleSections: string[] }> = []

  const dependencies = {
    clanRepo: createPostgresClans(database),
    clanRefreshReservations: {
      findActiveClanRefresh: async () => null,
      reserveClanRefresh: async (input: { dedupeKey: string; clanId: number; staleSections: string[] }) => {
        reservations.push({ dedupeKey: input.dedupeKey, clanId: input.clanId, staleSections: input.staleSections })

        return { outcome: 'reserved', operationId, reservationToken: crypto.randomUUID() } as const
      },
      activateClanRefresh: async () => 'transitioned' as const,
      rejectClanRefresh: async () => 'transitioned' as const,
    },
    requestAdmission: {
      admitActor: async () => ({ outcome: 'admitted' }) as const,
      hasActorReservation: async () => false,
    },
    now: () => now,
  } as unknown as DiscordBotDependencies

  const { refreshClan } = createDiscordBotProcedures(dependencies)

  return {
    operationId,
    reservations,
    refresh: (clanId: number) => call(refreshClan, { id: clanId, discordUserId }, { context }),
  }
}

function accepted(operationId: string) {
  return { outcome: 'accepted', operationId, retry: { kind: 'poll', afterSeconds: 2 } } as const
}

describe('a clan refresh over the clan tables', () => {
  test('is not needed for a clan whose sections were both fetched within the hour', async () => {
    const { refresh, reservations } = createHarness()

    expect(await refresh(201)).toEqual({
      clan: plainClanResponse(201, 'Fresh Clan', freshAt, freshAt),
      refresh: { outcome: 'notNeeded', retry: { kind: 'none' } },
    })

    expect(reservations).toEqual([])
  })

  test('counts a section fetched exactly one hour ago as fresh', async () => {
    const { refresh, reservations } = createHarness()

    expect(await refresh(202)).toEqual({
      clan: plainClanResponse(202, 'Boundary Clan', boundaryAt, boundaryAt),
      refresh: { outcome: 'notNeeded', retry: { kind: 'none' } },
    })

    expect(reservations).toEqual([])
  })

  test('refreshes only the roster when only the roster is older than an hour', async () => {
    const { refresh, operationId, reservations } = createHarness()

    expect(await refresh(203)).toEqual({
      clan: plainClanResponse(203, 'Roster Stale', boundaryAt, justStaleAt),
      refresh: accepted(operationId),
    })

    expect(reservations).toEqual([
      {
        dedupeKey: `clan:203:profile:${boundaryAt.getTime()}:roster:${justStaleAt.getTime()}:sections:roster`,
        clanId: 203,
        staleSections: ['roster'],
      },
    ])
  })

  test('refreshes only the profile when only the profile is older than an hour', async () => {
    const { refresh, operationId, reservations } = createHarness()

    expect(await refresh(204)).toEqual({
      clan: plainClanResponse(204, 'Profile Stale', justStaleAt, boundaryAt),
      refresh: accepted(operationId),
    })

    expect(reservations).toEqual([
      {
        dedupeKey: `clan:204:profile:${justStaleAt.getTime()}:roster:${boundaryAt.getTime()}:sections:profile`,
        clanId: 204,
        staleSections: ['profile'],
      },
    ])
  })

  test('refreshes the roster of a clan whose roster was never fetched', async () => {
    const { refresh, operationId, reservations } = createHarness()

    expect(await refresh(104)).toEqual({ clan: profileOnlyClan.expected, refresh: accepted(operationId) })

    expect(reservations).toEqual([
      {
        dedupeKey: `clan:104:profile:${Date.parse('2026-08-10T11:30:00.000Z')}:roster:0:sections:roster`,
        clanId: 104,
        staleSections: ['roster'],
      },
    ])
  })

  test('refreshes both sections and answers a null clan for a clan never stored', async () => {
    const { refresh, operationId, reservations } = createHarness()

    expect(await refresh(unknownClanId)).toEqual({ clan: null, refresh: accepted(operationId) })

    expect(reservations).toEqual([
      {
        dedupeKey: `clan:${unknownClanId}:profile:0:roster:0:sections:profile,roster`,
        clanId: unknownClanId,
        staleSections: ['profile', 'roster'],
      },
    ])
  })

  test('refreshes both sections of a clan identity that was never fetched', async () => {
    const { refresh, operationId, reservations } = createHarness()

    expect(await refresh(identityOnlyClan.clan.clanId)).toEqual({ clan: null, refresh: accepted(operationId) })
    expect(reservations.map((reservation) => reservation.staleSections)).toEqual([['profile', 'roster']])
  })

  test('answers the stored clan with the refresh outcome while only the profile is stale', async () => {
    const { refresh, operationId } = createHarness()

    expect(await refresh(completeClan.clan.clanId)).toEqual({
      clan: completeClan.expected,
      refresh: accepted(operationId),
    })
  })
})
