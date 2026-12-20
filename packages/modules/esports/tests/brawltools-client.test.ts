import { describe, expect, test } from 'bun:test'
import type { BrawltoolsClient } from '../source/brawltools-client'
import {
  BrawltoolsHttpError,
  BrawltoolsNetworkError,
  BrawltoolsRateLimitError,
  BrawltoolsResponseError,
  createBrawltoolsClient,
} from '../source/brawltools-client'
import type { RawMatch } from '../source/response-schemas'

type FetchCall = { url: URL; init: RequestInit | undefined }

function stubFetch(respond: (url: URL) => Response) {
  const calls: FetchCall[] = []

  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))

    calls.push({ url, init })

    return respond(url)
  }) as typeof fetch

  return { stub, calls }
}

const json = (body: unknown, status = 200) => Response.json(body, { status })

const admitNothing = async () => {}

describe('brawltools client', () => {
  test('calls admit before every request', async () => {
    const events: string[] = []

    const { stub } = stubFetch(() => {
      events.push('fetch')

      return json({ player: { playerId: 7, name: 'Someone', brawlhallaId: 1 } })
    })

    const client = createBrawltoolsClient({
      fetch: stub,
      admit: async () => {
        events.push('admit')
      },
    })

    await client.playerByBrawlhallaId(1)
    await client.playerByBrawlhallaId(1)

    expect(events).toEqual(['admit', 'fetch', 'admit', 'fetch'])
  })

  test('does not fetch when admit refuses', async () => {
    const { stub, calls } = stubFetch(() => json({}))

    const client = createBrawltoolsClient({
      fetch: stub,
      admit: async () => {
        throw new Error('rate limited')
      },
    })

    await expect(client.playerByBrawlhallaId(1)).rejects.toThrow('rate limited')
    expect(calls).toHaveLength(0)
  })

  test('unwraps the player from /player/bhId/{id}', async () => {
    const body = { player: { playerId: 149305, name: 'BBBalloonBoy', brawlhallaId: 9 } }
    const { stub, calls } = stubFetch(() => json(body))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    const player = await client.playerByBrawlhallaId(9)

    expect(player).toMatchObject({ playerId: 149305, name: 'BBBalloonBoy' })
    expect(calls[0]?.url.href).toBe('https://api.brawltools.com/v2/player/bhId/9')
  })

  test('returns null for a 404 player', async () => {
    const { stub } = stubFetch(() => json({ error: 'not found' }, 404))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    expect(await client.playerByBrawlhallaId(1)).toBeNull()
  })

  test('parses pr for game mode 2 from /player/pr?playerIds=7&gameMode=2', async () => {
    const pr = { earnings: 10, pr: { top8: 1, top32: 2, gold: 0, silver: 0, bronze: 1, powerRanking: 4, region: 'EU' } }
    const { stub, calls } = stubFetch(() => json(pr))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    expect(await client.powerRanking(7, 2)).toEqual(pr)

    const url = calls[0]?.url

    expect(url?.pathname).toBe('/v2/player/pr')
    expect(url?.searchParams.get('playerIds')).toBe('7')
    expect(url?.searchParams.get('gameMode')).toBe('2')
  })

  test('returns null for a 404 power ranking', async () => {
    const { stub } = stubFetch(() => json({}, 404))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    expect(await client.powerRanking(7, 1)).toBeNull()
  })

  test('sends maxResults=50 for placements and unwraps the list', async () => {
    const tournament = { id: 't1', tournamentName: 'Cup', isOfficial: true, isOnline: false, startTime: 1 }
    const placement = { placement: 1, tournament }
    const { stub, calls } = stubFetch(() => json({ playerPlacements: [placement], nextToken: 'x' }))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    expect(await client.placements(7, 1)).toEqual([placement])

    const url = calls[0]?.url

    expect(url?.pathname).toBe('/v2/player/placement')
    expect(url?.searchParams.get('playerIds')).toBe('7')
    expect(url?.searchParams.get('gameMode')).toBe('1')
    expect(url?.searchParams.get('maxResults')).toBe('50')
  })

  test('returns no placements for a 404', async () => {
    const { stub } = stubFetch(() => json({}, 404))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    expect(await client.placements(7, 1)).toEqual([])
  })

  test('asks for the sets of one tournament', async () => {
    const match: RawMatch = { matchId: 'm1', scores: [3, 1], legends: [[], []], opponent: [], startTime: 5 }
    const { stub, calls } = stubFetch(() => json({ playerMatches: [match] }))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    expect(await client.matches(7, 'abc-123')).toEqual([match])

    const url = calls[0]?.url

    expect(url?.pathname).toBe('/v2/player/match')
    expect(url?.searchParams.get('playerIds')).toBe('7')
    expect(url?.searchParams.get('tournamentId')).toBe('abc-123')
  })

  test('asks for the ten most played event legends', async () => {
    const legends = [{ name: 'ZARIEL', count: 249 }]
    const { stub, calls } = stubFetch(() => json({ legends, nextToken: 'x' }))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    expect(await client.eventLegends(7)).toEqual(legends)

    const url = calls[0]?.url

    expect(url?.pathname).toBe('/v2/player/legend')
    expect(url?.searchParams.get('playerIds')).toBe('7')
    expect(url?.searchParams.get('maxResults')).toBe('10')
  })

  test('refuses redirects and sets a timeout signal', async () => {
    const { stub, calls } = stubFetch(() => json({ legends: [] }))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    await client.eventLegends(7)

    expect(calls[0]?.init?.redirect).toBe('error')
    expect(calls[0]?.init?.signal).toBeInstanceOf(AbortSignal)
  })

  test('uses the base url it is given', async () => {
    const { stub, calls } = stubFetch(() => json({ legends: [] }))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing, baseUrl: 'http://localhost:9/v2' })

    await client.eventLegends(7)

    expect(calls[0]?.url.href).toStartWith('http://localhost:9/v2/player/legend?')
  })

  test('throws BrawltoolsRateLimitError with retryAfterSeconds 30 on a 429 with Retry-After: 30', async () => {
    const { stub } = stubFetch(() => new Response('slow down', { status: 429, headers: { 'Retry-After': '30' } }))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    const error = await client.powerRanking(7, 1).catch((error: unknown) => error)

    expect(error).toBeInstanceOf(BrawltoolsRateLimitError)
    expect((error as BrawltoolsRateLimitError).retryAfterSeconds).toBe(30)
  })

  test('waits 60 seconds on a 429 without a usable Retry-After', async () => {
    const { stub } = stubFetch(() => new Response('slow down', { status: 429, headers: { 'Retry-After': 'soon' } }))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    const error = await client.powerRanking(7, 1).catch((error: unknown) => error)

    expect((error as BrawltoolsRateLimitError).retryAfterSeconds).toBe(60)
  })

  test('throws BrawltoolsHttpError with the status and a path without ids', async () => {
    const { stub } = stubFetch(() => json({ error: 'boom' }, 503))
    const client = createBrawltoolsClient({ fetch: stub, admit: admitNothing })

    const error = await client.playerByBrawlhallaId(95906862).catch((error: unknown) => error)

    expect(error).toBeInstanceOf(BrawltoolsHttpError)
    expect((error as BrawltoolsHttpError).status).toBe(503)
    expect((error as BrawltoolsHttpError).path).toBe('/player/bhId/:id')
    expect((error as BrawltoolsHttpError).message).not.toContain('95906862')
  })

  test('aborts after timeoutMs', async () => {
    const hangingFetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
      })) as typeof fetch

    const client = createBrawltoolsClient({ fetch: hangingFetch, admit: admitNothing, timeoutMs: 20 })

    const error = await client.eventLegends(7).catch((error: unknown) => error)

    expect(error).toBeInstanceOf(BrawltoolsNetworkError)
    expect((error as BrawltoolsNetworkError).message).toContain('timed out after 20 ms')
  })

  test('keeps the player id out of a network failure', async () => {
    const url = 'https://api.brawltools.com/v2/player/bhId/95906862'

    // bun puts the full url in error.path when a request never gets an answer
    const failingFetch = (async () => {
      throw Object.assign(new Error(`Unable to connect to ${url}`), { code: 'ConnectionRefused', path: url })
    }) as unknown as typeof fetch

    const client = createBrawltoolsClient({ fetch: failingFetch, admit: admitNothing })

    const error = await client.playerByBrawlhallaId(95906862).catch((error: unknown) => error)

    expect(error).toBeInstanceOf(BrawltoolsNetworkError)
    expect((error as BrawltoolsNetworkError).path).toBe('/player/bhId/:id')
    expect((error as BrawltoolsNetworkError).message).toContain('/player/bhId/:id')
    expect((error as BrawltoolsNetworkError).cause).toBeUndefined()
    expect(JSON.stringify(error)).not.toContain('95906862')
    expect(String(error)).not.toContain('95906862')
  })
})

