import { describe, expect, spyOn, test } from 'bun:test'
import { loadGuild } from '../src/server/load-guild'
import type { StubAnswer, StubCall } from './api-stub'
import { stubCalls, stubLastSkins, useApiSettings } from './api-stub'
import { guildDetail, guildMember } from './guild-fixtures'
import { publicPlayer, rankedWith } from './player-answer'

// the ids a call for many players asks for, and none for every other call
function askedIds({ path }: StubCall): number[] {
  const [, ids] = /^\/players\?ids=(.+)$/.exec(path) ?? []

  return ids ? ids.split(',').map(Number) : []
}

function healthyAnswer(memberCount: number, call: StubCall): StubAnswer {
  if (call.path === '/guilds/42') {
    const members = Array.from({ length: memberCount }, (_, index) => guildMember(index + 1))

    return { status: 200, body: { guild: guildDetail({ id: 42, memberCount, members }) } }
  }

  return { status: 200, body: { season: 43, players: askedIds(call).map((id) => publicPlayer(id)) } }
}

function failingPath(memberCount: number, failing: string, call: StubCall): StubAnswer {
  return call.path.startsWith(failing) ? { status: 503, body: {} } : healthyAnswer(memberCount, call)
}

describe('loadGuild', () => {
  useApiSettings()

  test("waits less for the members' numbers than for the guild", async () => {
    const timeoutSpy = spyOn(AbortSignal, 'timeout')

    stubCalls((call) => healthyAnswer(2, call))

    await loadGuild(42)

    expect(timeoutSpy.mock.calls.map(([timeoutMs]) => timeoutMs).sort((left, right) => left - right)).toEqual([
      1_000, 3_000, 10_000,
    ])
  })

  test('returns the guild and what we know of its members', async () => {
    stubCalls((call) => healthyAnswer(2, call))

    const page = await loadGuild(42)

    expect(page?.guild).toMatchObject({ name: 'Valhalla', places: { allTime: 3, xp: 9 } })
    expect(page?.summaries.map(({ brawlhallaId }) => brawlhallaId)).toEqual([1, 2])
  })

  test('stamps the time the page was loaded', async () => {
    stubCalls((call) => healthyAnswer(2, call))

    const before = Date.now()
    const page = await loadGuild(42)
    const loadedAt = new Date(page?.loadedAt ?? 0).getTime()

    expect(loadedAt).toBeGreaterThanOrEqual(before)
    expect(loadedAt).toBeLessThanOrEqual(Date.now())
  })

  test('an unknown guild is null and makes no further calls', async () => {
    const calls = stubCalls(() => ({
      status: 404,
      body: { defined: true, code: 'GUILD_NOT_FOUND', status: 404, message: 'We never saw a guild with this id' },
    }))

    expect(await loadGuild(42)).toBeNull()
    expect(calls.map(({ path }) => path)).toEqual(['/guilds/42'])
  })

  test('an empty guild never asks for players', async () => {
    const calls = stubCalls((call) => healthyAnswer(0, call))

    const page = await loadGuild(42)

    expect(page?.summaries).toEqual([])
    expect(calls.map(({ path }) => path)).toEqual(['/guilds/42'])
  })

  test('has the 1v1 numbers and the main legend of each member, with the skin they wore last', async () => {
    stubLastSkins([{ brawlhallaId: 1, legendKey: 'bodvar', skinId: 351 }])

    const newcomer = publicPlayer(2, { name: null, mainLegend: null, ranked: rankedWith(null) })

    stubCalls((call) =>
      call.path.startsWith('/players')
        ? { status: 200, body: { season: 43, players: [publicPlayer(1), newcomer] } }
        : healthyAnswer(3, call),
    )

    expect((await loadGuild(42))?.summaries).toEqual([
      {
        brawlhallaId: 1,
        rating: 2000,
        wins: 1,
        games: 2,
        seenAt: '2026-11-01T12:00:00.000Z',
        mainLegend: 'bodvar',
        lastSkinId: 351,
      },
      { brawlhallaId: 2, rating: null, wins: 0, games: 0, seenAt: null, mainLegend: null, lastSkinId: null },
    ])
  })

  test('asks for at most 100 members at once', async () => {
    const calls = stubCalls((call) => healthyAnswer(201, call))
    const page = await loadGuild(42)
    const batches = calls.map(askedIds).filter((ids) => ids.length > 0)

    expect(batches.map((ids) => ids.length)).toEqual([100, 100, 1])
    expect(page?.summaries).toHaveLength(201)
    expect(page?.hasAllSummaries).toBe(true)
  })

  test('keeps the batches that answered when one fails, and says it is not everybody', async () => {
    stubCalls((call) => (askedIds(call).length === 1 ? { status: 503, body: {} } : healthyAnswer(101, call)))

    const page = await loadGuild(42)

    expect(page?.summaries).toHaveLength(100)
    expect(page?.hasAllSummaries).toBe(false)
  })

  test('keeps the roster when summaries fail', async () => {
    stubCalls((call) => failingPath(2, '/players', call))

    const page = await loadGuild(42)

    expect(page?.guild.members).toHaveLength(2)
    expect(page?.summaries).toEqual([])
  })

  test('a failed read throws a message that says what failed', async () => {
    stubCalls(() => ({ status: 503, body: {} }))

    await expect(loadGuild(42)).rejects.toThrow('load guild 42: the guild could not be read')
  })

  test('a thrown message does not name internal settings', async () => {
    delete process.env.INTERNAL_API_SECRET
    stubCalls((call) => healthyAnswer(2, call))

    const failure = await loadGuild(42).catch((error: unknown) =>
      error instanceof Error ? error.message : String(error),
    )

    expect(failure).toBe('load guild 42: the guild could not be read')
  })
})
