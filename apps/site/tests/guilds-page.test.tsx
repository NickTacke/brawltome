import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GuildBoard } from '../src/components/guilds/GuildBoard'
import type { GuildTableProps } from '../src/components/guilds/GuildTable'
import { routeTree } from '../src/routeTree.gen'
import type { GuildBoardPage, GuildEntry } from '../src/server/guild-board'
import { guildBoardBody } from './ranking-fixtures'
import { rowLinks } from './row-links'

// links need a router to build their addresses
function renderInRouter(element: ReactNode): string {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  return renderToStaticMarkup(<RouterContextProvider router={router}>{element}</RouterContextProvider>)
}

function renderBoard(board: GuildBoardPage | null, options: Partial<GuildTableProps> = {}): string {
  const table: Omit<GuildTableProps, 'board'> = {
    order: 'lastWeek',
    page: 1,
    found: undefined,
    isLoading: false,
    ...options,
  }

  return renderInRouter(<GuildBoard {...table} board={board} controls={null} onPage={() => {}} />)
}

function boardWith(changes: Partial<GuildEntry>): GuildBoardPage {
  const board = guildBoardBody({ page: 1, entryCount: 1, totalRows: 1 })

  return { ...board, entries: board.entries.map((guild) => ({ ...guild, ...changes })) }
}

function columnNames(html: string): string[] {
  return [...html.matchAll(/<th [^>]*>([^<]*)<\/th>/g)].map(([, name]) => name ?? '')
}

const wreath = 'viewBox="-11 -6.7 143.2 76.1"'

