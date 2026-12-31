import { afterEach, beforeAll, describe, expect, mock, test } from 'bun:test'
import { clanBoardOrderSchema, lastGuildsPage } from '@brawltome/contracts'
import { guildBoardPageOf, guildOrders, lastGuildBoardPage } from '../src/components/guilds/guild-board-search'

const getGuildBoard = mock(async (_query: { data: unknown }) => null)
const findGuild = mock(async (_query: { data: unknown }) => [])

await mock.module('../src/server/guild-board', () => ({ getGuildBoard, findGuild }))

type Search = { by?: string; page?: number; found?: number }
type Deps = { order: string; page: number }

type RouteOptions = {
  validateSearch: (search: Record<string, unknown>) => Search
  loaderDeps: (context: { search: Search }) => Deps
  loader: (context: { deps: Deps }) => Promise<unknown>
  head: () => { meta: Array<{ title: string }> }
}

let options: RouteOptions

function load(search: Record<string, unknown>) {
  const validSearch = options.validateSearch(search)

  return options.loader({ deps: options.loaderDeps({ search: validSearch }) })
}

beforeAll(async () => {
  const { Route } = await import('../src/routes/leaderboard_.guilds')

  options = Route.options as unknown as RouteOptions
})

afterEach(() => {
  getGuildBoard.mockClear()
})

describe('guild leaderboard route', () => {
  test('titles the page', () => {
    expect(options.head().meta[0]?.title).toBe('Guild rankings | BrawlTome')
  })

  test('keeps the order, the page and a found guild from the address', () => {
    expect(options.validateSearch({ by: 'averageElo', page: 12, found: 42 })).toEqual({
      by: 'averageElo',
      page: 12,
      found: 42,
    })
  })

  test('leaves the defaults and anything broken out of the address', () => {
    const nothing = { by: undefined, page: undefined, found: undefined }

    expect(options.validateSearch({ by: 'lastWeek', page: 1 })).toEqual(nothing)
    expect(options.validateSearch({ by: 'members', page: 'x', found: 'Valhalla' })).toEqual(nothing)

    for (const found of [0, -1, 1.5]) {
      expect(options.validateSearch({ found }).found).toBeUndefined()
    }
  })

  test('starts on the first page of last week', async () => {
    await load({})

    expect(getGuildBoard).toHaveBeenCalledWith({ data: { order: 'lastWeek', page: 1 } })
  })

  test('keeps all time in the address, since it is not the default', () => {
    expect(options.validateSearch({ by: 'allTime' }).by).toBe('allTime')
  })

  test('asks for the board and page in the address', async () => {
    await load({ by: 'xp', page: 3 })

    expect(getGuildBoard).toHaveBeenCalledWith({ data: { order: 'xp', page: 3 } })
  })

  test('does not load the board again to mark a guild on it', () => {
    expect(options.loaderDeps({ search: options.validateSearch({ page: 2, found: 42 }) })).toEqual({
      order: 'lastWeek',
      page: 2,
    })
  })

  test('a failed read still loads the page', async () => {
    expect(await load({})).toBeNull()
  })
})

describe('guild board search', () => {
  test('offers every order the api knows', () => {
    expect(guildOrders.map(({ value }) => value).toSorted()).toEqual(clanBoardOrderSchema.options.toSorted())
  })

  test.each([
    [1, 1],
    [30, 1],
    [31, 2],
  ])('a guild at position %d is on page %d', (position, page) => {
    expect(guildBoardPageOf(position)).toBe(page)
  })

  test('matches the last page the api accepts', () => {
    expect(lastGuildBoardPage).toBe(lastGuildsPage)
  })
})
