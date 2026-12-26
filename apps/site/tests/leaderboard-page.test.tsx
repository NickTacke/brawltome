import { describe, expect, test } from 'bun:test'
import type { LeaderboardEntry } from '@brawltome/contracts'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { BoardTableProps } from '../src/components/leaderboard/BoardTable'
import type { BoardEntry } from '../src/components/leaderboard/board-row'
import { LeaderboardBoard } from '../src/components/leaderboard/LeaderboardBoard'
import type { BoardPage } from '../src/components/leaderboard/leaderboard-search'
import { routeTree } from '../src/routeTree.gen'
import { leaderboardBody } from './ranking-fixtures'
import { rowLinks } from './row-links'

// links need a router to build their addresses
function renderInRouter(element: ReactNode): string {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  return renderToStaticMarkup(<RouterContextProvider router={router}>{element}</RouterContextProvider>)
}

function renderBoard(board: BoardPage | null, options: Partial<BoardTableProps> = {}): string {
  const table = {
    page: 1,
    found: undefined,
    isLoading: false,
    isTeams: false,
    legend: undefined,
    isRegionShown: true,
    ...options,
  }

  return renderInRouter(<LeaderboardBoard {...table} board={board} controls={null} onPage={() => {}} />)
}

function boardPage(page: number, entryCount: number, totalRows: number): BoardPage {
  const body = leaderboardBody({ page, entryCount, totalRows })

  return { entries: body.entries as LeaderboardEntry[], totalRows, pageSize: 30, highGames: 200 }
}

type RowChanges = Partial<Pick<BoardEntry, 'region' | 'tier' | 'dayChange' | 'identity' | 'ownRating'>>

function boardWith(changes: RowChanges): BoardPage {
  const board = boardPage(1, 1, 1)

  return { ...board, entries: [{ ...board.entries[0], ...changes } as LeaderboardEntry] }
}

const guild = { id: 7, name: 'Valhalla' }
const otherGuild = { id: 8, name: 'Asgard' }

function team(firstGuild: typeof guild | null, secondGuild: typeof guild | null): LeaderboardEntry['identity'] {
  return {
    type: 'fixed-two-vs-two-team',
    players: [
      { brawlhallaId: 1, name: 'Ada', guild: firstGuild },
      { brawlhallaId: 2, name: 'Bodvar', guild: secondGuild },
    ],
  }
}

function guildLinks(html: string): string[] {
  return [...html.matchAll(/href="\/guild\/(\d+)"/g)].map(([, id]) => id)
}