// public Brawltools answers for a public player, recorded on 2026-12-20; the placements are cut to four rows
function recorded(name: string): Promise<any> {
  return Bun.file(new URL(`./fixtures/responses/${name}.json`, import.meta.url)).json()
}

function clientAnswering(body: unknown): BrawltoolsClient {
  const { stub } = stubFetch(() => json(body))

  return createBrawltoolsClient({ fetch: stub, admit: admitNothing })
}

async function responseError(call: Promise<unknown>): Promise<BrawltoolsResponseError> {
  const thrown = await call.catch((error: unknown) => error)

  expect(thrown).toBeInstanceOf(BrawltoolsResponseError)

  return thrown as BrawltoolsResponseError
}

describe('brawltools responses', () => {
  test('a recorded player comes back whole, with the fields the jobs do not read', async () => {
    const body = await recorded('player')

    expect(await clientAnswering(body).playerByBrawlhallaId(31675679)).toEqual(body.player)
    expect(body.player.cmPlayerId).toBeString()
  })

  test('a recorded power ranking comes back whole', async () => {
    const body = await recorded('power-ranking')

    expect(await clientAnswering(body).powerRanking(79853, 1)).toEqual(body)
  })

  test('recorded placements come back whole', async () => {
    const body = await recorded('placements')
    const placements = await clientAnswering(body).placements(79853, 1)

    expect(placements).toEqual(body.playerPlacements)
    expect(placements).toHaveLength(4)
  })

  test('recorded sets come back whole, with empty legend names and an opponent without a brawlhalla id', async () => {
    const body = await recorded('matches')
    const sets = await clientAnswering(body).matches(79853, '1387cdba-8a88-475c-7286-08dec44a907c')

    expect(sets).toEqual(body.playerMatches)
    expect(sets.some((set) => set.legends[0]?.[0] === '')).toBe(true)
    expect(sets.some((set) => set.opponent[0]?.brawlhallaId === null)).toBe(true)
  })

  test('a recorded event without sets is an empty list', async () => {
    const body = await recorded('matches-empty-event')

    expect(await clientAnswering(body).matches(156780, 'some-event')).toEqual([])
  })

  test('recorded event legends come back whole', async () => {
    const body = await recorded('event-legends')

    expect(await clientAnswering(body).eventLegends(79853)).toEqual(body.legends)
  })

  test('takes a mode without a ranking, and earnings with cents', async () => {
    const unranked = { top8: 0, top32: 0, gold: 0, silver: 0, bronze: 0, powerRanking: 0, region: '' }
    const body = { earnings: 1234.5, pr: unranked }

    expect(await clientAnswering(body).powerRanking(7, 1)).toEqual(body)
  })

  test('takes a no-show, a set without a start time and a finish below 1', async () => {
    const opponent = { brawlhallaId: null, name: 'Someone' }

    const noShow: RawMatch = {
      matchId: 'm1',
      scores: [-1, 0],
      legends: [[], ['']],
      opponent: [opponent],
      startTime: null,
    }

    const untimed: RawMatch = { matchId: 'm2', scores: [0, 3], legends: [[], []], opponent: [opponent] }
    const tournament = { id: 't1', tournamentName: 'Cup', isOfficial: false, isOnline: true, startTime: 1 }
    const unplaced = { placement: 0, tournament }

    expect(await clientAnswering({ playerMatches: [noShow, untimed] }).matches(7, 't1')).toEqual([noShow, untimed])
    expect(await clientAnswering({ playerPlacements: [unplaced] }).placements(7, 1)).toEqual([unplaced])
  })

  test('a field of the wrong type names the endpoint and the field', async () => {
    const good = { matchId: 'm1', scores: [3, 1], legends: [[], []], opponent: [] }
    const bad = { ...good, matchId: 'm2', scores: [3, null] }
    const error = await responseError(clientAnswering({ playerMatches: [good, bad] }).matches(7, 't1'))

    expect(error.path).toBe('/player/match')
    expect(error.issues).toHaveLength(1)
    expect(error.issues[0]).toStartWith('playerMatches[1].scores[1]: ')
    expect(error.message).toStartWith('brawltools answered /player/match with an unexpected shape: playerMatches[1]')
  })

  test('a missing field is named', async () => {
    const pr = { top8: 1, gold: 0, silver: 0, bronze: 1, powerRanking: 4 }
    const error = await responseError(clientAnswering({ earnings: 10, pr }).powerRanking(7, 1))

    expect(error.path).toBe('/player/pr')
    expect(error.issues[0]).toStartWith('pr.region: ')
  })

  test('a missing list is an error, not an empty list', async () => {
    const placements = await responseError(clientAnswering({ nextToken: 'x' }).placements(7, 1))
    const sets = await responseError(clientAnswering({}).matches(7, 't1'))
    const legends = await responseError(clientAnswering({ legend: [] }).eventLegends(7))

    expect(placements.issues[0]).toStartWith('playerPlacements: ')
    expect(sets.issues[0]).toStartWith('playerMatches: ')
    expect(legends.issues[0]).toStartWith('legends: ')
  })

  test('a body that is no object is named as the body', async () => {
    const error = await responseError(clientAnswering([]).eventLegends(7))

    expect(error.issues[0]).toStartWith('body: ')
  })

  test('tells the queue not to ask again', async () => {
    const error = await responseError(
      clientAnswering({ player: { playerId: 0, name: 'Someone' } }).playerByBrawlhallaId(9),
    )

    expect(error.code).toBe('source_contract_invalid')
    expect(error.retryable).toBe(false)
    expect(error.issues[0]).toStartWith('player.playerId: ')
  })

  test('keeps ids and values from the body out of the error', async () => {
    const body = { player: { playerId: 'player-95906862', name: 95906862 } }
    const error = await responseError(clientAnswering(body).playerByBrawlhallaId(95906862))

    expect(error.path).toBe('/player/bhId/:id')
    expect(error.issues).toHaveLength(2)
    expect(JSON.stringify(error)).not.toContain('95906862')
    expect(String(error)).not.toContain('95906862')
  })

  test('shows the first three problems and counts the rest', async () => {
    const legends = [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }, { name: 'E' }]
    const error = await responseError(clientAnswering({ legends }).eventLegends(7))

    expect(error.issues).toHaveLength(5)
    expect(error.message).toContain('legends[2].count')
    expect(error.message).not.toContain('legends[3].count')
    expect(error.message).toEndWith('; and 2 more')
  })
})
