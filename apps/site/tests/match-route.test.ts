import { describe, expect, mock, test } from 'bun:test'
import { isNotFound } from '@tanstack/react-router'

const server = await import('../src/server/replays')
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
})

describe('loading a match', () => {
  test('a match nobody knows is not found', async () => {
    getMatch.mockResolvedValueOnce(null)

    expect(isNotFound(await load('some-match'))).toBe(true)
  })

  test('a failed load reaches the error component', async () => {
    const failure = new Error('load match some-match: the match could not be read')

    getMatch.mockRejectedValueOnce(failure)

    expect(await load('some-match')).toBe(failure)
    expect(Route.options.errorComponent).toBeDefined()
  })
})