describe('leaderboard page', () => {
  test('shows every player of the page once, linked to their page, with a pager', () => {
    const html = renderBoard(boardPage(2, 30, 200), { page: 2 })

    expect(html.match(/id="row-\d+"/g)).toHaveLength(30)
    expect(html).toContain('href="/player/31"')
    expect(html).toContain('31–60 of 200')
  })

  test('opens the player from anywhere in the row, and the first one of a team', () => {
    expect(rowLinks(renderBoard(boardPage(1, 2, 2)))).toEqual(['/player/1', '/player/2'])
    expect(rowLinks(renderBoard(boardWith({ identity: team(guild, guild) }), { isTeams: true }))).toEqual(['/player/1'])
  })

  test('does not repeat a name or a guild in a tooltip', () => {
    const html = renderBoard(boardWith({ identity: team(guild, guild) }), { isTeams: true })
    const nameLinks = html.match(/<a[^>]*href="\/(player|guild)\/[^>]*>/g) ?? []

    expect(nameLinks).not.toBeEmpty()
    expect(nameLinks.filter((link) => link.includes('title='))).toEqual([])
  })

  test("opens the player from the arrow of the day's move, which lies over the row's link", () => {
    const dayChange = { placesClimbed: 1, rating: 47, wins: 20, losses: 1 }
    const arrow = /<a[^>]*href="\/player\/1"[^>]*><span title="Up 1 place in 24 h"/

    expect(renderBoard(boardWith({ dayChange }))).toMatch(arrow)
    expect(renderBoard(boardWith({ dayChange, identity: team(guild, guild) }), { isTeams: true })).toMatch(arrow)
  })

  test('marks a Valhallan, and nobody else', () => {
    expect(renderBoard(boardWith({ tier: 'Valhallan' }))).toContain('aria-label="Valhallan"')
    expect(renderBoard(boardWith({ tier: 'Valhallan 1' }))).toContain('aria-label="Valhallan"')
    expect(renderBoard(boardWith({ tier: 'Diamond' }))).not.toContain('aria-label="Valhallan"')
  })

  test('marks a Valhallan team once', () => {
    const html = renderBoard(boardWith({ tier: 'Valhallan', identity: team(null, null) }), { isTeams: true })

    expect(html.match(/aria-label="Valhallan"/g)).toHaveLength(1)
  })

  test('is titled player rankings and links to the guild rankings', () => {
    const html = renderBoard(boardPage(1, 30, 200))

    expect(html).toMatch(/<h1[^>]*>.*Player rankings.*<\/h1>/)
    expect(html).toMatch(/<a[^>]*href="\/leaderboard\/guilds"[^>]*>.*Guild rankings/)
  })

  test('shows how a player moved since yesterday', () => {
    const html = renderBoard(boardWith({ dayChange: { placesClimbed: 1, rating: 47, wins: 20, losses: 1 } }))

    expect(html).toContain('title="Up 1 place in 24 h"')
    // the arrow's link is hidden from a screen reader
    expect(html).toContain('<span class="sr-only">Up 1 place in 24 h</span>')
    expect(html).toContain('+47')
    expect(html).toContain('20W 1L in 24 h')
  })

  test('says nothing about the day of a player who did not move, or was not listed then', () => {
    const unmoved = { placesClimbed: 0, rating: 0, wins: 0, losses: 0 }

    for (const dayChange of [unmoved, null]) {
      expect(renderBoard(boardWith({ dayChange }))).not.toContain('in 24 h')
    }
  })

  test("a legend's board names the legend over its Elo, and has the player's own 1v1 Elo beside it", () => {
    const board = boardWith({ ownRating: 2466 })
    const html = renderBoard(board, { legend: 'wu shang' })

    expect(html).toContain('Wu Shang Elo')
    expect(html).toContain('1v1 Elo')
    expect(html).not.toContain('24 h')
    expect(html).toContain('>2466<')
    expect(html).toMatch(/aria-label="\d+ Elo on this legend, peak \d+, 2466 Elo in 1v1, /)
  })

  test('keeps the record of a player whose day came out even', () => {
    const html = renderBoard(boardWith({ dayChange: { placesClimbed: 0, rating: 0, wins: 13, losses: 14 } }))

    expect(html).toContain('13W 14L in 24 h')
  })

  test('tells a screen reader on a phone everything the row shows', () => {
    const html = renderBoard(boardWith({ dayChange: { placesClimbed: 1, rating: 47, wins: 20, losses: 1 } }))
    const label = html.match(/<button[^>]*aria-label="(\d+ Elo[^"]*)"/)?.[1]

    expect(label).toMatch(/^\d+ Elo, peak \d+, \+47 Elo in 24 h, 20W 1L in 24 h, \d+W \d+L this season, Europe$/)
  })

  test('draws no games bar when the board does not say how many games fill it', () => {
    const board = boardWith({})

    expect(renderBoard(board)).toContain('bg-record-win/70')
    expect(renderBoard({ ...board, highGames: 0 })).not.toContain('bg-record-win/70')
  })

  test('names the guild two teammates share once, and both when they differ', () => {
    const shared = renderBoard(boardWith({ identity: team(guild, guild) }), { isTeams: true })
    const different = renderBoard(boardWith({ identity: team(guild, otherGuild) }), { isTeams: true })

    expect(guildLinks(shared)).toEqual(['7'])
    expect(guildLinks(different)).toEqual(['7', '8'])
    expect(guildLinks(renderBoard(boardWith({ identity: team(null, null) }), { isTeams: true }))).toEqual([])
  })

  test('names the region of a row, except on the board of one region', () => {
    const coast = boardWith({ region: 'US-E' })

    expect(renderBoard(coast)).toContain('aria-label="US East"')
    expect(renderBoard(coast, { isRegionShown: false })).not.toContain('aria-label="US East"')
  })

  test('a player without a known legend shows the random legend', () => {
    expect(renderBoard(boardWith({}))).toContain('/images/legends/random.svg')
  })

  test('a failed read says so, without a pager', () => {
    const html = renderBoard(null)

    expect(html).toContain('The leaderboard couldn&#x27;t be loaded')
    expect(html).not.toContain('Next page')
  })

  test('an empty board says so, without a pager', () => {
    const html = renderBoard(boardPage(1, 0, 0))

    expect(html).toContain('Nobody on this board yet')
    expect(html).not.toContain('Next page')
  })

  test('a page past the end says so, and keeps the pager to go back', () => {
    const html = renderBoard(boardPage(9, 0, 200), { page: 9 })

    expect(html).toContain('Page 9 is past the end of this board')
    expect(html).toContain('0–0 of 200')
  })
})
