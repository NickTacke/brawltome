import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { getPlayerMembership } from '../db/get-player-membership'
import { createPostgresClans } from '../index'
import type { ClanRefreshResult, ClanSource } from '../jobs/refresh-clan'
import { processRefreshClanSection } from '../jobs/refresh-clan'
import { clanTestModules } from './test-modules'

let database: TestDatabase
let clans: ReturnType<typeof createPostgresClans>

const stats = (name = 'Canonical') => ({
  guild_id: 990070,
  name,
  create_date: 1660000000,
  xp: '900719925474099312345',
  legacy_xp: '900719925474099398765',
  notice: '',
  tags: [],
  discord_invite_code: '',
  guild_points: '900719925474099355555',
  is_recruiting: false,
})

const roster = (members: unknown[]) => ({ guild_id: 990070, guild_members: members })

const alpha = {
  brawlhalla_id: 1001,
  name: 'Alpha',
  rank: 'Leader',
  join_date: 1660100000,
  xp: '900719925474099388888',
  guild_points: '900719925474099377777',
}

// a visitor's refresh has both sections, and one failing leaves the other published
async function refreshBothSections(source: ClanSource): Promise<ClanRefreshResult[]> {
  return Promise.all([
    processRefreshClanSection(clans, source, 990070, 'profile'),
    processRefreshClanSection(clans, source, 990070, 'roster'),
  ])
}

beforeAll(async () => {
  database = await createTestDatabase({ label: 'clan_refresh', modules: clanTestModules })
  clans = createPostgresClans(database)
})

afterAll(async () => {
  await database?.drop()
})

