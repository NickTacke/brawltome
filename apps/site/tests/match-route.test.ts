import { describe, expect, mock, test } from 'bun:test'
import { isNotFound } from '@tanstack/react-router'
import { runWithStartContext } from '@tanstack/start-storage-context'
import { matchMeta } from '../src/components/match/link/link-meta'
import { matchDetailOf } from './match-fixtures'

const server = await import('../src/server/replays')
// taken out before the mock below replaces it
const { getMatch: realGetMatch } = server
const getMatch = mock(async (): Promise<{ id: string } | null> => null)

await mock.module('../src/server/replays', () => ({ ...server, getMatch }))

const { Route } = await import('../src/routes/match.$id')

const { validateSearch } = Route.options

function load(id: string): Promise<unknown> {
  const loader = Route.options.loader as unknown as (context: { params: { id: string } }) => Promise<unknown>

  return loader({ params: { id } }).catch((error: unknown) => error)
}

function read(search: Record<string, unknown>) {
  return typeof validateSearch === 'function' ? validateSearch(search) : null
}

// outside the site's build this runs the input check of a server function, not its handler
function checkMatchInput(data: unknown): Promise<unknown> {
  const context = {
    getRouter: () => {
      throw new Error('check match input: no router in this test')
    },
    request: new Request('http://site.test'),
    startOptions: {},
    contextAfterGlobalMiddlewares: {},
    handlerType: 'serverFn' as const,
  }

  return runWithStartContext(context, () => realGetMatch.__executeServer({ method: 'GET', data }))
}

describe('the match address', () => {
  test('says nothing extra for the page everyone gets', () => {
    expect(read({})).toEqual({})
    expect(read({ page: 'new', player: 'other' })).toEqual({})
  })

  test('asks for the old page and for the viewer apart from each other', () => {
    expect(read({ page: 'old' })).toEqual({ page: 'old' })
    expect(read({ player: 'viewer' })).toEqual({ player: 'viewer' })
    expect(read({ page: 'old', player: 'viewer' })).toEqual({ page: 'old', player: 'viewer' })
  })

  test('takes a moment in seconds, and nothing that is no time', () => {
    expect(read({ t: 83.46 })).toEqual({ t: 83.46 })

    for (const t of ['abc', '83', -3, 0, Number.POSITIVE_INFINITY, null, [83]]) {
      expect(read({ t })).toEqual({})
    }
  })
})

describe('the head of a match page', () => {
  type HeadContext = { loaderData: unknown; match: { search: { t?: number } } }

  const headOf = (loaderData: unknown, search = {}) => {
    const { head } = Route.options as unknown as { head: (context: HeadContext) => unknown }

    return head({ loaderData, match: { search } })
  }

  test('names the match that was loaded', () => {
    const match = matchDetailOf('duel-a', { state: 'none', manifestUrl: null, baseUrl: null })

    expect(headOf(match)).toEqual({ meta: matchMeta(match) })
  })

  test('says which moment the link is to, unless the match was over by then', () => {
    const match = matchDetailOf('duel-a', { state: 'none', manifestUrl: null, baseUrl: null })

    expect(headOf(match, { t: 13.5 })).toEqual({ meta: matchMeta(match, 13_500) })
    expect(headOf(match, { t: 99_999 })).toEqual({ meta: matchMeta(match) })
  })

  test('says no moment of a match without a replay, but does while it is being read', () => {
    const expired = {
      ...matchDetailOf('duel-a', { state: 'none', manifestUrl: null, baseUrl: null }),
      timelinePath: null,
    }

    const read = { ...expired, art: { state: 'queued', manifestUrl: null, baseUrl: null } } as const

    expect(headOf(expired, { t: 13.5 })).toEqual({ meta: matchMeta(expired) })
    expect(headOf(read, { t: 13.5 })).toEqual({ meta: matchMeta(read, 13_500) })
  })

  test('claims nothing of a match that is not there or did not load', () => {
    expect(headOf(undefined)).toEqual({ meta: [{ title: 'Match | BrawlTome' }] })
  })
})

describe('loading a match', () => {
  test('a match nobody knows is not found', async () => {
    getMatch.mockResolvedValueOnce(null)

    expect(isNotFound(await load('some-match'))).toBe(true)
  })

  // a refused id would show the page for a failed load, loadMatch answers it with not found
  test('a malformed id gets past the input check of the server function', async () => {
    expect(await checkMatchInput('not-an-id')).not.toHaveProperty('error')
    expect(await checkMatchInput(undefined)).toHaveProperty('error')
  })

  test('a failed load reaches the error component', async () => {
    const failure = new Error('load match some-match: the match could not be read')

    getMatch.mockRejectedValueOnce(failure)

    expect(await load('some-match')).toBe(failure)
    expect(Route.options.errorComponent).toBeDefined()
  })
})