describe('guilds page', () => {
  test('shows every guild of the page once, opened from anywhere in its row, with a pager', () => {
    const board = guildBoardBody({ page: 2, entryCount: 30, totalRows: 500 })
    const html = renderBoard(board, { page: 2 })

    expect(rowLinks(html)).toEqual(board.entries.map(({ clanId }) => `/guild/${clanId}`))
    expect(html).toContain('31–60 of 500')
  })

  test('is titled guild rankings and links to the player rankings', () => {
    const html = renderBoard(boardWith({}))

    expect(html).toMatch(/<h1[^>]*>.*Guild rankings.*<\/h1>/)
    expect(html).toMatch(/<a[^>]*href="\/leaderboard"[^>]*>.*Player rankings/)
  })

  test('puts the ranked number first, and average elo always last', () => {
    expect(columnNames(renderBoard(boardWith({}))).slice(2, 5)).toEqual(['Last week', 'All-time', 'Avg. Elo'])

    expect(columnNames(renderBoard(boardWith({}), { order: 'xp' })).slice(2, 5)).toEqual([
      'XP',
      'Last week',
      'Avg. Elo',
    ])

    expect(columnNames(renderBoard(boardWith({}), { order: 'averageElo' })).slice(2, 5)).toEqual([
      'Last week',
      'All-time',
      'Avg. Elo',
    ])
  })

  test('writes the ranked number out and shortens the others', () => {
    const numbers = { lastWeekPoints: '418250', guildPoints: '34512345' }
    const byWeek = renderBoard(boardWith(numbers))
    const byAllTime = renderBoard(boardWith(numbers), { order: 'allTime' })

    expect(byWeek).toContain('>418,250<')
    expect(byWeek).toContain('title="34,512,345">34.5M<')
    expect(byAllTime).toContain('>34,512,345<')
    expect(byAllTime).toContain('title="418,250">418K<')
  })

  test.each([
    ['999', '999'],
    ['1000', '1K'],
    ['999499', '999K'],
    ['999500', '1.0M'],
    ['99949999', '99.9M'],
    ['99950000', '100M'],
    ['123400000', '123M'],
  ])('shortens %s to %s', (points, short) => {
    expect(renderBoard(boardWith({ lastWeekPoints: points }), { order: 'allTime' })).toContain(`">${short}<`)
  })

  test('a number that is not known is a dash', () => {
    const html = renderBoard(boardWith({ lastWeekPoints: null }))

    expect(html).toContain('>–<')
  })

  test('shows how a guild moved since the week before, only where the week ranks', () => {
    const climbed = boardWith({ place: 4, previousWeekRank: 5 })

    expect(renderBoard(climbed)).toContain('title="Up 1 place from the week before"')
    expect(renderBoard(climbed, { order: 'allTime' })).not.toContain('from the week before')

    expect(renderBoard(boardWith({ place: 7, previousWeekRank: 5 }))).toContain(
      'title="Down 2 places from the week before"',
    )
  })

  test('says nothing about a guild that kept its place, or was not ranked the week before', () => {
    for (const previousWeekRank of [4, null]) {
      expect(renderBoard(boardWith({ place: 4, previousWeekRank }))).not.toContain('from the week before')
    }
  })

  test("a guild's name has the colour of its tier", () => {
    expect(renderBoard(boardWith({ tier: 5 }))).toContain('text-[#b98aff]')
    expect(renderBoard(boardWith({ tier: 1 }))).toContain('text-[#70c9d3]')
  })

  test('only a guild of the top tier wears the wreath', () => {
    expect(renderBoard(boardWith({ tier: 5 }))).toContain(wreath)
    expect(renderBoard(boardWith({ tier: 4 }))).not.toContain(wreath)
  })

  test('ranked by another number, a top tier guild keeps its rank of the week beside its name', () => {
    const ranked = boardWith({ tier: 5, weekRank: 12 })

    expect(renderBoard(ranked, { order: 'xp' })).toContain('title="Rank last week"')
    expect(renderBoard(ranked)).not.toContain('title="Rank last week"')
    expect(renderBoard(boardWith({ tier: 5, weekRank: null }), { order: 'xp' })).not.toContain(wreath)
  })

  test('a rank of four digits has no wreath, like in the game', () => {
    expect(renderBoard(boardWith({ tier: 5, place: 999 }))).toContain(wreath)
    expect(renderBoard(boardWith({ tier: 5, place: 1_000 }))).not.toContain(wreath)
    expect(renderBoard(boardWith({ tier: 5, weekRank: 1_000 }), { order: 'xp' })).not.toContain(wreath)
  })

  test('links to the top player, and leaves a guild without one empty', () => {
    expect(renderBoard(boardWith({}))).toContain('href="/player/1"')
    expect(renderBoard(boardWith({ topPlayer: null }))).not.toContain('href="/player/')
  })

  test('what has a click or a note of its own stays above the link of its row', () => {
    const html = renderBoard(boardWith({ place: 4, previousWeekRank: 5 }))
    const tags = html.match(/<[^/][^>]*>/g) ?? []
    const isLifted = (tag: string | undefined) => tag?.includes('relative z-10') === true
    const bar = tags.findIndex((tag) => tag.includes('ranked members'))

    expect(isLifted(tags.find((tag) => tag.includes('href="/player/1"')))).toBe(true)
    expect(isLifted(tags.find((tag) => tag.includes('from the week before')))).toBe(true)
    // the bar's button sits in the panel's root, the lifted part is around that
    expect(isLifted(tags[bar - 2])).toBe(true)
  })

  test('counts the ranked members, and draws nothing without any', () => {
    const nobody = { valhallan: 0, diamond: 0, platinum: 0, gold: 0, silverOrLower: 0 }

    expect(renderBoard(boardWith({}))).toContain(
      'aria-label="40 ranked members: 1 Valhallan, 4 Diamond, 10 Platinum, 20 Gold, 5 Silver or lower"',
    )

    expect(renderBoard(boardWith({ ranks: nobody }))).not.toContain('ranked members')
  })

  test('a failed read says so, without a pager', () => {
    const html = renderBoard(null)

    expect(html).toContain('The guilds couldn&#x27;t be loaded')
    expect(html).not.toContain('Next page')
  })

  test('an empty board says so, without a pager', () => {
    const html = renderBoard(guildBoardBody({ page: 1, entryCount: 0, totalRows: 0 }))

    expect(html).toContain('No guilds on this board yet')
    expect(html).not.toContain('Next page')
  })

  test('a page past the end says so, and keeps the pager to go back', () => {
    const html = renderBoard(guildBoardBody({ page: 40, entryCount: 0, totalRows: 500 }), { page: 40 })

    expect(html).toContain('Page 40 is past the end of this board')
    expect(html).toContain('0–0 of 500')
  })
})