describe('Clans PostgreSQL capability', () => {
  test('publishes independently and preserves exact decimal XP through partial failures', async () => {
    await refreshBothSections({
      getGuildStatsV1: async () => stats(),
      getGuildMembersV1: async () => roster([alpha]),
    })

    const first = await clans.getById(990070)

    expect(first?.clanXp).toBe('900719925474099312345')
    expect(first?.clanLifetimeXp).toBe('1801439850948198711110')
    expect(first?.members[0].xp).toBe('900719925474099388888')

    expect(await getPlayerMembership(database, 1001)).toMatchObject({ clanId: 990070, clanName: 'Canonical' })

    const rosterSuccess = first?.roster?.lastSuccessAt

    const result = await refreshBothSections({
      getGuildStatsV1: async () => stats('Updated'),
      getGuildMembersV1: async () => {
        throw new Error('timeout')
      },
    })

    const partial = await clans.getById(990070)

    expect(result.map((section) => section.outcome).sort()).toEqual(['preserved', 'published'])
    expect(partial?.clanName).toBe('Updated')
    expect(partial?.members.map((member) => member.brawlhallaId)).toEqual([1001])
    expect(partial?.roster?.lastSuccessAt).toEqual(rosterSuccess)

    expect(partial?.roster?.lastSuccessProvenance).toEqual({
      source: 'v1-guild-members',
      outcome: 'success',
    })

    expect(partial?.roster?.checkProvenance).toEqual({
      source: 'v1-guild-members',
      outcome: 'ambiguous-failure',
    })

    expect(partial?.roster?.checkedAt?.getTime()).toBeGreaterThanOrEqual(rosterSuccess?.getTime() ?? 0)

    await refreshBothSections({
      getGuildStatsV1: async () => {
        throw new Error('malformed profile')
      },
      getGuildMembersV1: async () => roster([alpha]),
    })

    const inversePartial = await clans.getById(990070)

    expect(inversePartial?.clanName).toBe('Updated')
    expect(inversePartial?.profile.lastSuccessAt).toEqual(partial?.profile.lastSuccessAt)
    expect(inversePartial?.roster?.lastSuccessAt?.getTime()).toBeGreaterThanOrEqual(rosterSuccess?.getTime() ?? 0)
  })

  test('records admission-limited check provenance and preserves the successful snapshot', async () => {
    const before = await clans.getById(990070)
    const admissionError = Object.assign(new Error('source admission limited'), { retryAfterSeconds: 17 })

    await expect(
      processRefreshClanSection(
        clans,
        {
          getGuildStatsV1: async () => {
            throw admissionError
          },
          getGuildMembersV1: async () => null,
        },
        990070,
        'profile',
      ),
    ).rejects.toBe(admissionError)

    const after = await clans.getById(990070)

    expect(after?.profile.lastSuccessAt).toEqual(before?.profile.lastSuccessAt)
    expect(after?.profile.lastSuccessProvenance).toEqual(before?.profile.lastSuccessProvenance)

    expect(after?.profile.checkProvenance).toEqual({
      source: 'v1-guild-stats',
      outcome: 'admission-limited',
    })
  })

  test('raises the owner fence before source I/O and rejects an expired stale lease', async () => {
    const operationId = randomUUID()

    const staleEffect = {
      operationId,
      section: 'profile' as const,
      leaseToken: 1,
      leaseExpiresAt: new Date(Date.now() + 60_000),
    }

    const currentEffect = { ...staleEffect, leaseToken: 2 }

    expect(await clans.prepareRefreshEffect(staleEffect)).toBe('execute')
    expect(await clans.prepareRefreshEffect(currentEffect)).toBe('execute')
    let staleSourceCalls = 0

    const stale = await processRefreshClanSection(
      clans,
      {
        getGuildStatsV1: async () => {
          staleSourceCalls++

          return stats('Stale Lease')
        },
        getGuildMembersV1: async () => null,
      },
      990070,
      'profile',
      'on-demand',
      new Date(),
      staleEffect,
    )

    expect(stale).toMatchObject({ outcome: 'preserved' })
    expect(staleSourceCalls).toBe(0)

    const current = await processRefreshClanSection(
      clans,
      { getGuildStatsV1: async () => stats('Current Lease'), getGuildMembersV1: async () => null },
      990070,
      'profile',
      'on-demand',
      new Date(),
      currentEffect,
    )

    expect(current.outcome).toBe('published')
    expect((await clans.getById(990070))?.clanName).toBe('Current Lease')
  })

  test('rejects an expired owner lease before any successor prepares', async () => {
    const effect = {
      operationId: randomUUID(),
      section: 'profile' as const,
      leaseToken: 1,
      leaseExpiresAt: new Date(Date.now() - 1_000),
    }

    expect(await clans.prepareRefreshEffect(effect)).toBe('fenced')
    let sourceCalls = 0

    const result = await processRefreshClanSection(
      clans,
      {
        getGuildStatsV1: async () => {
          sourceCalls++

          return stats('Expired Lease')
        },
        getGuildMembersV1: async () => null,
      },
      990070,
      'profile',
      'on-demand',
      new Date(),
      effect,
    )

    expect(result.outcome).toBe('preserved')
    expect(sourceCalls).toBe(0)
    expect((await clans.getById(990070))?.clanName).not.toBe('Expired Lease')
  })

  test('revoking mirrored authority during source I/O prevents publication', async () => {
    const effect = {
      operationId: randomUUID(),
      section: 'profile' as const,
      leaseToken: 1,
      leaseExpiresAt: new Date(Date.now() + 60_000),
    }

    let releaseSource!: () => void
    let signalSourceEntered!: () => void

    const sourceBlocked = new Promise<void>((resolve) => {
      releaseSource = resolve
    })

    const sourceEntered = new Promise<void>((resolve) => {
      signalSourceEntered = resolve
    })

    const refresh = processRefreshClanSection(
      clans,
      {
        getGuildStatsV1: async () => {
          signalSourceEntered()
          await sourceBlocked

          return stats('Revoked Lease')
        },
        getGuildMembersV1: async () => null,
      },
      990070,
      'profile',
      'on-demand',
      new Date(),
      effect,
    )

    await sourceEntered
    await clans.revokeRefreshEffect(effect)

    expect(
      await clans.prepareRefreshEffect({
        ...effect,
        leaseExpiresAt: new Date(effect.leaseExpiresAt.getTime() + 60_000),
      }),
    ).toBe('fenced')

    releaseSource()
    expect((await refresh).outcome).toBe('preserved')
    expect((await clans.getById(990070))?.clanName).not.toBe('Revoked Lease')
  })

  test('preserves newer failed-check metadata when an older successful observation arrives late', async () => {
    const clanId = 990074
    const successAt = new Date(Date.now() + 10_000)
    const failedCheckAt = new Date(successAt.getTime() + 10_000)
    const profile = (name: string) => ({ ...stats(name), guild_id: clanId })

    await processRefreshClanSection(
      clans,
      { getGuildStatsV1: async () => profile('Before Failure'), getGuildMembersV1: async () => roster([alpha]) },
      clanId,
      'profile',
      'background',
      successAt,
    )

    await processRefreshClanSection(
      clans,
      {
        getGuildStatsV1: async () => {
          throw new Error('later failure')
        },
        getGuildMembersV1: async () => null,
      },
      clanId,
      'profile',
      'background',
      failedCheckAt,
    )

    await processRefreshClanSection(
      clans,
      { getGuildStatsV1: async () => profile('Late Success'), getGuildMembersV1: async () => roster([alpha]) },
      clanId,
      'profile',
      'background',
      successAt,
    )

    const result = await clans.getById(clanId)

    expect(result?.clanName).toBe('Late Success')
    expect(result?.profile.lastSuccessAt).toEqual(successAt)
    expect(result?.profile.checkedAt).toEqual(failedCheckAt)
    expect(result?.profile.checkProvenance.outcome).toBe('ambiguous-failure')
    expect(result?.profile.lastSuccessProvenance?.outcome).toBe('success')
  })

  test('prevents older section and cross-clan membership observations from overwriting newer facts', async () => {
    const newer = new Date(Date.now() + 2_000)
    const older = new Date(Date.now() + 1_000)

    await processRefreshClanSection(
      clans,
      { getGuildStatsV1: async () => stats('Newer'), getGuildMembersV1: async () => null },
      990070,
      'profile',
      'background',
      newer,
    )

    await processRefreshClanSection(
      clans,
      { getGuildStatsV1: async () => stats('Older'), getGuildMembersV1: async () => null },
      990070,
      'profile',
      'background',
      older,
    )

    expect((await clans.getById(990070))?.clanName).toBe('Newer')

    await clans.publishProfile(
      {
        clanId: 990071,
        clanName: 'Other Clan',
        clanCreateDate: newer,
        clanXp: '1',
        clanLifetimeXp: '1',
        notice: '',
        tags: [],
        discordInviteCode: '',
        guildPoints: '0',
        isRecruiting: false,
      },
      newer,
      { source: 'v1-guild-stats', outcome: 'success' },
    )

    const member = {
      brawlhallaId: 2001,
      name: alpha.name,
      rank: alpha.rank,
      joinDate: new Date(alpha.join_date * 1_000),
      xp: alpha.xp,
      guildPoints: alpha.guild_points,
    }

    await clans.publishRoster(990071, [member], newer, { source: 'v1-guild-members', outcome: 'success' })
    await clans.publishRoster(990073, [member], older, { source: 'v1-guild-members', outcome: 'success' })
    expect(await getPlayerMembership(database, 2001)).toMatchObject({ clanId: 990071 })
  })

  test('persists the exact 41-digit sum of maximum 40-digit source XP operands', async () => {
    const maximum = '9999999999999999999999999999999999999999'

    const result = await processRefreshClanSection(
      clans,
      {
        getGuildStatsV1: async () => ({ ...stats('Maximum'), guild_id: 990072, xp: maximum, legacy_xp: maximum }),
        getGuildMembersV1: async () => null,
      },
      990072,
      'profile',
    )

    expect(result.outcome).toBe('published')
    expect((await clans.getById(990072))?.clanLifetimeXp).toBe('19999999999999999999999999999999999999998')
  })

  test('publishes sparse roster members without inventing unavailable metadata', async () => {
    const clanId = 990075

    await processRefreshClanSection(
      clans,
      {
        getGuildStatsV1: async () => ({ ...stats('Sparse Roster'), guild_id: clanId }),
        getGuildMembersV1: async () => null,
      },
      clanId,
      'profile',
    )

    const result = await processRefreshClanSection(
      clans,
      {
        getGuildStatsV1: async () => null,
        getGuildMembersV1: async () => ({
          guild_id: clanId,
          guild_members: [
            { brawlhalla_id: 3001, name: 'Known Name', xp: '123' },
            {
              brawlhalla_id: 3002,
              rank: 'Officer',
              join_date: 1_660_100_000,
              xp: '456',
              guild_points: '789',
            },
            {
              brawlhalla_id: 3003,
              name: ' \u200B ',
              rank: 'Member',
              join_date: 1_660_100_001,
              xp: '321',
              guild_points: '654',
            },
          ],
        }),
      },
      clanId,
      'roster',
    )

    expect(result.outcome).toBe('published')

    expect((await clans.getById(clanId))?.members).toEqual([
      {
        brawlhallaId: 3002,
        name: null,
        rank: 'Officer',
        joinDate: new Date(1_660_100_000_000),
        xp: '456',
        guildPoints: '789',
      },
      {
        brawlhallaId: 3003,
        name: null,
        rank: 'Member',
        joinDate: new Date(1_660_100_001_000),
        xp: '321',
        guildPoints: '654',
      },
      {
        brawlhallaId: 3001,
        name: 'Known Name',
        rank: null,
        joinDate: null,
        xp: '123',
        guildPoints: null,
      },
    ])
  })

  test('publishes guild and member text that holds zero characters', async () => {
    const clanId = 990076

    const profile = {
      ...stats('Zero\u0000 Guild'),
      guild_id: clanId,
      notice: 'Join\u0000 us',
      tags: ['pvp\u0000'],
      discord_invite_code: 'ab\u0000cd',
    }

    const member = { ...alpha, brawlhalla_id: 4001, name: 'Al\u0000pha', rank: 'Lea\u0000der' }

    const source = {
      getGuildStatsV1: async () => profile,
      getGuildMembersV1: async () => ({ guild_id: clanId, guild_members: [member] }),
    }

    const sections = await Promise.all([
      processRefreshClanSection(clans, source, clanId, 'profile'),
      processRefreshClanSection(clans, source, clanId, 'roster'),
    ])

    expect(sections.map(({ outcome }) => outcome)).toEqual(['published', 'published'])

    expect(await clans.getById(clanId)).toMatchObject({
      clanName: 'Zero Guild',
      notice: 'Join us',
      tags: ['pvp'],
      discordInviteCode: 'abcd',
      members: [{ brawlhallaId: 4001, name: 'Alpha', rank: 'Leader' }],
    })
  })

  test('only a complete validated empty roster clears membership', async () => {
    const failures: Array<() => Promise<unknown | null>> = [
      async () => null,
      async () => {
        throw new Error('429 rate limited')
      },
      async () => ({ guild_id: 990070 }),
      async () => ({ guild_id: 990071, guild_members: [] }),
      async () => roster([{ ...alpha, rank: 7 }]),
    ]

    const successAt = (await clans.getById(990070))?.roster?.lastSuccessAt

    for (const getGuildMembersV1 of failures) {
      await refreshBothSections({ getGuildStatsV1: async () => null, getGuildMembersV1 })
      const preserved = await clans.getById(990070)

      expect(preserved?.members).toHaveLength(1)
      expect(preserved?.roster?.lastSuccessAt).toEqual(successAt)
    }

    await refreshBothSections({ getGuildStatsV1: async () => null, getGuildMembersV1: async () => roster([]) })

    expect((await clans.getById(990070))?.members).toHaveLength(0)
  })
})
