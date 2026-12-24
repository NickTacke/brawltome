import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { loadGuild } from '../src/server/load-guild'
import { siteTelemetry } from '../src/server/telemetry'
import { guildDetail, guildMember } from './guild-fixtures'
import { publicPlayer, rankedWith } from './player-answer'

const apiUrl = 'http://api.test'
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
  if (call.path === '/guilds/42') {
    const members = Array.from({ length: memberCount }, (_, index) => guildMember(index + 1))

    return { status: 200, body: { guild: guildDetail({ id: 42, memberCount, members }) } }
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

  test("waits less for the members' numbers than for the guild", async () => {
    const timeoutSpy = spyOn(AbortSignal, 'timeout')

    stubApi((call) => healthyAnswer(2, call))

    await loadGuild(42)

    expect(timeoutSpy.mock.calls.map(([timeoutMs]) => timeoutMs).sort((left, right) => left - right)).toEqual([
      3_000, 10_000,
    ])
  })

  test('returns the guild and what we know of its members', async () => {
    stubApi((call) => healthyAnswer(2, call))

    const page = await loadGuild(42)

    expect(page?.guild).toMatchObject({ name: 'Valhalla', places: { allTime: 3, xp: 9 } })
    expect(page?.summaries.map(({ brawlhallaId }) => brawlhallaId)).toEqual([1, 2])
  })

  test('stamps the time the page was loaded', async () => {
    stubApi((call) => healthyAnswer(2, call))

    const before = Date.now()
    const page = await loadGuild(42)
    const loadedAt = new Date(page?.loadedAt ?? 0).getTime()

    expect(loadedAt).toBeGreaterThanOrEqual(before)
    expect(loadedAt).toBeLessThanOrEqual(Date.now())
  })

  test('an unknown guild is null and makes no further calls', async () => {
    const calls = stubApi(() => ({
      status: 404,
      body: { defined: true, code: 'GUILD_NOT_FOUND', status: 404, message: 'We never saw a guild with this id' },
    }))

    expect(await loadGuild(42)).toBeNull()
    expect(calls.map(({ path }) => path)).toEqual(['/guilds/42'])
  })

  test('an empty guild never asks for players', async () => {
    const calls = stubApi((call) => healthyAnswer(0, call))

    const page = await loadGuild(42)

    expect(page?.summaries).toEqual([])
    expect(calls.map(({ path }) => path)).toEqual(['/guilds/42'])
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
    const page = await loadGuild(42)
    const batches = calls.map(askedIds).filter((ids) => ids.length > 0)

    expect(batches.map((ids) => ids.length)).toEqual([100, 100, 1])
    expect(page?.summaries).toHaveLength(201)
    expect(page?.hasAllSummaries).toBe(true)
  })

  test('keeps the batches that answered when one fails, and says it is not everybody', async () => {
    stubApi((call) => (askedIds(call).length === 1 ? { status: 503, body: {} } : healthyAnswer(101, call)))

    const page = await loadGuild(42)

    expect(page?.summaries).toHaveLength(100)
    expect(page?.hasAllSummaries).toBe(false)
  })

  test('keeps the roster when summaries fail', async () => {
    stubApi((call) => failingPath(2, '/players', call))

    const page = await loadGuild(42)

    expect(page?.guild.members).toHaveLength(2)
    expect(page?.summaries).toEqual([])
  })

  test('a failed read throws a message that says what failed', async () => {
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
