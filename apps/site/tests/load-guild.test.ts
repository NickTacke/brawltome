import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import type { ClanProfileContract } from '@brawltome/contracts'
import { loadGuild } from '../src/server/load-guild'
import { siteTelemetry } from '../src/server/telemetry'
import { publicPlayer, rankedWith } from './player-answer'

const apiUrl = 'http://api.test'
const provenance = { source: 'v1-guild-stats', outcome: 'success' } as const
const section = { checkedAt: null, checkProvenance: provenance, lastSuccessAt: null, lastSuccessProvenance: null }
const originalFetch = globalThis.fetch
const originalApiUrl = process.env.INTERNAL_API_URL
const originalSecret = process.env.INTERNAL_API_SECRET

// assigning undefined would store the text "undefined"
function restoreSetting(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name]
  } else {
    process.env[name] = value
  }
}

type Call = { path: string }
type Answer = { status: number; body: unknown }

function profile(memberCount: number): ClanProfileContract {
  const members = Array.from({ length: memberCount }, (_, index) => ({
    brawlhallaId: index + 1,
    name: `Player${index + 1}`,
    rank: 'Member',
    joinDate: null,
    xp: '1',
    guildPoints: null,
  }))

  return {
    clanId: 42,
    clanName: 'Valhalla',
    clanCreateDate: '2020-01-01T00:00:00.000Z',
    clanXp: '1',
    clanLifetimeXp: '2',
    notice: null,
    tags: null,
    discordInviteCode: null,
    guildPoints: null,
    isRecruiting: false,
    profile: section,
    roster: null,
    members,
  }
}

// the ids a call for many players asks for, and none for every other call
function askedIds({ path }: Call): number[] {
  const [, ids] = /^\/players\?ids=(.+)$/.exec(path) ?? []

  return ids ? ids.split(',').map(Number) : []
}

function respond(answer: Answer): Response {
  return new Response(JSON.stringify(answer.body), { status: answer.status })
}

function stubApi(answer: (call: Call) => Answer): Call[] {
  const calls: Call[] = []

  const stub = async (input: string | URL | Request) => {
    const call = { path: String(input).replace(`${apiUrl}/v1`, '') }

    calls.push(call)

    return respond(answer(call))
  }

  globalThis.fetch = mock(stub) as unknown as typeof fetch

  return calls
}

function healthyAnswer(memberCount: number, call: Call): Answer {
  if (call.path === '/clans/42') {
    return { status: 200, body: profile(memberCount) }
  }

  if (call.path === '/clans/42/standing') {
    return { status: 200, body: { guildPointsRank: 3, lifetimeXpRank: 9, lastWeekPoints: null, lastWeekRank: null } }
  }

  return { status: 200, body: { season: 43, players: askedIds(call).map((id) => publicPlayer(id)) } }
}

function failingPath(memberCount: number, failing: string, call: Call): Answer {
  return call.path.startsWith(failing) ? { status: 503, body: {} } : healthyAnswer(memberCount, call)
}

