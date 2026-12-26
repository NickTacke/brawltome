import { afterEach, beforeAll, describe, expect, mock, test } from 'bun:test'
import { leaderboardPageInputSchema, leaderboardPageSize } from '@brawltome/contracts'
import { defaultPageSize, lastLeaderboardPage, searchOfBoard } from '../src/components/leaderboard/leaderboard-search'

const getLeaderboardPage = mock(async (_query: { data: unknown }) => ({ region: 'EU', board: null }))

await mock.module('../src/server/leaderboard', () => ({ getLeaderboardPage }))

type Search = { mode?: string; region?: string; page?: number; found?: number | string; legend?: string }

type RouteOptions = {
  validateSearch: (search: Record<string, unknown>) => Search
  loaderDeps: (context: { search: Search }) => Search
  loader: (context: { deps: Search }) => Promise<{ board: unknown }>
  head: (context: { match: { search: Search } }) => { meta: Array<{ title: string }> }
}

let options: RouteOptions

function load(search: Record<string, unknown>) {
  const validSearch = options.validateSearch(search)

  return options.loader({ deps: options.loaderDeps({ search: validSearch }) })
}

beforeAll(async () => {
  const { Route } = await import('../src/routes/leaderboard')

  options = Route.options as unknown as RouteOptions
})

afterEach(() => {
  getLeaderboardPage.mockClear()
})

describe('leaderboard route', () => {
  test('titles the page', () => {
    expect(options.head({ match: { search: {} } }).meta[0]?.title).toBe('Player rankings | BrawlTome')

    expect(options.head({ match: { search: { legend: 'wu shang' } } }).meta[0]?.title).toBe(
      'Best Wu Shang players | BrawlTome',
    )
  })

  test('keeps a known bracket, region and page from the address', () => {
    expect(options.validateSearch({ mode: '2v2', region: 'BRZ', page: 4 })).toEqual({
      mode: '2v2',
      region: 'BRZ',
      page: 4,
    })
  })

  test('keeps a legend we know, and only in 1v1', () => {
    expect(options.validateSearch({ legend: 'wu shang' }).legend).toBe('wu shang')
    expect(options.validateSearch({ mode: '1v1', legend: 'ada' }).legend).toBe('ada')

    for (const search of [{ legend: 'goku' }, { legend: 14 }, { mode: '2v2', legend: 'ada' }]) {
      expect(options.validateSearch(search).legend).toBeUndefined()
    }
  })

  test('loads the board of the legend in the address', async () => {
    await load({ legend: 'ada', region: 'EU' })

    expect(getLeaderboardPage).toHaveBeenCalledWith({ data: { mode: '1v1', region: 'EU', legend: 'ada', page: 1 } })
  })

  test('starts another board from its first page, and leaves the legend behind with 1v1', () => {
    const shown = { region: 'EU', legend: 'ada', page: 3, found: 42 }

    expect(searchOfBoard(shown, { legend: 'thor' })).toEqual({ region: 'EU', legend: 'thor' })
    expect(searchOfBoard(shown, { region: 'BRZ' })).toEqual({ region: 'BRZ', legend: 'ada' })
    expect(searchOfBoard(shown, { legend: undefined })).toEqual({ region: 'EU' })
    expect(searchOfBoard(shown, { mode: '2v2' })).toEqual({ mode: '2v2', region: 'EU' })
  })

  test('leaves the defaults out of the address', () => {
    expect(options.validateSearch({ mode: '1v1', page: 1 })).toEqual({
      mode: undefined,
      region: undefined,
      page: undefined,
    })
  })

  test('keeps a row that was searched for, and drops anything else in its place', () => {
    expect(options.validateSearch({ found: 42 }).found).toBe(42)
    expect(options.validateSearch({ found: '42-43' }).found).toBe('42-43')

    for (const found of ['42', 'ada', '42-', -1, 1.5, null]) {
      expect(options.validateSearch({ found }).found).toBeUndefined()
    }
  })

  test('does not load the board again to mark a row on it', () => {
    expect(options.loaderDeps({ search: options.validateSearch({ page: 2, found: 42 }) })).toEqual({
      mode: '1v1',
      region: undefined,
      page: 2,
    })
  })

  test('drops an unknown bracket, region and page', () => {
    expect(options.validateSearch({ mode: '9v9', region: 'Mars', page: 'two' })).toEqual({
      mode: undefined,
      region: undefined,
      page: undefined,
    })
  })

  test('without a region in the address, the server picks the remembered one', async () => {
    await load({})

    expect(getLeaderboardPage).toHaveBeenCalledWith({ data: { mode: '1v1', region: undefined, page: 1 } })
  })

  test('asks for the board and page in the address', async () => {
    await load({ mode: 'solo2v2', region: 'SEA', page: 7 })

    expect(getLeaderboardPage).toHaveBeenCalledWith({ data: { mode: 'solo2v2', region: 'SEA', page: 7 } })
  })

  test('a page past the last one the api serves asks for the last one', async () => {
    await load({ page: 100_000 })

    expect(getLeaderboardPage).toHaveBeenCalledWith({ data: { mode: '1v1', region: undefined, page: 500 } })
  })
})

describe('defaultPageSize', () => {
  test('matches the rows the api puts on a page', () => {
    expect(defaultPageSize).toBe(leaderboardPageSize)
  })
})

describe('lastLeaderboardPage', () => {
  test('matches the last page the api accepts', () => {
    expect(lastLeaderboardPage).toBe(leaderboardPageInputSchema.shape.page.maxValue as number)
  })
})
