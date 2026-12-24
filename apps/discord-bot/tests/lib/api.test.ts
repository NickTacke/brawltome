import { describe, expect, test } from 'bun:test'
import { ApiAnswerError, createApiClient } from '../../src/lib/api'

const internalSecret = 'bot-api-test-internal-secret-0123456789'
const discordInternalSecret = 'bot-api-test-discord-secret-0123456789'
const discordUserId = '123456789012345678'
const notNeeded = { outcome: 'notNeeded', retry: { kind: 'none' } } as const

type SentRequest = { url: string; method: string; headers: Headers; body: unknown; init: RequestInit }

function createHarness(answer: () => Response = () => Response.json(null)) {
  const sent: SentRequest[] = []

  const client = createApiClient({
    apiUrl: 'http://api.test',
    internalSecret,
    discordInternalSecret,
    fetcher: async (input, init = {}) => {
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined

      sent.push({ url: String(input), method: init.method ?? 'GET', headers: new Headers(init.headers), body, init })

      return answer()
    },
  })

  return { client, sent }
}

describe('bot api client', () => {
  test('reads a player from /v1 with both secrets and never follows a redirect', async () => {
    const { client, sent } = createHarness()

    const ranked = await client.player.rankedById({ id: 42 })

    expect(ranked).toBeNull()
    expect(sent).toHaveLength(1)
    expect(sent[0]?.url).toBe('http://api.test/v1/players/42/ranked')
    expect(sent[0]?.method).toBe('GET')
    expect(sent[0]?.headers.get('x-internal-secret')).toBe(internalSecret)
    expect(sent[0]?.headers.get('x-discord-internal-secret')).toBe(discordInternalSecret)
    expect(sent[0]?.init.redirect).toBe('error')
  })

  test('names a player, and has nobody for one we never saw or only know by id', async () => {
    const ranked = { oneVsOne: null, twoVsTwo: [], soloTwoVsTwo: null }
    const player = { brawlhallaId: 42, name: 'Ada', otherNames: [], mainLegend: null, ranked }
    const named = createHarness(() => Response.json({ season: 43, player }))
    const nameless = createHarness(() => Response.json({ season: 43, player: { ...player, name: null } }))
    const unknown = createHarness(() => Response.json({ code: 'PLAYER_NOT_FOUND' }, { status: 404 }))
    const failing = createHarness(() => Response.json({}, { status: 503 }))

    expect(await named.client.player.nameById({ id: 42 })).toEqual({ brawlhallaId: 42, name: 'Ada' })
    expect(named.sent[0]?.url).toBe('http://api.test/v1/players/42')
    expect(await nameless.client.player.nameById({ id: 42 })).toBeNull()
    expect(await unknown.client.player.nameById({ id: 42 })).toBeNull()
    await expect(failing.client.player.nameById({ id: 42 })).rejects.toThrow('load player 42: api answered 503')
  })

  test('asks for a player refresh for the Discord user who ran the command', async () => {
    const { client, sent } = createHarness(() => Response.json({ player: null, refresh: notNeeded }))

    const answer = await client.discord.refreshPlayer({ id: 42, discordUserId })

    expect(answer).toEqual({ player: null, refresh: notNeeded })
    expect(sent[0]?.url).toBe('http://api.test/v1/discord/players/42/refresh')
    expect(sent[0]?.method).toBe('POST')
    expect(sent[0]?.headers.get('content-type')).toBe('application/json')
    expect(sent[0]?.body).toEqual({ discordUserId })
  })

  test('asks for a clan refresh for the Discord user who ran the command', async () => {
    const { client, sent } = createHarness(() => Response.json({ clan: null, refresh: notNeeded }))

    await client.discord.refreshClan({ id: 77, discordUserId })

    expect(sent[0]?.url).toBe('http://api.test/v1/discord/clans/77/refresh')
    expect(sent[0]?.body).toEqual({ discordUserId })
  })

  test('checks its access at the bot readiness route', async () => {
    const { client, sent } = createHarness(() => Response.json({ status: 'ready' }))

    await expect(client.discord.ready()).resolves.toEqual({ status: 'ready' })
    expect(sent[0]?.url).toBe('http://api.test/v1/discord/ready')
  })

  test('sends a search query as typed, encoded', async () => {
    const { client, sent } = createHarness(() => Response.json({ players: [], clans: [] }))

    await client.discovery.search({ query: 'Ada & co?' })

    expect(sent[0]?.url).toBe('http://api.test/v1/search?query=Ada%20%26%20co%3F')
  })

  test('an api answer other than 2xx fails with its status', async () => {
    for (const status of [403, 404, 429, 500]) {
      const { client } = createHarness(() => Response.json({ code: 'ANY' }, { status }))

      const failure = await client.clan.byId({ id: 77 }).catch((error: unknown) => error)

      expect(failure).toBeInstanceOf(ApiAnswerError)
      expect((failure as ApiAnswerError).status).toBe(status)
    }
  })

  test('an answer of another shape fails without being returned', async () => {
    const { client } = createHarness(() => Response.json({ status: 'starting' }))

    const failure = await client.discord.ready().catch((error: unknown) => error)

    expect(failure).toBeInstanceOf(Error)
    expect(failure).not.toBeInstanceOf(ApiAnswerError)
  })

  test('hands the caller abort signal to the request', async () => {
    const { client, sent } = createHarness()
    const controller = new AbortController()

    await client.player.careerById({ id: 42 }, { signal: controller.signal })

    expect(sent[0]?.init.signal).toBe(controller.signal)
  })
})