describe('loadGuild', () => {
  beforeEach(() => {
    process.env.INTERNAL_API_URL = apiUrl
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
    spyOn(siteTelemetry.logger, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    restoreSetting('INTERNAL_API_URL', originalApiUrl)
    restoreSetting('INTERNAL_API_SECRET', originalSecret)
    mock.restore()
  })

  test('waits less for the optional reads than for the profile', async () => {
    const timeoutSpy = spyOn(AbortSignal, 'timeout')

    stubApi((call) => healthyAnswer(2, call))

    await loadGuild(42)

    expect(timeoutSpy.mock.calls.map(([timeoutMs]) => timeoutMs).sort((left, right) => left - right)).toEqual([
      3_000, 3_000, 10_000,
    ])
  })

  test('returns the profile, standing and summaries', async () => {
    stubApi((call) => healthyAnswer(2, call))

    const guild = await loadGuild(42)

    expect(guild?.clan.clanName).toBe('Valhalla')
    expect(guild?.standing).toEqual({ guildPointsRank: 3, lifetimeXpRank: 9, lastWeekPoints: null, lastWeekRank: null })
    expect(guild?.summaries.map(({ brawlhallaId }) => brawlhallaId)).toEqual([1, 2])
  })

  test('stamps the time the page was loaded', async () => {
    stubApi((call) => healthyAnswer(2, call))

    const before = Date.now()
    const guild = await loadGuild(42)
    const loadedAt = new Date(guild?.loadedAt ?? 0).getTime()

    expect(loadedAt).toBeGreaterThanOrEqual(before)
    expect(loadedAt).toBeLessThanOrEqual(Date.now())
  })

  test('an unknown guild is null and makes no further calls', async () => {
    const calls = stubApi(() => ({ status: 200, body: null }))

    expect(await loadGuild(42)).toBeNull()
    expect(calls.map(({ path }) => path)).toEqual(['/clans/42'])
  })

  test('an empty guild never asks for players', async () => {
    const calls = stubApi((call) => healthyAnswer(0, call))

    const guild = await loadGuild(42)

    expect(guild?.summaries).toEqual([])
    expect(calls.map(({ path }) => path).sort()).toEqual(['/clans/42', '/clans/42/standing'])
  })

  test('has the 1v1 numbers and the main legend of each member', async () => {
    const newcomer = publicPlayer(2, { name: null, mainLegend: null, ranked: rankedWith(null) })

    stubApi((call) =>
      call.path.startsWith('/players')
        ? { status: 200, body: { season: 43, players: [publicPlayer(1), newcomer] } }
        : healthyAnswer(3, call),
    )

    expect((await loadGuild(42))?.summaries).toEqual([
      { brawlhallaId: 1, rating: 2000, wins: 1, games: 2, seenAt: '2026-11-01T12:00:00.000Z', mainLegend: 'bodvar' },
      { brawlhallaId: 2, rating: null, wins: 0, games: 0, seenAt: null, mainLegend: null },
    ])
  })

  test('asks for at most 100 members at once', async () => {
    const calls = stubApi((call) => healthyAnswer(201, call))
    const guild = await loadGuild(42)
    const batches = calls.map(askedIds).filter((ids) => ids.length > 0)

    expect(batches.map((ids) => ids.length)).toEqual([100, 100, 1])
    expect(guild?.summaries).toHaveLength(201)
    expect(guild?.hasAllSummaries).toBe(true)
  })

  test('keeps the batches that answered when one fails, and says it is not everybody', async () => {
    stubApi((call) => (askedIds(call).length === 1 ? { status: 503, body: {} } : healthyAnswer(101, call)))

    const guild = await loadGuild(42)

    expect(guild?.summaries).toHaveLength(100)
    expect(guild?.hasAllSummaries).toBe(false)
  })

  test('keeps the page when standing fails', async () => {
    stubApi((call) => failingPath(2, '/clans/42/standing', call))

    const guild = await loadGuild(42)

    expect(guild?.standing).toBeNull()
    expect(guild?.summaries).toHaveLength(2)
  })

  test('keeps the roster when summaries fail', async () => {
    stubApi((call) => failingPath(2, '/players', call))

    const guild = await loadGuild(42)

    expect(guild?.clan.members).toHaveLength(2)
    expect(guild?.summaries).toEqual([])
    expect(guild?.standing).toEqual({ guildPointsRank: 3, lifetimeXpRank: 9, lastWeekPoints: null, lastWeekRank: null })
  })

  test('a failed profile throws a message that says what failed', async () => {
    stubApi(() => ({ status: 503, body: {} }))

    await expect(loadGuild(42)).rejects.toThrow('load guild 42: the guild could not be read')
  })

  test('a thrown message does not name internal settings', async () => {
    delete process.env.INTERNAL_API_SECRET
    stubApi((call) => healthyAnswer(2, call))

    const failure = await loadGuild(42).catch((error: unknown) =>
      error instanceof Error ? error.message : String(error),
    )

    expect(failure).toBe('load guild 42: the guild could not be read')
  })
})
