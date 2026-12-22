import { describe, expect, test } from 'bun:test'
import type { FirstPage } from '../src/components/matches/list/match-pages'
import { joinPages, openPages, versionOf } from '../src/components/matches/list/match-pages'
import type { ListMatch, MatchList } from '../src/components/matches/matches-model'

// only the id matters to how pages join
const match = (id: string) => ({ id }) as ListMatch
const ids = (matches: ListMatch[]) => matches.map((shown) => shown.id).join(' ')

const pageOf = (text: string, nextCursor: string | null): MatchList => ({
  matches: text.split(' ').map(match),
  nextCursor,
})

const firstPage = pageOf('a b', 'after-b')
const later: Record<string, MatchList> = { 'after-b': pageOf('c d', 'after-d'), 'after-d': pageOf('e', null) }

function loaderOf(pages: Record<string, MatchList>) {
  const asked: string[] = []

  const loadPage = async (cursor: string) => {
    asked.push(cursor)

    return pages[cursor] ?? pageOf('', null)
  }

  return { asked, loadPage }
}

describe('pages loaded with show more', () => {
  test('follow the first page, and continue from the last one loaded', async () => {
    const { pages } = await openPages(firstPage, [], { pageCount: 1, lastId: undefined }, loaderOf(later).loadPage)
    const shown = joinPages(firstPage, pages)

    expect(ids(shown.matches)).toBe('a b c d')
    expect(shown.nextCursor).toBe('after-d')
  })

  test('are read on from the last one open, up to the end of the list', async () => {
    const { asked, loadPage } = loaderOf(later)
    const opened = [pageOf('c d', 'after-d')]
    const { pages } = await openPages(firstPage, opened, { pageCount: 5, lastId: undefined }, loadPage)

    expect(asked).toEqual(['after-d'])
    expect(joinPages(firstPage, pages).nextCursor).toBeNull()
  })

  test('are read on to the last match shown before, which new ones pushed further down', async () => {
    const { asked, loadPage } = loaderOf(later)
    const { pages } = await openPages(firstPage, [], { pageCount: 0, lastId: 'd' }, loadPage)

    expect(asked).toEqual(['after-b'])
    expect(ids(joinPages(firstPage, pages).matches)).toBe('a b c d')
  })

  test('stop looking for a match that left the list', async () => {
    let asks = 0

    const endless = async () => pageOf(`x${++asks}`, `after-${asks}`)
    const { pages } = await openPages(firstPage, [], { pageCount: 2, lastId: 'gone' }, endless)

    expect(pages).toHaveLength(7)
  })

  test('without any loaded, the first page is all there is', () => {
    expect(joinPages(firstPage, [])).toEqual(firstPage)
  })

  test('a match that moved between two loads is listed once', () => {
    expect(ids(joinPages(firstPage, [pageOf('b c', null)]).matches)).toBe('a b c')
  })
})

describe('the version of a first page', () => {
  const record = { games: 90, wins: 0, draws: 0, lastParsedAt: '2026-12-22T12:00:00.000Z', legends: [] }
  const mine: FirstPage = { ...firstPage, record }

  test('stays while nothing came in', () => {
    expect(versionOf({ ...mine, matches: [...mine.matches] })).toBe(versionOf(mine))
  })

  test('changes with the matches on it, and with their order', () => {
    expect(versionOf(pageOf('n a', 'after-a'))).not.toBe(versionOf(firstPage))
    expect(versionOf(pageOf('b a', 'after-b'))).not.toBe(versionOf(firstPage))
  })

  // a replay of an older session goes on a later page
  test('changes with the visitor’s record, though the page itself stayed', () => {
    expect(versionOf({ ...mine, record: { ...record, games: 91 } })).not.toBe(versionOf(mine))
  })
})
